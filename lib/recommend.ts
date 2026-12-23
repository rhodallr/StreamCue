import "server-only";

import type { Feedback, Filters, Genre, MediaType, Recommendation, RecommendResponse, TasteSelection, TitleRef } from "@/types";
import type { GroupPerson } from "@/types/group";
import { BATCH_SIZE, getMood } from "@/lib/constants";
import { hasOpenAiKey, pickWithOpenAi, type AiPick } from "@/lib/openai";
import { findSample, recommendFromSamples, toDetails } from "@/lib/recommend-local";
import { includesTitle, normalizeTitle } from "@/lib/titles";
import { discover, findOnTmdb, getRelated, getTmdbDetails, hasTmdbKey, type TmdbMatch } from "@/lib/tmdb";

const RECENT_SAVES = 5;
const MAX_DISCOVER_PAGES = 10;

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

/** Fills in a title chosen by OpenAI, or null when TMDB doesn't know it. */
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
  const picks = withoutRepeats(await pickWithOpenAi(selection, exclude, feedback, filters, people), seen);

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
  feedback: Feedback,
  filters: Filters,
): Promise<RecommendResponse> {
  const seen = [...selection.titles, ...exclude];
  // Recent saves count as extra picks, so the suggestions follow what the viewer responds to.
  const liked = [...selection.titles, ...feedback.saved.slice(-RECENT_SAVES)];
  const seeds = (await Promise.all(liked.map(findOnTmdb))).filter((match) => match !== null);

  const related = await Promise.all(
    seeds.map(async (seed) => {
      const pages = await Promise.all([1, 2].map((page) => orNull(getRelated(seed, page))));
      return pages.flatMap((matches) => matches ?? []).map((match) => ({ match, because: seed.title }));
    }),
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
  // Results are cached, so start from the top each time and look far enough down to get past what's been seen.
  const pageCount = Math.min(MAX_DISCOVER_PAGES, 1 + Math.ceil(exclude.length / BATCH_SIZE));
  const discoverAll = async (type: MediaType) => {
    if (filters.format !== "all" && filters.format !== type) return [];
    const pages = Array.from({ length: pageCount }, (_, index) => discover(type, genres, filters, index + 1));
    return (await Promise.all(pages)).flat();
  };
  const [movies, shows] = await Promise.all([discoverAll("movie"), discoverAll("tv")]);
  const discovered: typeof candidates = [];
  for (let index = 0; index < Math.max(movies.length, shows.length); index++) {
    for (const match of [movies[index], shows[index]]) {
      if (match) discovered.push({ match, because: null });
    }
  }

  const matchesFormat = ({ match }: { match: TmdbMatch }) => filters.format === "all" || match.type === filters.format;
  // Only discovery knows about moods, genres and services, so reserve part of the batch for it when those matter.
  const needsDiscovery =
    selection.moods.length > 0 ||
    filters.genres.length > 0 ||
    filters.platforms.length > 0 ||
    filters.availability !== "all";
  const relatedShare = needsDiscovery ? BATCH_SIZE / 2 : BATCH_SIZE;
  const wanted = candidates.filter((candidate) => matchesFormat(candidate) && !includesTitle(seen, candidate.match));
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

export async function recommendWithoutAi(
  selection: TasteSelection,
  exclude: readonly TitleRef[],
  feedback: Feedback,
  filters: Filters,
): Promise<RecommendResponse> {
  if (hasTmdbKey()) {
    try {
      return await recommendWithTmdb(selection, exclude, feedback, filters);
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
  if (hasOpenAiKey()) {
    try {
      return await recommendWithAi(selection, exclude, feedback, filters, people);
    } catch (error) {
      logFailure("OpenAI", error);
    }
  }
  return recommendWithoutAi(selection, exclude, feedback, filters);
}
