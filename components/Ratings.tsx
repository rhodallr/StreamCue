"use client";

import type { Recommendation } from "@/types";
import { useCriticRatings } from "@/lib/use-critic-ratings";

interface ScoreProps {
  source: string;
  score: string | null;
  /** What the score covers, when it isn't the whole title. */
  scope?: string | null;
  loading: boolean;
  href: string;
  title: string;
}

function Score({ source, score, scope, loading, href, title }: ScoreProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      draggable={false}
      className="flex flex-col rounded-lg border border-line bg-raised px-3 py-1.5 transition-colors hover:border-muted/60"
    >
      <span className="text-xs text-muted">{source}</span>
      {score ? (
        <span className="text-lg leading-tight font-bold tabular-nums">
          {score}
          {scope && <span className="ml-1.5 text-xs font-normal text-muted">{scope}</span>}
        </span>
      ) : (
        <span className="text-sm leading-6 text-muted">{loading ? "…" : "None found"}</span>
      )}
      <span className="sr-only">for {title} (opens in a new tab)</span>
    </a>
  );
}

export function Ratings({ item }: { item: Recommendation }) {
  const { ratings, loading } = useCriticRatings(item);
  const search = encodeURIComponent(item.title);

  return (
    <div className="flex flex-wrap gap-2">
      <Score
        source="IMDb"
        score={ratings?.imdb != null ? ratings.imdb.toFixed(1) : null}
        loading={loading}
        href={item.imdbId ? `https://www.imdb.com/title/${item.imdbId}/` : `https://www.imdb.com/find/?q=${search}`}
        title={item.title}
      />
      <Score
        source="Rotten Tomatoes"
        score={ratings?.rottenTomatoes != null ? `${ratings.rottenTomatoes}%` : null}
        // With only one season there is nothing to tell apart.
        scope={item.seasons === 1 ? null : ratings?.rottenTomatoesScope}
        loading={loading}
        href={ratings?.rottenTomatoesUrl ?? `https://www.rottentomatoes.com/search?search=${search}`}
        title={item.title}
      />
      {/* TMDB's score stands in when there's no IMDb one, so there is always something to go on. */}
      {!loading && ratings?.imdb == null && item.rating !== null && (
        <div className="flex flex-col rounded-lg border border-line px-3 py-1.5">
          <span className="text-xs text-muted">TMDB</span>
          <span className="text-lg leading-tight font-bold tabular-nums">{item.rating.toFixed(1)}</span>
        </div>
      )}
    </div>
  );
}
