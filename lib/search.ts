import "server-only";

import type { SearchResponse, TitleSummary } from "@/types";
import { searchSamples } from "@/lib/recommend-local";
import { includesTitle, matchesTyping, normalizeTitle } from "@/lib/titles";
import { findOnTmdb, getPopular, hasTmdbKey, searchTmdb, type TmdbMatch } from "@/lib/tmdb";
import { searchWikipedia } from "@/lib/wikipedia";

const MAX_RESULTS = 8;

async function attempt<T>(source: string, search: Promise<T[]>): Promise<T[]> {
  try {
    return await search;
  } catch (error) {
    console.error(`[search] ${source} failed:`, error instanceof Error ? error.message : error);
    return [];
  }
}

/** Favours well-known titles, then ones that begin with or equal what was typed. */
function relevance({ title, votes }: TmdbMatch, needle: string): number {
  const name = normalizeTitle(title);
  const startsWith = name.startsWith(needle) || name.replace(/^the /, "").startsWith(needle);
  return Math.log10(votes + 1) + (startsWith ? 1 : 0) + (name === needle ? 1 : 0);
}

const POPULAR_PAGES = 40;
let popularTitles: Promise<TmdbMatch[]> | null = null;

/** About 1,600 well-known films and series, kept in memory after the first search. */
function getPopularTitles(): Promise<TmdbMatch[]> {
  popularTitles ??= loadPopularTitles().then((titles) => {
    // Try again next time rather than remembering a failure.
    if (titles.length === 0) popularTitles = null;
    return titles;
  });
  return popularTitles;
}

async function loadPopularTitles(): Promise<TmdbMatch[]> {
  const titles: TmdbMatch[] = [];
  const batchSize = 10;
  // In batches, to stay well inside TMDB's rate limit.
  for (let start = 1; start <= POPULAR_PAGES; start += batchSize) {
    const pages = Array.from({ length: batchSize }, (_, index) => start + index);
    const lists = await Promise.allSettled(
      pages.flatMap((page) => [getPopular("movie", page), getPopular("tv", page)]),
    );
    const loaded = lists.flatMap((list) => (list.status === "fulfilled" ? list.value : []));
    if (loaded.length === 0) break;
    titles.push(...loaded);
  }
  return titles;
}

/**
 * TMDB's own search matches whole words: "friend" doesn't find Friends, nor "the off" The Office.
 * Checking what's typed against popular titles fills that gap.
 */
async function searchWithTmdb(query: string): Promise<TitleSummary[]> {
  const [direct, popular] = await Promise.all([attempt("TMDB", searchTmdb(query)), getPopularTitles()]);
  const completed = popular.filter(({ title }) => matchesTyping(title, query));
  const matches = new Map<string, TmdbMatch>();
  for (const match of [...direct, ...completed]) {
    if (match.released) matches.set(match.id, match);
  }
  const needle = normalizeTitle(query);
  return [...matches.values()]
    .sort((a, b) => relevance(b, needle) - relevance(a, needle))
    .slice(0, MAX_RESULTS)
    .map(({ id, title, year, type, posterUrl }) => ({ id, title, year, type, posterUrl }));
}

/** Adds posters and drops anything TMDB doesn't know. */
async function addPosters(titles: readonly TitleSummary[]): Promise<TitleSummary[]> {
  const matches = await Promise.all(titles.map((title) => findOnTmdb(title).catch(() => null)));
  return matches.flatMap((match) => {
    if (!match?.released) return [];
    const { id, title, year, type, posterUrl } = match;
    return [{ id, title, year, type, posterUrl }];
  });
}

export async function searchTitles(query: string): Promise<SearchResponse> {
  if (hasTmdbKey()) {
    const results = await searchWithTmdb(query);
    if (results.length > 0) return { results, source: "tmdb" };
  }

  // Wikipedia forgives small typos and needs no key, but limits how often we can ask.
  const found = await attempt("Wikipedia", searchWikipedia(query));
  if (hasTmdbKey()) {
    const results = await addPosters(found);
    if (results.length > 0) return { results, source: "tmdb" };
  }

  // Without TMDB, list the samples first because they have posters.
  const samples = searchSamples(query);
  if (found.length === 0) return { results: samples, source: "sample" };
  const extra = found.filter((title) => !includesTitle(samples, title));
  return { results: [...samples, ...extra].slice(0, MAX_RESULTS), source: "wikipedia" };
}
