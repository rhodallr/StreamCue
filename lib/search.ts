import "server-only";

import type { SearchResponse, TitleSummary } from "@/types";
import { searchSamples } from "@/lib/recommend-local";
import { includesTitle } from "@/lib/titles";
import { hasTmdbKey, searchTmdb } from "@/lib/tmdb";
import { searchWikipedia } from "@/lib/wikipedia";

const MAX_RESULTS = 8;

async function attempt(source: string, search: Promise<TitleSummary[]>): Promise<TitleSummary[]> {
  try {
    return await search;
  } catch (error) {
    console.error(`[search] ${source} failed:`, error instanceof Error ? error.message : error);
    return [];
  }
}

/** TMDB when it's configured, otherwise Wikipedia plus the samples (which have posters). */
export async function searchTitles(query: string): Promise<SearchResponse> {
  if (hasTmdbKey()) {
    const results = await attempt("TMDB", searchTmdb(query));
    if (results.length > 0) return { results, source: "tmdb" };
  }
  const samples = searchSamples(query);
  const found = await attempt("Wikipedia", searchWikipedia(query));
  if (found.length === 0) return { results: samples, source: "sample" };

  const extra = found.filter((title) => !includesTitle(samples, title));
  return { results: [...samples, ...extra].slice(0, MAX_RESULTS), source: "wikipedia" };
}
