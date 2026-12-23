import "server-only";

import type { Feedback, Filters, Recommendation, RecommendResponse, TasteSelection, TitleRef } from "@/types";
import type { GroupPerson } from "@/types/group";
import { BATCH_SIZE } from "@/lib/constants";
import { isAiAvailable, pickWithAi, type AiPick } from "@/lib/ai";
import { matchesFilters } from "@/lib/filters";
import { findSample, recommendFromSamples, toDetails } from "@/lib/recommend-local";
import { recommendFromTmdb } from "@/lib/recommend-tmdb";
import { includesTitle, normalizeTitle } from "@/lib/titles";
import { findOnTmdb, getTmdbDetails, hasTmdbKey } from "@/lib/tmdb";

function logFailure(source: string, error: unknown): void {
  console.error(`[recommend] ${source} failed:`, error instanceof Error ? error.message : error);
}

/** Resolves to null instead of failing the batch when a single lookup goes wrong. */
async function orNull<T>(promise: Promise<T>): Promise<T | null> {
  try {
    return await promise;
  } catch (error) {
    logFailure("TMDB lookup", error);
    return null;
  }
}

function withoutRepeats<T extends TitleRef>(items: readonly T[], seen: readonly TitleRef[]): T[] {
  const kept: T[] = [];
  for (const item of items) {
    if (!includesTitle(seen, item) && !includesTitle(kept, item)) kept.push(item);
  }
  return kept;
}

async function enrichFromTmdb(pick: AiPick): Promise<Recommendation | null> {
  const match = await findOnTmdb(pick);
  const details = match && (await getTmdbDetails(match));
  return details && { ...details, reason: pick.reason };
}

function enrichFromSamples(pick: AiPick): Recommendation {
  const sample = findSample(pick);
  if (sample) return { ...toDetails(sample), reason: pick.reason };
  return {
    id: `ai-${pick.type}-${pick.year}-${normalizeTitle(pick.title).replace(/ /g, "-")}`,
    title: pick.title,
    year: pick.year,
    type: pick.type,
    genres: pick.genres,
    reason: pick.reason,
    posterUrl: null,
    imdbId: null,
    wikidataId: null,
    runtime: null,
    seasons: null,
    episodes: null,
    rating: null,
    offers: [],
    watchUrl: null,
  };
}

/** Fills in a title chosen by the AI, or null when TMDB doesn't know it. */
export async function enrich(pick: AiPick): Promise<Recommendation | null> {
  return hasTmdbKey() ? orNull(enrichFromTmdb(pick)) : enrichFromSamples(pick);
}

async function recommendWithAi(
  selection: TasteSelection,
  exclude: readonly TitleRef[],
  feedback: Feedback,
  filters: Filters,
  people: readonly GroupPerson[],
): Promise<RecommendResponse> {
  const seen = [...selection.titles, ...exclude];
  const picks = withoutRepeats(await pickWithAi(selection, exclude, feedback, filters, people), seen);

  if (hasTmdbKey()) {
    const enriched = await Promise.all(picks.map((pick) => orNull(enrichFromTmdb(pick))));
    // The AI can only guess where a title streams, so check, and make up the difference without it.
    const found = withoutRepeats(enriched.filter((item) => item !== null), seen)
      .filter((item) => matchesFilters(item, filters))
      .slice(0, BATCH_SIZE);
    const extra =
      found.length < BATCH_SIZE
        ? ((await orNull(recommendFromTmdb(selection, [...exclude, ...found], feedback, filters))) ?? [])
        : [];
    return { recommendations: [...found, ...extra].slice(0, BATCH_SIZE), picks: "ai", metadata: "tmdb" };
  }
  return {
    recommendations: picks.slice(0, BATCH_SIZE).map(enrichFromSamples),
    picks: "ai",
    metadata: "sample",
  };
}

export async function recommendWithoutAi(
  selection: TasteSelection,
  exclude: readonly TitleRef[],
  feedback: Feedback,
  filters: Filters,
): Promise<RecommendResponse> {
  if (hasTmdbKey()) {
    try {
      const recommendations = await recommendFromTmdb(selection, exclude, feedback, filters);
      return { recommendations, picks: "tmdb", metadata: "tmdb" };
    } catch (error) {
      logFailure("TMDB", error);
    }
  }
  return { recommendations: recommendFromSamples(selection, exclude, filters), picks: "sample", metadata: "sample" };
}

/**
 * Tries the best available source first and falls back, so the page always has something to show.
 * `people` is only given when a group is choosing together.
 */
export async function getRecommendations(
  selection: TasteSelection,
  exclude: readonly TitleRef[],
  feedback: Feedback,
  filters: Filters,
  people: readonly GroupPerson[] = [],
): Promise<RecommendResponse> {
  if (isAiAvailable()) {
    try {
      return await recommendWithAi(selection, exclude, feedback, filters, people);
    } catch (error) {
      logFailure("AI", error);
    }
  }
  return recommendWithoutAi(selection, exclude, feedback, filters);
}
