import "server-only";

import type { TitleSummary } from "@/types";
import { STARTER_TITLES } from "@/lib/mock-data";
import { findOnTmdb, hasTmdbKey } from "@/lib/tmdb";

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
