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

const PREFIX = "streamcue:v2:";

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
