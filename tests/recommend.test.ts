import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Feedback, TasteSelection } from "@/types";
import { BATCH_SIZE } from "@/lib/constants";
import { DEFAULT_FILTERS } from "@/lib/query";
import { getRecommendations } from "@/lib/recommend";
import { includesTitle } from "@/lib/titles";

const selection: TasteSelection = {
  titles: [{ title: "Inception", year: 2010, type: "movie" }],
  moods: ["mind-bending"],
  vibe: "",
};

const NO_FEEDBACK: Feedback = { saved: [], passed: [] };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const listItem = (id: number, title: string, year: number) => ({
  id, title, release_date: `${year}-01-01`, poster_path: `/${id}.jpg`, genre_ids: [878, 28],
});

const providers = {
  results: {
    GB: {
      link: "https://www.themoviedb.org/movie/1/watch?locale=GB",
      flatrate: [
        { provider_name: "Netflix" },
        { provider_name: "Netflix Standard with Ads" },
        { provider_name: "HBO Max Amazon Channel" },
      ],
      rent: [{ provider_name: "Apple TV Store" }, { provider_name: "Amazon Video" }, { provider_name: "Sky Store" }],
    },
    US: { flatrate: [{ provider_name: "Hulu" }] },
  },
};

/** Answers the TMDB endpoints the app uses, and records the paths requested. */
function tmdbResponse(url: URL): Response {
  const path = url.pathname.replace("/3", "");
  if (path === "/search/movie") {
    const query = url.searchParams.get("query");
    const known = [listItem(1, "Inception", 2010), listItem(2, "Memento", 2000), listItem(3, "Tenet", 2020)];
    // TMDB returns near misses too; a wrong one must not be accepted.
    return json({ results: [listItem(99, `${query} Explained`, 2010), ...known.filter((item) => item.title === query)] });
  }
  const details = /^\/(movie|tv)\/(\d+)$/.exec(path);
  if (details) {
    const id = Number(details[2]);
    const title = { 2: "Memento", 3: "Tenet" }[id] ?? `Title ${id}`;
    return json({
      ...listItem(id, title, 2000), overview: "Plot.", genres: [{ id: 53 }], vote_average: 8.18, vote_count: 10,
      "watch/providers": providers, imdb_id: `tt000000${id}`,
    });
  }
  if (path.endsWith("/recommendations")) return json({ results: [listItem(1, "Inception", 2010), listItem(2, "Memento", 2000)] });
  if (path === "/search/keyword") {
    const known = [{ id: 501, name: "heist" }, { id: 502, name: "paris, france" }, { id: 503, name: "heist gone wrong" }];
    return json({ results: known.filter(({ name }) => name.includes(url.searchParams.get("query") ?? "")) });
  }
  if (path.startsWith("/watch/providers/")) {
    return json({
      results: [
        { provider_id: 8, provider_name: "Netflix" },
        { provider_id: 1825, provider_name: "HBO Max Amazon Channel" },
        { provider_id: 1899, provider_name: "HBO Max" },
      ],
    });
  }
  if (path === "/discover/movie") return json({ results: [listItem(3, "Tenet", 2020)] });
  if (path === "/discover/tv") return json({ results: [] });
  return json({}, 404);
}

function openAiResponse(titles: { title: string; year: number }[]): Response {
  const recommendations = titles.map((title) => ({
    ...title, type: "movie", genres: ["Thriller"], reason: "Because you like puzzles.",
  }));
  return json({
    id: "resp_1", object: "response", status: "completed",
    output: [{
      id: "msg_1", type: "message", role: "assistant", status: "completed",
      content: [{ type: "output_text", text: JSON.stringify({ recommendations }), annotations: [] }],
    }],
  });
}

function stubNetwork(openAi: (init?: RequestInit) => Response) {
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    return url.hostname === "api.openai.com" ? openAi(init) : tmdbResponse(url);
  });
}

