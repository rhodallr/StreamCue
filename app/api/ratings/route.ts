import { NextResponse, type NextRequest } from "next/server";
import type { CriticRatings } from "@/types";
import { getCriticRatings, hasOmdbKey } from "@/lib/omdb";

const NO_RATINGS: CriticRatings = { imdb: null, rottenTomatoes: null };

/** Looked up one title at a time, as cards come into view, to stay within OMDb's daily limit. */
export async function GET(request: NextRequest): Promise<NextResponse<CriticRatings>> {
  const imdbId = request.nextUrl.searchParams.get("id") ?? "";
  if (!/^tt\d{5,10}$/.test(imdbId)) return NextResponse.json(NO_RATINGS, { status: 400 });
  if (!hasOmdbKey()) return NextResponse.json(NO_RATINGS);

  try {
    return NextResponse.json(await getCriticRatings(imdbId), {
      headers: { "cache-control": "public, max-age=3600, s-maxage=604800" },
    });
  } catch (error) {
    console.error("[ratings] OMDb failed:", error instanceof Error ? error.message : error);
    return NextResponse.json(NO_RATINGS);
  }
}
