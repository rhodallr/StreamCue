import { useEffect, useState } from "react";
import type { CriticRatings } from "@/types";

const requests = new Map<string, Promise<CriticRatings | null>>();

async function fetchRatings(imdbId: string): Promise<CriticRatings | null> {
  try {
    const response = await fetch(`/api/ratings?id=${imdbId}`);
    return response.ok ? ((await response.json()) as CriticRatings) : null;
  } catch {
    // Forget the failure so the next card for this title can try again.
    requests.delete(imdbId);
    return null;
  }
}

export function useCriticRatings(imdbId: string | null): CriticRatings | null {
  const [loaded, setLoaded] = useState<{ imdbId: string; ratings: CriticRatings | null } | null>(null);

  useEffect(() => {
    if (!imdbId) return;
    let active = true;
    const request = requests.get(imdbId) ?? fetchRatings(imdbId);
    requests.set(imdbId, request);
    void request.then((ratings) => {
      if (active) setLoaded({ imdbId, ratings });
    });
    return () => {
      active = false;
    };
  }, [imdbId]);

  return loaded?.imdbId === imdbId ? loaded.ratings : null;
}