beforeEach(() => {
  vi.stubEnv("OPENAI_API_KEY", "");
  vi.stubEnv("OPENAI_MODEL", "");
  vi.stubEnv("OPENROUTER_API_KEY", "");
  vi.stubEnv("GROQ_API_KEY", "");
  vi.stubEnv("GROQ_API_KEY2", "");
  vi.stubEnv("TMDB_API_KEY", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("without API keys", () => {
  it("serves distinct batches from the samples until they run out", async () => {
    const seen = [...selection.titles];
    for (let batch = 0; batch < 10; batch++) {
      const { recommendations, metadata } = await getRecommendations(selection, seen, NO_FEEDBACK, DEFAULT_FILTERS);
      expect(metadata).toBe("sample");
      for (const item of recommendations) {
        expect(includesTitle(seen, item)).toBe(false);
        expect(item.reason).toMatch(/\.$/);
        seen.push(item);
      }
      if (recommendations.length === 0) break;
    }
    expect(seen).toHaveLength(36);
  });

  it("puts titles that fit the filters first", async () => {
    const { recommendations } = await getRecommendations(selection, [], NO_FEEDBACK, { ...DEFAULT_FILTERS, genres: ["Documentary"] });
    expect(recommendations.slice(0, 3).every((item) => item.genres.includes("Documentary"))).toBe(true);
  });
});

describe("with both keys", () => {
  beforeEach(() => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    vi.stubEnv("TMDB_API_KEY", "test-key");
  });

  it("enriches AI picks from TMDB, dropping repeats and titles it can't find", async () => {
    let request: Record<string, unknown> = {};
    stubNetwork((init) => {
      request = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return openAiResponse([
        { title: "Memento", year: 2000 },
        { title: "Inception", year: 2010 },
        { title: "Made Up Film", year: 2015 },
      ]);
    });

    const result = await getRecommendations(selection, [], NO_FEEDBACK, DEFAULT_FILTERS);
    expect(result).toMatchObject({ picks: "ai", metadata: "tmdb" });
    // Tenet comes from TMDB, to make up for the titles that were dropped.
    expect(result.recommendations.map(({ title }) => title).sort()).toEqual(["Memento", "Tenet"]);
    const memento = result.recommendations.find(({ title }) => title === "Memento");
    expect(memento).toMatchObject({
      title: "Memento", imdbId: "tt0000002", rating: 8.2, genres: ["Thriller"], reason: "Because you like puzzles.",
      posterUrl: "https://image.tmdb.org/t/p/w500/2.jpg",
      watchUrl: "https://www.themoviedb.org/movie/1/watch?locale=GB",
    });
    expect(memento?.offers.map(({ type, platform }) => [type, platform])).toEqual([
      ["subscription", "netflix"],
      ["rent", "apple"],
      ["rent", "prime"],
      ["rent", null],
    ]);
    expect(request).toMatchObject({ model: "gpt-6.1-terra", reasoning: { effort: "low" }, text: { format: { type: "json_schema", strict: true } } });
  });

  it("falls back to TMDB suggestions when OpenAI fails", async () => {
    stubNetwork(() => json({ error: { message: "quota" } }, 429));
    const result = await getRecommendations(selection, [], NO_FEEDBACK, DEFAULT_FILTERS);
    expect(result.picks).toBe("tmdb");
    expect(result.recommendations.map((item) => item.title).sort()).toEqual(["Memento", "Tenet"]);
    expect(result.recommendations.find((item) => item.title === "Memento")?.reason).toBe("Viewers who liked Inception also rate this thriller film.");
  });

  it("falls back to the samples when everything fails", async () => {
    vi.stubGlobal("fetch", async () => json({}, 500));
    const result = await getRecommendations(selection, [], NO_FEEDBACK, DEFAULT_FILTERS);
    expect(result).toMatchObject({ picks: "sample", metadata: "sample" });
    expect(result.recommendations).toHaveLength(BATCH_SIZE);
  });
});

describe("with an OpenRouter key", () => {
  let requests: Record<string, unknown>[] = [];
  let respond: () => Response;

  beforeEach(() => {
    vi.stubEnv("OPENROUTER_API_KEY", "or-test");
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    vi.stubEnv("TMDB_API_KEY", "test-key");
    vi.resetModules();
    requests = [];
    vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : input);
      if (url.hostname === "api.openai.com") throw new Error("OpenAI must not be used");
      if (url.hostname !== "openrouter.ai") return tmdbResponse(url);
      requests.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return respond();
    });
  });

  it("leaves names out and tops up from TMDB", async () => {
    respond = () =>
      json({
        id: "1", object: "chat.completion", created: 1, model: "test",
        choices: [{
          index: 0, finish_reason: "stop",
          message: {
            role: "assistant", refusal: null,
            content: JSON.stringify({ recommendations: [{ title: "Memento", year: 2000, type: "movie", genres: ["Thriller"], reason: "A puzzle." }] }),
          },
        }],
      });
    const { getRecommendations: recommend } = await import("@/lib/recommend");
    const people = [{ name: "Priyanka", taste: selection }];
    const result = await recommend(selection, [], NO_FEEDBACK, DEFAULT_FILTERS, people);
    expect(result.picks).toBe("ai");
    expect(result.recommendations.map(({ title }) => title).sort()).toEqual(["Memento", "Tenet"]);
    expect(requests[0]).toMatchObject({ provider: { data_collection: "deny", require_parameters: true }, response_format: { type: "json_object" } });
    expect(JSON.stringify(requests[0])).not.toContain("Priyanka");
  });

  it("gives only AI picks when asked for them alone, and none when the AI fails", async () => {
    respond = () => json({ error: { code: 404, message: "No endpoints found matching your data policy" } }, 404);
    const { recommendWithAi } = await import("@/lib/recommend");
    const { getAiStatus } = await import("@/lib/ai");
    expect((await recommendWithAi(selection, [], NO_FEEDBACK, DEFAULT_FILTERS)).recommendations).toEqual([]);
    expect(getAiStatus()).toMatch(/^z-ai\S+ error-404-privacy/);
  });

  it("moves on to the next model when a host is busy", async () => {
    respond = () => json({ error: { code: 429, message: "Provider returned error", metadata: { provider_name: "Busy Host" } } }, 429);
    const { recommendWithAi } = await import("@/lib/recommend");
    await recommendWithAi(selection, [], NO_FEEDBACK, DEFAULT_FILTERS);
    expect(new Set(requests.map(({ model }) => model)).size).toBe(2);
  });

  it("carries on without AI once the daily limit is used up", async () => {
    respond = () => json({ error: { code: 429, message: "Rate limit exceeded", metadata: { headers: { "X-RateLimit-Reset": String(Date.now() + 3_600_000) } } } }, 429);
    const { getRecommendations: recommend } = await import("@/lib/recommend");
    for (let batch = 0; batch < 3; batch++) {
      const result = await recommend(selection, [], NO_FEEDBACK, DEFAULT_FILTERS);
      expect(result.picks).toBe("tmdb");
      expect(result.recommendations.length).toBeGreaterThan(0);
    }
    // Once for each model, and never again.
    expect(requests).toHaveLength(2);
  });
});

