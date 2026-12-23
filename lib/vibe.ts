import "server-only";

import type { Genre } from "@/types";
import { normalizeTitle } from "@/lib/titles";
import { findKeywords } from "@/lib/tmdb";

const MAX_LOOKUPS = 16;
const MAX_THEMES = 5;

const GENRE_WORDS: Record<Genre, string[]> = {
  Action: ["action"],
  Adventure: ["adventure", "adventures", "adventurous"],
  Animation: ["animation", "animated", "cartoon", "cartoons", "anime"],
  Comedy: ["comedy", "comedies", "funny", "hilarious", "sitcom", "laugh"],
  Crime: ["crime", "gangster", "detective"],
  Documentary: ["documentary", "documentaries"],
  Drama: ["drama", "dramas", "moving", "emotional"],
  Family: ["family", "kids", "children"],
  Fantasy: ["fantasy", "magical"],
  Horror: ["horror", "scary", "creepy", "spooky"],
  Mystery: ["mystery", "mysteries", "whodunit"],
  Romance: ["romance", "romances", "romantic", "romcom"],
  "Sci-Fi": ["sci fi", "scifi", "science fiction", "futuristic"],
  Thriller: ["thriller", "thrillers", "tense", "suspense", "suspenseful"],
};

const FILLER = new Set(
  ("a an and any about are at be but by can for from has have i in into is it its me my not of on or really set so some something that the their them " +
    "there this to us very want we where which who with without you your like more less lots bit kind sort film films movie movies series show shows tv watch " +
    "good great best nice new old set story stories feel feels feeling mood vibe vibes style little big mind don t s").split(" "),
);

export interface Theme {
  /** In the viewer's own words. */
  name: string;
  /** TMDB's keywords for it. */
  ids: number[];
}

export interface Vibe {
  genres: Genre[];
  themes: Theme[];
}

export async function findTheme(name: string): Promise<Theme> {
  const ids = await findKeywords(name).catch((error: unknown) => {
    console.error("[vibe] TMDB keyword failed:", error instanceof Error ? error.message : error);
    return [];
  });
  return { name, ids };
}

/** Genres named in a piece of text. */
export function findGenres(text: string): Genre[] {
  const plain = ` ${normalizeTitle(text)} `;
  return (Object.entries(GENRE_WORDS) as [Genre, string[]][])
    .filter(([, names]) => names.some((name) => plain.includes(` ${name} `)))
    .map(([genre]) => genre);
}

/** Turns free text such as "heist films in Paris" into genres and themes TMDB can search by. */
export async function readVibe(text: string): Promise<Vibe> {
  const words = normalizeTitle(text).split(" ").filter(Boolean);

  // Longer phrases first, so "road trip" isn't read as "road" and "trip".
  const phrases: { name: string; start: number; end: number }[] = [];
  for (const size of [3, 2, 1]) {
    for (let start = 0; start + size <= words.length; start++) {
      const part = words.slice(start, start + size);
      if (FILLER.has(part[0] ?? "") || FILLER.has(part.at(-1) ?? "")) continue;
      const name = part.join(" ");
      if (name.length > 2 && !Object.values(GENRE_WORDS).some((names) => names.includes(name))) phrases.push({ name, start, end: start + size });
    }
  }
  const single = phrases.filter(({ start, end }) => end - start === 1);
  const tried = [...single.slice(0, MAX_LOOKUPS / 2), ...phrases.filter((phrase) => !single.includes(phrase))].slice(0, MAX_LOOKUPS);
  tried.sort((a, b) => b.end - b.start - (a.end - a.start));

  const found = await Promise.all(tried.map(({ name }) => findTheme(name)));
  const taken = new Set<number>();
  const themes: Theme[] = [];
  tried.forEach(({ start, end }, index) => {
    const theme = found[index];
    const positions = Array.from({ length: end - start }, (_, offset) => start + offset);
    if (!theme?.ids.length || themes.length >= MAX_THEMES || positions.some((position) => taken.has(position))) return;
    positions.forEach((position) => taken.add(position));
    themes.push(theme);
  });
  return { genres: findGenres(text), themes };
}
