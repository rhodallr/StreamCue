import "server-only";

import type { CriticRatings } from "@/types";

const WEEK = 7 * 24 * 60 * 60;

interface OmdbTitle {
  Response: "True" | "False";
  Error?: string;
  imdbRating?: string;
  Ratings?: { Source: string; Value: string }[];
}

export function hasOmdbKey(): boolean {
  return Boolean(process.env.OMDB_API_KEY?.trim());
}

/** OMDb writes "N/A" where it has no score. */
function toNumber(value: string | undefined): number | null {
  const number = Number.parseFloat(value ?? "");
  return Number.isFinite(number) ? number : null;
}

export async function getCriticRatings(imdbId: string): Promise<CriticRatings> {
  const params = new URLSearchParams({ i: imdbId, apikey: process.env.OMDB_API_KEY?.trim() ?? "" });
  // Cached for a week, because the free plan allows 1,000 lookups a day.
  const response = await fetch(`https://www.omdbapi.com/?${params}`, {
    next: { revalidate: WEEK },
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error(`OMDb responded ${response.status}`);
  const title = (await response.json()) as OmdbTitle;
  if (title.Response === "False") throw new Error(`OMDb: ${title.Error ?? "unknown error"}`);
  return {
    imdb: toNumber(title.imdbRating),
    rottenTomatoes: toNumber(title.Ratings?.find(({ Source }) => Source === "Rotten Tomatoes")?.Value),
  };
}
