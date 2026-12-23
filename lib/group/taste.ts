import type { TasteSelection, TitleRef } from "@/types";
import { MAX_TITLES, MAX_VIBE_LENGTH } from "@/lib/constants";
import { includesTitle } from "@/lib/titles";

/** Takes titles from each person in turn, so nobody's taste is squeezed out by the limit. */
export function mergeTastes(tastes: readonly TasteSelection[]): TasteSelection {
  const titles: TitleRef[] = [];
  const longest = Math.max(0, ...tastes.map((taste) => taste.titles.length));
  for (let index = 0; index < longest; index++) {
    for (const taste of tastes) {
      const title = taste.titles[index];
      if (title && titles.length < MAX_TITLES && !includesTitle(titles, title)) titles.push(title);
    }
  }
  return {
    titles,
    moods: [...new Set(tastes.flatMap((taste) => taste.moods))],
    vibe: tastes.map((taste) => taste.vibe).filter(Boolean).join("; ").slice(0, MAX_VIBE_LENGTH),
  };
}
