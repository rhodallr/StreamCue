"use client";

import { ArrowLeft, LoaderCircle, Plus, RefreshCw, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Filters, RecommendResponse, TasteSelection } from "@/types";
import { FilterPanel } from "@/components/FilterPanel";
import { RecommendationCard } from "@/components/RecommendationCard";
import { getMood, MAX_EXCLUDED } from "@/lib/constants";
import { countActiveFilters, matchesFilters } from "@/lib/filters";
import {
  DEFAULT_FILTERS,
  isEmptySelection,
  parseFilters,
  parseSelection,
  resultsQuery,
  serializeSelection,
} from "@/lib/query";
import { readSnapshot, writeSnapshot, type ResultsSnapshot } from "@/lib/results-cache";

type Request = "initial" | "more" | "refresh";

const URL_SYNC_MS = 250;
const GRID = "grid gap-3 sm:grid-cols-2 sm:gap-5 md:grid-cols-3 xl:grid-cols-4";
const SECONDARY_BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 py-2.5 font-medium transition-colors hover:border-muted/60 hover:bg-raised disabled:opacity-60";
const PRIMARY_BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-cue px-5 py-3 font-semibold text-cue-ink transition-colors hover:bg-cue/85 disabled:opacity-60";

async function requestBatch(
  selection: TasteSelection,
  filters: Filters,
  previous: ResultsSnapshot | null,
  replace: boolean,
  signal?: AbortSignal,
): Promise<ResultsSnapshot> {
  const response = await fetch("/api/recommend", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...selection, filters, exclude: previous?.seen.slice(-MAX_EXCLUDED) ?? [] }),
    signal,
  });
  if (!response.ok) throw new Error(`Recommendations responded ${response.status}`);
  const { recommendations, picks, metadata } = (await response.json()) as RecommendResponse;

  if (recommendations.length === 0 && previous) return { ...previous, exhausted: true };
  return {
    items: replace || !previous ? recommendations : [...previous.items, ...recommendations],
    seen: [
      ...(previous?.seen ?? []),
      ...recommendations.map(({ title, year, type }) => ({ title, year, type })),
    ],
    picks,
    metadata,
    exhausted: recommendations.length === 0,
  };
}

function describeSelection({ titles, moods, vibe }: TasteSelection): string {
  return [...titles.map(({ title }) => title), ...moods.map((id) => getMood(id).label), ...(vibe ? [`“${vibe}”`] : [])].join(", ");
}

function Message({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line px-6 py-16 text-center">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <p className="mt-2 max-w-md text-pretty text-muted">{body}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">{children}</div>
    </div>
  );
}

