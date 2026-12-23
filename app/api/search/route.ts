import { NextResponse, type NextRequest } from "next/server";
import type { SearchResponse } from "@/types";
import { searchSamples } from "@/lib/recommend-local";
import { hasTmdbKey, searchTmdb } from "@/lib/tmdb";

export async function GET(request: NextRequest): Promise<NextResponse<SearchResponse>> {
  const query = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (query.length < 2) return NextResponse.json({ results: [], source: hasTmdbKey() ? "tmdb" : "sample" });

  if (hasTmdbKey()) {
    try {
      return NextResponse.json({ results: await searchTmdb(query), source: "tmdb" });
    } catch (error) {
      console.error("[search] TMDB failed:", error instanceof Error ? error.message : error);
    }
  }
  return NextResponse.json({ results: searchSamples(query), source: "sample" });
}
