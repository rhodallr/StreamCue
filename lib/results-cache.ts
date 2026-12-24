import type { Decision, Recommendation, RecommendResponse, TitleRef } from "@/types";

/** What a results page has loaded so far, and what's been done with it. */
export interface ResultsSnapshot {
  items: Recommendation[];
  /** Everything shown for this selection, including batches since replaced. */
  shown: TitleRef[];
  /** By recommendation id. */
  decisions: Record<string, Decision>;
  picks: RecommendResponse["picks"];
  metadata: RecommendResponse["metadata"];
  exhausted: boolean;
}

const PREFIX = "streamcue:v3:";
const RECENT_KEY = "streamcue:recent";
/** About three visits, so starting again brings something new without running out. */
const MAX_RECENT = 100;

/** Reloading or returning to a results page shouldn't pay for a new set of recommendations. */
export function readSnapshot(key: string): ResultsSnapshot | null {
  try {
    const stored = sessionStorage.getItem(PREFIX + key);
    return stored ? (JSON.parse(stored) as ResultsSnapshot) : null;
  } catch {
    return null;
  }
}

export function writeSnapshot(key: string, snapshot: ResultsSnapshot): void {
  try {
    sessionStorage.setItem(PREFIX + key, JSON.stringify(snapshot));
  } catch {
    // Storage can be full or blocked; the page works without it.
  }
}

/** Asking for recommendations again should bring new ones, unlike reloading the page. */
export function clearSnapshots(): void {
  try {
    for (const key of Object.keys(sessionStorage)) if (key.startsWith(PREFIX)) sessionStorage.removeItem(key);
  } catch {
    // Nothing stored, so nothing to clear.
  }
}

/** Titles that recent visits opened with, oldest first. */
export function readRecent(): TitleRef[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as TitleRef[];
  } catch {
    return [];
  }
}

export function addRecent(titles: readonly TitleRef[]): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([...readRecent(), ...titles].slice(-MAX_RECENT)));
  } catch {
    // The next visit may then repeat a few titles.
  }
}
