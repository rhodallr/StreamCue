import { NextResponse, type NextRequest } from "next/server";
import type { CriticRatings } from "@/types";
import { getOmdbScores, hasOmdbKey } from "@/lib/omdb";
import { getWikipediaTomatometer } from "@/lib/wikipedia-ratings";

/** Looked up one title at a time, as cards come into view, to stay within OMDb's daily limit. */
export async function GET({ nextUrl }: NextRequest): Promise<NextResponse<CriticRatings | { error: string }>> {
  const imdbId = nextUrl.searchParams.get("id") ?? "";
  const wikidataId = nextUrl.searchParams.get("wikidata");
  const type = nextUrl.searchParams.get("type") === "tv" ? "tv" : "movie";
  if (!/^tt\d{5,10}$/.test(imdbId) || (wikidataId !== null && !/^Q\d{1,12}$/.test(wikidataId))) {
    return NextResponse.json({ error: "That request wasn't valid." }, { status: 400 });
  }

  let complete = true;
  function report(source: string, error: unknown): null {
    complete = false;
    console.error(`[ratings] ${source} failed:`, error instanceof Error ? error.message : error);
    return null;
  }

  const omdb = hasOmdbKey() ? await getOmdbScores(imdbId).catch((error: unknown) => report("OMDb", error)) : null;
  const ratings: CriticRatings = {
    imdb: omdb?.imdb ?? null,
    rottenTomatoes: omdb?.rottenTomatoes ?? null,
    rottenTomatoesScope: null,
    rottenTomatoesUrl: null,
  };
  if (ratings.rottenTomatoes === null) {
    const wiki = await getWikipediaTomatometer(imdbId, wikidataId, type).catch((error: unknown) => report("Wikipedia", error));
    ratings.rottenTomatoes = wiki?.tomatometer?.score ?? null;
    ratings.rottenTomatoesScope = wiki?.tomatometer?.scope ?? null;
    ratings.rottenTomatoesUrl = wiki?.url ?? null;
  }

  // A source being down is temporary, so only complete answers are worth keeping.
  return NextResponse.json(ratings, {
    headers: { "cache-control": complete ? "public, max-age=3600, s-maxage=604800" : "no-store" },
  });
}
