import type { MediaType, TitleRef } from "@/types";

export function normalizeTitle(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Sources disagree on release years by one often enough that an exact match is too strict. */
export function isSameTitle(a: TitleRef, b: TitleRef): boolean {
  if (a.type !== b.type || normalizeTitle(a.title) !== normalizeTitle(b.title)) return false;
  return a.year === null || b.year === null || Math.abs(a.year - b.year) <= 1;
}

export function includesTitle(list: readonly TitleRef[], title: TitleRef): boolean {
  return list.some((entry) => isSameTitle(entry, title));
}

export function typeLabel(type: MediaType): string {
  return type === "movie" ? "Movie" : "TV Series";
}
