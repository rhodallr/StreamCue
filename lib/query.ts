import type { Filters, Genre, MoodId, PlatformId, TasteSelection, TitleRef } from "@/types";
import { GENRES, MAX_TITLES, MAX_VIBE_LENGTH, MOODS, PLATFORMS, PRICE_CEILING } from "@/lib/constants";
import { includesTitle } from "@/lib/titles";

export const DEFAULT_FILTERS: Filters = {
  platforms: [],
  availability: "all",
  minPrice: 0,
  maxPrice: PRICE_CEILING,
  format: "all",
  genres: [],
};

/** Titles are stored as `type~year~title`, so a results link can be shared or bookmarked. */
function encodeTitle({ type, year, title }: TitleRef): string {
  return `${type}~${year ?? ""}~${title}`;
}

function decodeTitle(value: string): TitleRef | null {
  const match = /^(movie|tv)~(\d{4})?~(.{1,150})$/u.exec(value);
  const title = match?.[3]?.trim();
  if (!match || !title) return null;
  return { type: match[1] === "tv" ? "tv" : "movie", year: match[2] ? Number(match[2]) : null, title };
}

function parseList<T extends string>(value: string | null, allowed: readonly T[]): T[] {
  const requested = new Set((value ?? "").split(","));
  return allowed.filter((entry) => requested.has(entry));
}

const MOOD_IDS: readonly MoodId[] = MOODS.map((mood) => mood.id);
const PLATFORM_IDS: readonly PlatformId[] = PLATFORMS.map((platform) => platform.id);

export function parseSelection(params: URLSearchParams): TasteSelection {
  const titles: TitleRef[] = [];
  for (const value of params.getAll("t")) {
    const title = decodeTitle(value);
    if (title && !includesTitle(titles, title)) titles.push(title);
    if (titles.length === MAX_TITLES) break;
  }
  return {
    titles,
    moods: parseList(params.get("moods"), MOOD_IDS),
    vibe: (params.get("vibe") ?? "").trim().slice(0, MAX_VIBE_LENGTH),
  };
}

export function serializeSelection({ titles, moods, vibe }: TasteSelection): URLSearchParams {
  const params = new URLSearchParams();
  for (const title of titles) params.append("t", encodeTitle(title));
  if (moods.length > 0) params.set("moods", moods.join(","));
  if (vibe.trim()) params.set("vibe", vibe.trim());
  return params;
}

export function isEmptySelection({ titles, moods, vibe }: TasteSelection): boolean {
  return titles.length === 0 && moods.length === 0 && vibe.trim() === "";
}

function parsePrice(value: string | null, fallback: number): number {
  if (value === null || value.trim() === "") return fallback;
  const price = Number(value);
  return Number.isFinite(price) ? Math.min(PRICE_CEILING, Math.max(0, Math.round(price))) : fallback;
}

export function parseFilters(params: URLSearchParams): Filters {
  const availability = params.get("availability");
  const format = params.get("format");
  const minPrice = parsePrice(params.get("min"), 0);
  const maxPrice = parsePrice(params.get("max"), PRICE_CEILING);
  return {
    platforms: parseList(params.get("platforms"), PLATFORM_IDS),
    availability: availability === "included" || availability === "paid" ? availability : "all",
    minPrice: Math.min(minPrice, maxPrice),
    maxPrice: Math.max(minPrice, maxPrice),
    format: format === "movie" || format === "tv" ? format : "all",
    genres: parseList<Genre>(params.get("genres"), GENRES),
  };
}

export function serializeFilters(filters: Filters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.platforms.length > 0) params.set("platforms", filters.platforms.join(","));
  if (filters.availability !== "all") params.set("availability", filters.availability);
  if (filters.availability === "paid") {
    if (filters.minPrice > 0) params.set("min", String(filters.minPrice));
    if (filters.maxPrice < PRICE_CEILING) params.set("max", String(filters.maxPrice));
  }
  if (filters.format !== "all") params.set("format", filters.format);
  if (filters.genres.length > 0) params.set("genres", filters.genres.join(","));
  return params;
}

export function resultsQuery(selection: TasteSelection, filters: Filters = DEFAULT_FILTERS): string {
  return new URLSearchParams([
    ...serializeSelection(selection),
    ...serializeFilters(filters),
  ]).toString();
}
