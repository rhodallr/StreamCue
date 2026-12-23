import "server-only";

import type { SearchResponse, TitleSummary } from "@/types";
import { searchSamples } from "@/lib/recommend-local";
import { includesTitle, normalizeTitle } from "@/lib/titles";
import { findOnTmdb, hasTmdbKey, searchTmdb, type TmdbMatch } from "@/lib/tmdb";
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

/**
 * TMDB only matches whole words well: "friend" doesn't find Friends, nor "the off" The Office.
 * Wikipedia completes unfinished names, and TMDB then supplies those titles' posters.
 */
async function searchWithTmdb(query: string, completions: Promise<TitleSummary[]>): Promise<TitleSummary[]> {
  const [direct, completed] = await Promise.all([
    attempt("TMDB", searchTmdb(query)),
    completions.then((titles) => Promise.all(titles.map((title) => findOnTmdb(title).catch(() => null)))),
  ]);
  const matches = new Map<string, TmdbMatch>();
  for (const match of [...direct, ...completed]) {
    if (match?.released) matches.set(match.id, match);
  }
  const needle = normalizeTitle(query);
  return [...matches.values()]
    .sort((a, b) => relevance(b, needle) - relevance(a, needle))
    .slice(0, MAX_RESULTS)
    .map(({ id, title, year, type, posterUrl }) => ({ id, title, year, type, posterUrl }));
}

export async function searchTitles(query: string): Promise<SearchResponse> {
  const completions = attempt("Wikipedia", searchWikipedia(query));
  if (hasTmdbKey()) {
    const results = await searchWithTmdb(query, completions);
    if (results.length > 0) return { results, source: "tmdb" };
  }

  // Without TMDB, list the samples first because they have posters.
  const samples = searchSamples(query);
  const found = await completions;
  if (found.length === 0) return { results: samples, source: "sample" };
  const extra = found.filter((title) => !includesTitle(samples, title));
  return { results: [...samples, ...extra].slice(0, MAX_RESULTS), source: "wikipedia" };
}