describe("explicit titles", () => {
  it("are never recommended, even though TMDB doesn't flag them as adult", async () => {
    vi.stubEnv("TMDB_API_KEY", "test-key");
    vi.stubGlobal("fetch", async (input: string | URL) => {
      const url = new URL(input);
      const response = tmdbResponse(url);
      if (!url.pathname.endsWith("/movie/3")) return response;
      return json({ ...((await response.json()) as object), keywords: { keywords: [{ id: 1, name: "ecchi" }] } });
    });
    const { recommendations } = await getRecommendations(selection, [], NO_FEEDBACK, DEFAULT_FILTERS);
    expect(recommendations.map(({ title }) => title)).toEqual(["Memento"]);
  });
});

describe("with a Groq key", () => {
  it("asks the next Groq model when the first has used up its limit, and remembers", async () => {
    vi.stubEnv("GROQ_API_KEY", "gsk-test");
    vi.stubEnv("OPENROUTER_API_KEY", "or-test");
    vi.stubEnv("TMDB_API_KEY", "test-key");
    vi.resetModules();
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : input);
      if (url.hostname !== "api.groq.com") return tmdbResponse(url);
      const body = JSON.parse(String(init?.body)) as { model: string; response_format: unknown };
      asked.push(body.model);
      expect(body.response_format).toMatchObject({ type: "json_schema", json_schema: { strict: true } });
      if (body.model.endsWith("120b")) {
        return new Response(JSON.stringify({ error: { message: "Rate limit reached on requests per day" } }), { status: 429, headers: { "content-type": "application/json", "retry-after": "600" } });
      }
      const content = JSON.stringify({ recommendations: [{ title: "Memento", year: 2000, type: "movie", genres: ["Thriller"], reason: "A puzzle." }] });
      return json({ id: "1", object: "chat.completion", created: 1, model: body.model, choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", refusal: null, content } }] });
    });
    const { recommendWithAi } = await import("@/lib/recommend");
    for (let batch = 0; batch < 2; batch++) {
      const { recommendations } = await recommendWithAi(selection, [], NO_FEEDBACK, DEFAULT_FILTERS);
      expect(recommendations.map(({ title }) => title)).toEqual(["Memento"]);
    }
    expect(asked).toEqual(["openai/gpt-oss-120b", "openai/gpt-oss-20b", "openai/gpt-oss-20b"]);
  });
});

