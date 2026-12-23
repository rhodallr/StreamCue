import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { searchTitles } from "@/lib/search";

// Shapes and descriptions copied from real Wikipedia responses.
const WORD_RESULTS: Record<string, [string, string][]> = {
  "the lord of the ring": [
    ["The Lord of the Rings: The Rings of Power", "American fantasy television series"],
    ["The Lord of the Rings (film series)", "2001–2003 films by Peter Jackson"],
    ["The Lord of the Rings: The Hunt for Gollum", "Upcoming fantasy film by Andy Serkis"],
    ["The Lord of the Rings: The Fellowship of the Ring", "2001 film by Peter Jackson"],
    ["The Lord of the Rings (1978 film)", "Animated fantasy film by Ralph Bakshi"],
    ["Summer House (2017 TV series)", "American reality television series on Bravo"],
  ],
};
const PREFIX_RESULTS: Record<string, [string, string][]> = {
  "harry po": [
    ["Harry Potter", "Fantasy literature series by J. K. Rowling"],
    ["Harry Potter (film series)", "2001–2011 fantasy films"],
    ["Harry Potter and the Goblet of Fire (film)", "2005 film by Mike Newell"],
  ],
};

PREFIX_RESULTS["stranger thngs"] = [
  ["Stranger Things", "American television series (2016–2025)"],
  ["Stranger Things season 5", "Season of television series"],
];

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function stubWikipedia() {
  vi.stubGlobal("fetch", async (input: string | URL) => {
    const url = new URL(input);
    if (url.hostname !== "en.wikipedia.org") return json({}, 401);
    const byWords = url.searchParams.get("generator") === "search";
    const query = byWords
      ? (url.searchParams.get("gsrsearch") ?? "").replace(/ hastemplate:.*/, "").replace(/intitle:|\*/g, "")
      : (url.searchParams.get("gpssearch") ?? "");
    const pages = (byWords ? WORD_RESULTS : PREFIX_RESULTS)[query] ?? [];
    return json({ query: { pages: pages.map(([title, description], index) => ({ pageid: title.length, title, description, index })) } });
  });
}

beforeEach(() => {
  vi.stubEnv("TMDB_API_KEY", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("searchTitles without a TMDB key", () => {
  it("finds real titles from an unfinished name, leaving out franchises and unreleased films", async () => {
    stubWikipedia();
    const { results, source } = await searchTitles("the lord of the ring");
    expect(source).toBe("wikipedia");
    expect(results.map(({ title, year, type }) => [title, year, type])).toEqual([
      ["The Lord of the Rings: The Rings of Power", null, "tv"],
      ["The Lord of the Rings: The Fellowship of the Ring", 2001, "movie"],
      ["The Lord of the Rings", 1978, "movie"],
    ]);
  });

  it("completes a very short last word", async () => {
    stubWikipedia();
    const { results } = await searchTitles("harry po");
    expect(results.map(({ title, year }) => [title, year])).toEqual([["Harry Potter and the Goblet of Fire", 2005]]);
  });

  it("forgives a typo", async () => {
    stubWikipedia();
    const { results } = await searchTitles("stranger thngs");
    expect(results.map(({ title, year }) => [title, year])).toEqual([["Stranger Things", 2016]]);
  });

  it("still finds samples when Wikipedia is down", async () => {
    vi.stubGlobal("fetch", async () => json({}, 503));
    const { results, source } = await searchTitles("incep");
    expect(source).toBe("sample");
    expect(results.map(({ title }) => title)).toEqual(["Inception"]);
  });

  it("falls through to Wikipedia when TMDB rejects the key", async () => {
    vi.stubEnv("TMDB_API_KEY", "bad-key");
    stubWikipedia();
    expect((await searchTitles("harry po")).source).toBe("wikipedia");
  });
});

describe("searchTitles with a TMDB key", () => {
  it("adds completions TMDB misses, ranks known titles first and hides unreleased ones", async () => {
    vi.stubEnv("TMDB_API_KEY", "key");
    const friends = { id: 1, name: "Friends", first_air_date: "1994-09-22", poster_path: "/f.jpg", vote_count: 8000 };
    vi.stubGlobal("fetch", async (input: string | URL) => {
      const url = new URL(input);
      if (url.hostname === "en.wikipedia.org") {
        return json({ query: { pages: [{ pageid: 9, title: "Friends", description: "American television sitcom", index: 1 }] } });
      }
      if (url.pathname.endsWith("/search/tv")) return json({ results: [friends] });
      return json({
        results: [
          { id: 2, media_type: "tv", name: "Bed Friend", first_air_date: "2023-02-18", vote_count: 20 },
          { id: 3, media_type: "movie", title: "Friend Forever", release_date: "2999-01-01", vote_count: 0 },
          { id: 4, media_type: "person", name: "A Friend" },
        ],
      });
    });
    const { results, source } = await searchTitles("friend");
    expect(source).toBe("tmdb");
    expect(results.map(({ title }) => title)).toEqual(["Friends", "Bed Friend"]);
    expect(results[0]?.posterUrl).toBe("https://image.tmdb.org/t/p/w500/f.jpg");
  });
});
