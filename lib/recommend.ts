import "server-only";

import type { Filters, Genre, Recommendation, RecommendResponse, TasteSelection, TitleRef } from "@/types";
import { BATCH_SIZE, getMood } from "@/lib/constants";
import { hasOpenAiKey, pickWithOpenAi, type AiPick } from "@/lib/openai";
import { findSample, recommendFromSamples, toDetails } from "@/lib/recommend-local";
import { includesTitle, normalizeTitle } from "@/lib/titles";
import { discover, findOnTmdb, getRelated, getTmdbDetails, hasTmdbKey, type TmdbMatch } from "@/lib/tmdb";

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
    overview: "",
    rating: null,
    offers: [],
    watchUrl: null,
  };
}

async function recommendWithAi(
  selection: TasteSelection,
  exclude: readonly TitleRef[],
  filters: Filters,
): Promise<RecommendResponse> {
  const seen = [...selection.titles, ...exclude];
  const picks = withoutRepeats(await pickWithOpenAi(selection, exclude, filters), seen);

  if (hasTmdbKey()) {
    const enriched = await Promise.all(picks.map((pick) => orNull(enrichFromTmdb(pick))));
    const found = withoutRepeats(enriched.filter((item) => item !== null), seen).slice(0, BATCH_SIZE);
    if (found.length > 0 || picks.length === 0) {
      return { recommendations: found, picks: "openai", metadata: "tmdb" };
    }
  }
  return {
    recommendations: picks.slice(0, BATCH_SIZE).map(enrichFromSamples),
    picks: "openai",
    metadata: "sample",
  };
}

function listGenres(genres: readonly Genre[]): string {
  return genres.slice(0, 2).join(" and ").toLowerCase();
}

/** Without OpenAI, lean on TMDB's own "viewers also liked" data and genre discovery. */
async function recommendWithTmdb(
  selection: TasteSelection,
  exclude: readonly TitleRef[],
  filters: Filters,
): Promise<RecommendResponse> {
  const seen = [...selection.titles, ...exclude];
  const page = 1 + Math.floor(exclude.length / BATCH_SIZE);
  const seeds = (await Promise.all(selection.titles.map(findOnTmdb))).filter((match) => match !== null);

  const related = await Promise.all(
    seeds.map(async (seed) =>
      ((await orNull(getRelated(seed, Math.ceil(page / 2)))) ?? []).map((match) => ({ match, because: seed.title })),
    ),
  );
  // Interleave, so each pick contributes rather than the first one dominating.
  const longest = Math.max(0, ...related.map((list) => list.length));
  const candidates: { match: TmdbMatch; because: string | null }[] = [];
  for (let index = 0; index < longest; index++) {
    for (const list of related) {
      const entry = list[index];
      if (entry) candidates.push(entry);
    }
  }

  const genres = filters.genres.length > 0 ? filters.genres : selection.moods.flatMap((id) => getMood(id).genres);
  const [movies, shows] = await Promise.all([
    filters.format === "tv" ? [] : discover("movie", genres, page),
    filters.format === "movie" ? [] : discover("tv", genres, page),
  ]);
  const discovered: typeof candidates = [];
  for (let index = 0; index < Math.max(movies.length, shows.length); index++) {
    for (const match of [movies[index], shows[index]]) {
      if (match) discovered.push({ match, because: null });
    }
  }

  const matchesFormat = ({ match }: { match: TmdbMatch }) => filters.format === "all" || match.type === filters.format;
  // With moods selected, reserve part of the batch for them.
  const relatedShare = selection.moods.length > 0 ? 8 : BATCH_SIZE;
  const wanted = candidates.filter(matchesFormat);
  const ordered = [...wanted.slice(0, relatedShare), ...discovered, ...wanted.slice(relatedShare)];
  const reasons = new Map(ordered.map(({ match, because }) => [match.id, because] as const).reverse());
  const chosen = withoutRepeats(ordered.map(({ match }) => match), seen).slice(0, BATCH_SIZE);

  const details = await Promise.all(chosen.map((match) => orNull(getTmdbDetails(match))));
  const moodLabel = selection.moods[0] && getMood(selection.moods[0]).label.toLowerCase();
  const recommendations = details.flatMap((item): Recommendation[] => {
    if (!item) return [];
    const because = reasons.get(item.id);
    const kind = `${listGenres(item.genres)} ${item.type === "movie" ? "film" : "series"}`.trim();
    const reason = because
      ? `Viewers who liked ${because} also rate this ${kind}.`
      : `A highly rated ${kind}${moodLabel ? ` to suit your ${moodLabel} mood` : " worth your evening"}.`;
    return [{ ...item, reason }];
  });
  return { recommendations, picks: "tmdb", metadata: "tmdb" };
}

/** Tries the best available source first and falls back, so the page always has something to show. */
export async function getRecommendations(
  selection: TasteSelection,
  exclude: readonly TitleRef[],
  filters: Filters,
): Promise<RecommendResponse> {
  if (hasOpenAiKey()) {
    try {
      return await recommendWithAi(selection, exclude, filters);
    } catch (error) {
      logFailure("OpenAI", error);
    }
  }
  if (hasTmdbKey()) {
    try {
      return await recommendWithTmdb(selection, exclude, filters);
    } catch (error) {
      logFailure("TMDB", error);
    }
  }
  return { recommendations: recommendFromSamples(selection, exclude, filters), picks: "sample", metadata: "sample" };
}
