import type { MediaType, TitleDetails, TitleRef } from "@/types";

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

/** Whether every word typed so far begins a word in the title, so "game of thr" matches Game of Thrones. */
export function matchesTyping(title: string, query: string): boolean {
  const titleWords = normalizeTitle(title).split(" ");
  return normalizeTitle(query)
    .split(" ")
    .every((word) => titleWords.some((titleWord) => titleWord.startsWith(word)));
}

export function includesTitle(list: readonly TitleRef[], title: TitleRef): boolean {
  return list.some((entry) => isSameTitle(entry, title));
}

function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  return [hours > 0 && `${hours}h`, minutes % 60 > 0 && `${minutes % 60}m`].filter(Boolean).join(" ");
}

const count = (number: number, noun: string) => `${number} ${noun}${number === 1 ? "" : "s"}`;

/** "2h 28m" for a film, or "5 seasons · 62 episodes · about 48h in total" for a series. */
export function describeLength({ type, runtime, seasons, episodes }: Pick<TitleDetails, "type" | "runtime" | "seasons" | "episodes">): string {
  if (type === "movie") return runtime ? formatMinutes(runtime) : "";
  const total = runtime && (runtime < 600 ? formatMinutes(Math.round(runtime / 5) * 5) : `${Math.round(runtime / 60)}h`);
  return [seasons && count(seasons, "season"), episodes && count(episodes, "episode"), total && `about ${total} in total`]
    .filter(Boolean)
    .join(" · ");
}

/** Fast lookups against a long list, with the same rules as `isSameTitle`. */
export function indexTitles(list: readonly TitleRef[]): (title: TitleRef) => boolean {
  const byName = new Map<string, TitleRef[]>();
  for (const entry of list) {
    const name = normalizeTitle(entry.title);
    byName.set(name, [...(byName.get(name) ?? []), entry]);
  }
  return (title) => includesTitle(byName.get(normalizeTitle(title.title)) ?? [], title);
}

export function typeLabel(type: MediaType): string {
  return type === "movie" ? "Movie" : "TV Series";
}

const nameList = new Intl.ListFormat("en-GB", { type: "conjunction" });

/** "Rhoda, Sam and Jo" */
export function listNames(names: readonly string[]): string {
  return nameList.format(names);
}