function LoadingGrid() {
  return (
    <div className={GRID} aria-hidden="true">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="flex animate-pulse gap-4 rounded-2xl border border-line bg-surface p-3 sm:flex-col">
          <div className="aspect-2/3 w-24 shrink-0 rounded-lg bg-raised sm:w-full" />
          <div className="flex-1 space-y-3 py-1">
            <div className="h-4 w-3/4 rounded bg-raised" />
            <div className="h-3 w-1/2 rounded bg-raised" />
            <div className="h-3 rounded bg-raised" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ResultsView() {
  const searchParams = useSearchParams();
  const [selection] = useState(() => parseSelection(searchParams));
  const [filters, setFilters] = useState(() => parseFilters(searchParams));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<ResultsSnapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<Request | null>("initial");

  const empty = isEmptySelection(selection);
  const selectionKey = serializeSelection(selection).toString();

  useEffect(() => {
    if (empty) return;
    const controller = new AbortController();
    async function loadFirstBatch() {
      try {
        const loaded =
          readSnapshot(selectionKey) ?? (await requestBatch(selection, filters, null, true, controller.signal));
        if (controller.signal.aborted) return;
        writeSnapshot(selectionKey, loaded);
        setSnapshot(loaded);
      } catch {
        if (controller.signal.aborted) return;
        setFailed(true);
      }
      setBusy(null);
    }
    void loadFirstBatch();
    return () => controller.abort();
    // Filters are applied in the browser, so changing them must not refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empty, selection, selectionKey]);

  useEffect(() => {
    if (empty) return;
    const timer = setTimeout(() => {
      window.history.replaceState(null, "", `/results?${resultsQuery(selection, filters)}`);
    }, URL_SYNC_MS);
    return () => clearTimeout(timer);
  }, [empty, selection, filters]);

  async function load(request: Request) {
    setBusy(request);
    setFailed(false);
    try {
      const loaded = await requestBatch(selection, filters, snapshot, request !== "more");
      writeSnapshot(selectionKey, loaded);
      setSnapshot(loaded);
    } catch {
      setFailed(true);
    }
    setBusy(null);
  }

  const items = useMemo(() => snapshot?.items ?? [], [snapshot]);
  const visible = useMemo(() => items.filter((item) => matchesFilters(item, filters)), [items, filters]);
  const presentPlatforms = useMemo(
    () => new Set(items.flatMap((item) => item.offers.flatMap((offer) => offer.platform ?? []))),
    [items],
  );
  const presentGenres = useMemo(() => new Set(items.flatMap((item) => item.genres)), [items]);

  if (empty) {
    return (
      <div className="pt-16">
        <Message title="Nothing picked yet" body="Choose a few titles you’ve loved, or just a mood, and we’ll take it from there.">
          <Link href="/" className={PRIMARY_BUTTON}>
            Pick some titles
          </Link>
        </Message>
      </div>
    );
  }

  const activeFilters = countActiveFilters(filters);
  const moreButton = (className: string) => (
    <button type="button" onClick={() => load("more")} disabled={busy !== null} className={className}>
      {busy === "more" ? (
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
      ) : (
        <Plus className="size-4" aria-hidden="true" />
      )}
      {busy === "more" ? "Finding more…" : "More like these"}
    </button>
  );

  function renderResults() {
    if (!snapshot) {
      if (busy) return <LoadingGrid />;
      return (
        <Message title="We couldn’t load your recommendations" body="Check your connection and try again. Your picks are saved.">
          <button type="button" onClick={() => load("initial")} className={PRIMARY_BUTTON}>
            Try again
          </button>
        </Message>
      );
    }
    if (visible.length === 0) {
      return (
        <Message
          title="No matches with these filters"
          body={
            snapshot.exhausted
              ? "There’s nothing new left for these picks. Loosen the filters or change your picks."
              : "Loosen the filters, or ask for another batch that fits them."
          }
        >
          {activeFilters > 0 && (
            <button type="button" onClick={() => setFilters(DEFAULT_FILTERS)} className={SECONDARY_BUTTON}>
              Reset filters
            </button>
          )}
          {!snapshot.exhausted && moreButton(PRIMARY_BUTTON)}
        </Message>
      );
    }
    return (
      <>
        <div className={`${GRID} ${busy === "refresh" ? "opacity-50" : ""} transition-opacity`}>
          {visible.map((item) => (
            <RecommendationCard key={item.id} item={item} />
          ))}
        </div>
        <div className="mt-8 flex justify-center">
          {snapshot.exhausted ? (
            <p className="text-muted">That’s everything we have for these picks. Change them to see more.</p>
          ) : (
            moreButton(PRIMARY_BUTTON)
          )}
        </div>
      </>
    );
  }

  return (
    <div className="pt-8 sm:pt-10">
      <Link href={`/?${selectionKey}`} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Edit picks
      </Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Watch next</h1>
          <p className="mt-2 line-clamp-2 max-w-2xl text-muted">Based on {describeSelection(selection)}</p>
        </div>
        <button
          type="button"
          onClick={() => load("refresh")}
          disabled={busy !== null || !snapshot || snapshot.exhausted}
          className={SECONDARY_BUTTON}
        >
          <RefreshCw className={`size-4 ${busy === "refresh" ? "animate-spin" : ""}`} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {snapshot?.metadata === "sample" && (
        <p className="mt-5 rounded-lg border border-line bg-surface px-4 py-2.5 text-sm text-muted">
          {snapshot.picks === "sample"
            ? "These come from a small built-in list, so they may not reflect every pick. Add OpenAI and TMDB API keys for recommendations matched to your taste."
            : "Showing sample ratings, prices and availability. Add a TMDB API key for live details."}
        </p>
      )}

      <div className="mt-6 gap-8 lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
        <aside aria-label="Filters" className="mb-5 lg:mb-0">
          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="filters"
            onClick={() => setFiltersOpen(!filtersOpen)}
            className={`${SECONDARY_BUTTON} w-full lg:hidden`}
          >
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            {activeFilters > 0 ? `Filters (${activeFilters})` : "Filters"}
          </button>
          <div id="filters" className={`${filtersOpen ? "mt-5" : "hidden"} lg:mt-0 lg:block`}>
            <FilterPanel
              filters={filters}
              onChange={setFilters}
              presentPlatforms={presentPlatforms}
              presentGenres={presentGenres}
            />
          </div>
        </aside>

        <section aria-label="Recommendations" aria-busy={busy !== null}>
          <div className="mb-4 flex min-h-6 items-center justify-between gap-4 text-sm text-muted">
            <p role="status">
              {snapshot
                ? `Showing ${visible.length} of ${items.length}`
                : busy
                  ? "Finding things you’ll like…"
                  : ""}
            </p>
            {activeFilters > 0 && (
              <button type="button" onClick={() => setFilters(DEFAULT_FILTERS)} className="underline underline-offset-4 hover:text-ink">
                Reset filters
              </button>
            )}
          </div>
          {failed && snapshot && (
            <p role="alert" className="mb-4 rounded-lg border border-cue/50 bg-cue/10 px-4 py-2.5 text-sm">
              We couldn’t load another batch. Try again in a moment.
            </p>
          )}
          {renderResults()}
        </section>
      </div>
    </div>
  );
}