describe("with a TMDB key only", () => {
  let requests: URL[] = [];

  beforeEach(() => {
    vi.stubEnv("TMDB_API_KEY", "test-key");
    requests = [];
    vi.stubGlobal("fetch", async (input: string | URL) => {
      const url = new URL(input);
      requests.push(url);
      return tmdbResponse(url);
    });
  });

  it("asks TMDB for titles on the chosen service, leaving out paid add-on channels", async () => {
    await getRecommendations(selection, [], NO_FEEDBACK, {
      ...DEFAULT_FILTERS, format: "movie", platforms: ["max"], availability: "included",
    });
    const discover = requests.filter((url) => url.pathname.includes("/discover/"));
    expect(discover.length).toBeGreaterThan(0);
    for (const url of discover) {
      expect(Object.fromEntries(url.searchParams)).toMatchObject({
        watch_region: "GB", with_watch_providers: "1899", with_watch_monetization_types: "flatrate|free|ads",
      });
    }
  });

  it("only returns titles that fit the filters", async () => {
    const onNetflix = await getRecommendations(selection, [], NO_FEEDBACK, { ...DEFAULT_FILTERS, platforms: ["netflix"], availability: "included" });
    expect(onNetflix.recommendations.length).toBeGreaterThan(0);
    const onDisney = await getRecommendations(selection, [], NO_FEEDBACK, { ...DEFAULT_FILTERS, platforms: ["disney"], availability: "included" });
    expect(onDisney.recommendations).toEqual([]);
  });

  it("searches by the genres of the picks when no mood is chosen", async () => {
    await getRecommendations({ ...selection, moods: [] }, [], NO_FEEDBACK, { ...DEFAULT_FILTERS, format: "movie" });
    const genres = requests.filter((url) => url.pathname.endsWith("/discover/movie")).map((url) => url.searchParams.get("with_genres"));
    expect(genres).toContain("28,878");
  });

  it("turns a typed vibe into themes and genres", async () => {
    const vibe = "funny heist films in Paris";
    const { recommendations } = await getRecommendations({ titles: [], moods: [], vibe }, [], NO_FEEDBACK, { ...DEFAULT_FILTERS, format: "movie" });
    const discover = requests.filter((url) => url.pathname.endsWith("/discover/movie"));
    expect(discover.map((url) => url.searchParams.get("with_keywords"))).toEqual(expect.arrayContaining(["501", "502"]));
    expect(discover.map((url) => url.searchParams.get("with_genres"))).toContain("35");
    expect(recommendations[0]?.reason).toMatch(/fits “heist and paris”/);
  });

  it("follows what was saved from earlier batches", async () => {
    await getRecommendations(selection, [], { saved: [{ title: "Tenet", year: 2020, type: "movie" }], passed: [] }, DEFAULT_FILTERS);
    expect(requests.some((url) => url.pathname.endsWith("/movie/3/recommendations"))).toBe(true);
  });
});
