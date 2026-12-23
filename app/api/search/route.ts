import { NextResponse, type NextRequest } from "next/server";
import type { SearchResponse } from "@/types";
import { searchTitles } from "@/lib/search";

export async function GET(request: NextRequest): Promise<NextResponse<SearchResponse>> {
  const query = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (query.length < 2) return NextResponse.json({ results: [], source: "sample" });
  return NextResponse.json(await searchTitles(query));
}
