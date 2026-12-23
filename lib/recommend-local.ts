import type { Filters, Recommendation, TasteSelection, TitleDetails, TitleRef } from "@/types";
import { BATCH_SIZE, getMood } from "@/lib/constants";
import { matchesFilters } from "@/lib/filters";
import { SAMPLE_TITLES, type SampleTitle } from "@/lib/mock-data";
import { includesTitle, isSameTitle, normalizeTitle } from "@/lib/titles";

function overlap<T>(a: readonly T[], b: readonly T[]): number {
  return a.filter((entry) => b.includes(entry)).length;
}

function explain(candidate: SampleTitle, seeds: readonly SampleTitle[], selection: TasteSelection): string {
  const closest = seeds
    .map((seed) => ({ seed, score: overlap(seed.genres, candidate.genres) + overlap(seed.moods, candidate.moods) }))
    .filter(({ score }) => score > 1)
    .sort((a, b) => b.score - a.score)[0];
  if (closest) return `Because you liked ${closest.seed.title}: ${candidate.hook}.`;

  const mood = selection.moods.find((id) => candidate.moods.includes(id));
  if (mood) return `For your “${getMood(mood).label}” mood: ${candidate.hook}.`;

  return `A well-loved change of pace: ${candidate.hook}.`;
}

/** Ranks the sample titles without any API, so the whole app works offline. */
export function recommendFromSamples(
  selection: TasteSelection,
  exclude: readonly TitleRef[],
  filters: Filters,
): Recommendation[] {
  const seen = [...selection.titles, ...exclude];
  const seeds = SAMPLE_TITLES.filter((title) => includesTitle(selection.titles, title));
  const vibeWords = normalizeTitle(selection.vibe).split(" ").filter((word) => word.length > 3);

  const score = (candidate: SampleTitle): number => {
    const seedScore = seeds.reduce(
      (total, seed) => total + overlap(seed.genres, candidate.genres) + overlap(seed.moods, candidate.moods),
      0,
    );
    const text = normalizeTitle(`${candidate.overview} ${candidate.hook} ${candidate.genres.join(" ")}`);
    const vibeScore = vibeWords.filter((word) => text.includes(word)).length;
    return (
      (seeds.length > 0 ? (seedScore / seeds.length) * 2 : 0) +
      overlap(selection.moods, candidate.moods) * 3 +
      vibeScore * 3 +
      (candidate.rating ?? 0) / 10 +
      // Titles that fit the current filters come first in the next batch.
      (matchesFilters(candidate, filters) ? 100 : 0)
    );
  };

  return SAMPLE_TITLES.filter((title) => !includesTitle(seen, title))
    .map((title) => ({ title, score: score(title) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, BATCH_SIZE)
    .map(({ title }) => ({ ...toDetails(title), reason: explain(title, seeds, selection) }));
}

export function toDetails(sample: SampleTitle): TitleDetails {
  const { id, title, year, type, posterUrl, imdbId, wikidataId, genres, rating, offers, watchUrl, runtime, seasons, episodes } = sample;
  return { id, title, year, type, posterUrl, imdbId, wikidataId, genres, rating, offers, watchUrl, runtime, seasons, episodes };
}

export function findSample(ref: TitleRef): SampleTitle | undefined {
  return SAMPLE_TITLES.find((sample) => isSameTitle(sample, ref));
}

export function searchSamples(query: string) {
  const needle = normalizeTitle(query);
  if (!needle) return [];
  return SAMPLE_TITLES.filter((sample) => normalizeTitle(sample.title).includes(needle))
    .sort((a, b) => Number(normalizeTitle(b.title).startsWith(needle)) - Number(normalizeTitle(a.title).startsWith(needle)))
    .slice(0, 8)
    .map(({ id, title, year, type, posterUrl }) => ({ id, title, year, type, posterUrl }));
}
