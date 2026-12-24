import "server-only";

import type { TitleRef, TitleSummary } from "@/types";
import { SAMPLE_TITLES } from "@/lib/mock-data";
import { includesTitle, isSameTitle } from "@/lib/titles";
import { findOnTmdb, hasTmdbKey } from "@/lib/tmdb";

/**
 * One well-known title for each kind of taste, so even a couple of picks say a lot. Phones show only these
 * until someone asks for more.
 */
const VARIED: readonly Omit<TitleSummary, "posterUrl">[] = [
  { id: "starter-interstellar", title: "Interstellar", year: 2014, type: "movie" }, // Sci-fi
  { id: "starter-bridgerton", title: "Bridgerton", year: 2020, type: "tv" }, // Romance
  { id: "starter-knives-out", title: "Knives Out", year: 2019, type: "movie" }, // Mystery
  { id: "starter-breaking-bad", title: "Breaking Bad", year: 2008, type: "tv" }, // Crime
  { id: "starter-spirited-away", title: "Spirited Away", year: 2001, type: "movie" }, // Animation and fantasy
  { id: "starter-ted-lasso", title: "Ted Lasso", year: 2020, type: "tv" }, // Comedy
  { id: "starter-get-out", title: "Get Out", year: 2017, type: "movie" }, // Horror
  { id: "starter-planet-earth", title: "Planet Earth II", year: 2016, type: "tv" }, // Documentary
];
const STARTER_COUNT = 24;

const samplePoster = (title: TitleRef) => SAMPLE_TITLES.find((sample) => isSameTitle(sample, title))?.posterUrl ?? null;

const STARTER_TITLES: readonly TitleSummary[] = [
  ...VARIED.map((title) => ({ ...title, posterUrl: samplePoster(title) })),
  ...SAMPLE_TITLES.filter((sample) => !includesTitle(VARIED, sample)),
].slice(0, STARTER_COUNT);

/** The home page picks, with real posters when TMDB is configured. */
export async function getStarterTitles(): Promise<TitleSummary[]> {
  const withPosters = hasTmdbKey();
  return Promise.all(
    STARTER_TITLES.map(async ({ id, title, year, type, posterUrl }) => {
      const match = withPosters ? await findOnTmdb({ title, year, type }).catch(() => null) : null;
      return { id, title, year, type, posterUrl: match?.posterUrl ?? posterUrl };
    }),
  );
}
