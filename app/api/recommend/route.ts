import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import type { MoodId, PlatformId, RecommendResponse } from "@/types";
import { GENRES, MAX_EXCLUDED, MAX_FEEDBACK, MAX_TITLES, MAX_VIBE_LENGTH, MOODS, PLATFORMS, PRICE_CEILING } from "@/lib/constants";
import { DEFAULT_FILTERS, isEmptySelection } from "@/lib/query";
import { getRecommendations } from "@/lib/recommend";

// Allows for one slow OpenAI response plus the TMDB lookups.
export const maxDuration = 60;

const titleSchema = z.object({
  title: z.string().trim().min(1).max(150),
  year: z.number().int().min(1870).max(2100).nullable(),
  type: z.enum(["movie", "tv"]),
});

const priceSchema = z.number().min(0).max(PRICE_CEILING);

const requestSchema = z.object({
  titles: z.array(titleSchema).max(MAX_TITLES).default([]),
  moods: z.array(z.enum(MOODS.map((mood): MoodId => mood.id))).max(MOODS.length).default([]),
  vibe: z.string().trim().max(MAX_VIBE_LENGTH).default(""),
  exclude: z.array(titleSchema).max(MAX_EXCLUDED).default([]),
  saved: z.array(titleSchema).max(MAX_FEEDBACK).default([]),
  passed: z.array(titleSchema).max(MAX_FEEDBACK).default([]),
  filters: z
    .object({
      platforms: z.array(z.enum(PLATFORMS.map((platform): PlatformId => platform.id))).max(PLATFORMS.length),
      availability: z.enum(["all", "included", "paid"]),
      minPrice: priceSchema,
      maxPrice: priceSchema,
      format: z.enum(["all", "movie", "tv"]),
      genres: z.array(z.enum(GENRES)).max(GENRES.length),
    })
    .default(DEFAULT_FILTERS),
});

export async function POST(request: NextRequest): Promise<NextResponse<RecommendResponse | { error: string }>> {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "That request wasn't valid." }, { status: 400 });

  const { exclude, saved, passed, filters, ...selection } = parsed.data;
  if (isEmptySelection(selection)) {
    return NextResponse.json({ error: "Pick at least one title or vibe first." }, { status: 400 });
  }
  return NextResponse.json(await getRecommendations(selection, exclude, { saved, passed }, filters));
}
