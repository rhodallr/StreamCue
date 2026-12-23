import { z } from "zod";
import type { MoodId, PlatformId } from "@/types";
import { GENRES, MAX_TITLES, MAX_VIBE_LENGTH, MOODS, PLATFORMS, PRICE_CEILING } from "@/lib/constants";

export const titleSchema = z.object({
  title: z.string().trim().min(1).max(150),
  year: z.number().int().min(1870).max(2100).nullable(),
  type: z.enum(["movie", "tv"]),
});

export const tasteShape = {
  titles: z.array(titleSchema).max(MAX_TITLES).default([]),
  moods: z.array(z.enum(MOODS.map((mood): MoodId => mood.id))).max(MOODS.length).default([]),
  vibe: z.string().trim().max(MAX_VIBE_LENGTH).default(""),
};

const priceSchema = z.number().min(0).max(PRICE_CEILING);

export const filtersSchema = z.object({
  platforms: z.array(z.enum(PLATFORMS.map((platform): PlatformId => platform.id))).max(PLATFORMS.length),
  availability: z.enum(["all", "included", "paid"]),
  minPrice: priceSchema,
  maxPrice: priceSchema,
  format: z.enum(["all", "movie", "tv"]),
  genres: z.array(z.enum(GENRES)).max(GENRES.length),
});
