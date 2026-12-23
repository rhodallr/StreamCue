"use client";

import type { Recommendation } from "@/types";
import { useCriticRatings } from "@/lib/use-critic-ratings";

interface ScoreProps {
  source: string;
  score: string | null;
  href: string;
  title: string;
}

function Score({ source, score, href, title }: ScoreProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      draggable={false}
      className="flex flex-col rounded-lg border border-line bg-raised px-3 py-1.5 transition-colors hover:border-muted/60"
    >
      <span className="text-xs text-muted">{source}</span>
      <span className={score ? "text-lg leading-tight font-bold tabular-nums" : "text-sm leading-6 font-medium text-cue"}>
        {score ?? "Look up"}
      </span>
      <span className="sr-only">for {title} (opens in a new tab)</span>
    </a>
  );
}

/** Scores where we have them, and a link to look them up where we don't. */
export function Ratings({ item }: { item: Recommendation }) {
  const ratings = useCriticRatings(item.imdbId);
  const search = encodeURIComponent(item.title);

  return (
    <div className="flex flex-wrap gap-2">
      <Score
        source="IMDb"
        score={ratings?.imdb != null ? ratings.imdb.toFixed(1) : null}
        href={item.imdbId ? `https://www.imdb.com/title/${item.imdbId}/` : `https://www.imdb.com/find/?q=${search}`}
        title={item.title}
      />
      <Score
        source="Rotten Tomatoes"
        score={ratings?.rottenTomatoes != null ? `${ratings.rottenTomatoes}%` : null}
        href={`https://www.rottentomatoes.com/search?search=${search}`}
        title={item.title}
      />
      {/* TMDB's score stands in until there's an IMDb one, so there is always something to go on. */}
      {ratings?.imdb == null && item.rating !== null && (
        <div className="flex flex-col rounded-lg border border-line px-3 py-1.5">
          <span className="text-xs text-muted">TMDB</span>
          <span className="text-lg leading-tight font-bold tabular-nums">{item.rating.toFixed(1)}</span>
        </div>
      )}
    </div>
  );
}
