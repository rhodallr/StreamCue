import "server-only";

import type { MediaType, TitleSummary } from "@/types";
import { normalizeTitle } from "@/lib/titles";

/**
 * Title search that needs no API key, used when TMDB isn't configured or finds nothing.
 * It knows titles, years and formats, but has no posters we could use.
 */
const API_URL = "https://en.wikipedia.org/w/api.php";
const DAY = 24 * 60 * 60;
const MAX_RESULTS = 8;

interface WikiPage {
  pageid: number;
  title: string;
  index: number;
  description?: string;
}

async function queryPages(params: Record<string, string>): Promise<WikiPage[]> {
  const url = `${API_URL}?${new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    prop: "description",
    ...params,
  })}`;
  const response = await fetch(url, {
    headers: { "user-agent": "StreamCue/1.0 (film and TV title search)" },
    next: { revalidate: DAY },
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Wikipedia responded ${response.status}`);
  const body = (await response.json()) as { error?: { info?: string }; query?: { pages?: WikiPage[] } };
  if (body.error) throw new Error(`Wikipedia: ${body.error.info ?? "unknown error"}`);
  return (body.query?.pages ?? []).sort((a, b) => a.index - b.index);
}

/** Matches words anywhere in the title, most-read articles first. */
function searchByWords(words: readonly string[]): Promise<WikiPage[]> {
  const terms = words.map((word, index) => `intitle:${word}${index === words.length - 1 ? "*" : ""}`);
  return queryPages({
    generator: "search",
    gsrsearch: `${terms.join(" ")} hastemplate:"Infobox film|Infobox television"`,
    gsrqiprofile: "popular_inclinks_pv",
    gsrnamespace: "0",
    gsrlimit: "30",
  });
}

/** Completes the start of a title. Copes with very short last words, which the word search doesn't. */
function searchByPrefix(query: string): Promise<WikiPage[]> {
  return queryPages({ generator: "prefixsearch", gpssearch: query, gpsnamespace: "0", gpslimit: "30" });
}

function mediaType(text: string): MediaType | null {
  if (/\b(film|movie)\b/i.test(text)) return "movie";
  if (/\b(television|tv|sitcom|miniseries|web series|anime series)\b/i.test(text)) return "tv";
  return null;
}

function toSummary(page: WikiPage): TitleSummary | null {
  const description = page.description ?? "";
  // The part in brackets tells apart articles that share a name, as in "Dune (2021 film)".
  const [, name = page.title, qualifier = ""] = /^(.+?) \(([^)]+)\)$/.exec(page.title) ?? [];
  const isAboutTitles =
    /^list of/i.test(page.title) ||
    /\b(film series|films|franchise|trilogy|upcoming|soundtrack|album|song|video game|episode of|season|character|fans|format|awards)\b/i.test(
      `${qualifier} ${description}`,
    );
  const type = mediaType(qualifier) ?? mediaType(description);
  if (isAboutTitles || !type) return null;

  const year = /\b(?:18|19|20)\d{2}\b/.exec(`${qualifier} ${description}`)?.[0];
  return { id: `wiki-${page.pageid}`, title: name, year: year ? Number(year) : null, type, posterUrl: null };
}

function matchesWords(title: string, words: readonly string[]): boolean {
  const titleWords = normalizeTitle(title).split(" ");
  return words.every((word) => titleWords.some((titleWord) => titleWord.startsWith(word)));
}

export async function searchWikipedia(query: string): Promise<TitleSummary[]> {
  const words = normalizeTitle(query).split(" ").filter(Boolean);
  if (words.length === 0) return [];

  const [byWords, byPrefix] = await Promise.allSettled([searchByWords(words), searchByPrefix(query)]);
  if (byWords.status === "rejected" && byPrefix.status === "rejected") throw byPrefix.reason;
  const wordMatches = byWords.status === "fulfilled" ? byWords.value.flatMap((page) => toSummary(page) ?? []) : [];
  const completions = byPrefix.status === "fulfilled" ? byPrefix.value.flatMap((page) => toSummary(page) ?? []) : [];

  // Articles can match through an old or alternative name, which looks random to the viewer.
  const exact = [...wordMatches, ...completions].filter(({ title }) => matchesWords(title, words));
  // Completions forgive small typos, so use them as they are when nothing matches letter for letter.
  const results = new Map((exact.length > 0 ? exact : completions).map((title) => [title.id, title]));

  const needle = normalizeTitle(query);
  const rank = ({ title }: TitleSummary) => {
    const normalized = normalizeTitle(title);
    return normalized === needle ? 0 : normalized.replace(/^the /, "").startsWith(needle.replace(/^the /, "")) ? 1 : 2;
  };
  return [...results.values()].sort((a, b) => rank(a) - rank(b)).slice(0, MAX_RESULTS);
}
