import { useEffect, useState } from "react";
import type { CriticRatings, Recommendation } from "@/types";

type RatedTitle = Pick<Recommendation, "imdbId" | "wikidataId" | "type">;

const requests = new Map<string, Promise<CriticRatings | null>>();

async function fetchRatings(url: string): Promise<CriticRatings | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Ratings responded ${response.status}`);
    return (await response.json()) as CriticRatings;
  } catch {
    // Forget the failure so the next card for this title can try again.
    requests.delete(url);
    return null;
  }
}

export function useCriticRatings({ imdbId, wikidataId, type }: RatedTitle): { ratings: CriticRatings | null; loading: boolean } {
  const url = imdbId
    ? `/api/ratings?${new URLSearchParams({ id: imdbId, type, ...(wikidataId && { wikidata: wikidataId }) })}`
    : null;
  const [loaded, setLoaded] = useState<{ url: string; ratings: CriticRatings | null } | null>(null);

  useEffect(() => {
    if (!url) return;
    let active = true;
    const request = requests.get(url) ?? fetchRatings(url);
    requests.set(url, request);
    void request.then((ratings) => {
      if (active) setLoaded({ url, ratings });
    });
    return () => {
      active = false;
    };
  }, [url]);

  const isCurrent = loaded?.url === url;
  return { ratings: isCurrent ? (loaded?.ratings ?? null) : null, loading: url !== null && !isCurrent };
}
