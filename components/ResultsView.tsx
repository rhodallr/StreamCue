"use client";

import { ArrowLeft, LayoutGrid, LoaderCircle, RefreshCw, SlidersHorizontal, SquareStack, Users } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Decision, Feedback, Filters, Recommendation, RecommendResponse, TasteSelection, TitleRef } from "@/types";
import { FinishCard } from "@/components/FinishCard";
import { FilterPanel } from "@/components/FilterPanel";
import { RecommendationCard } from "@/components/RecommendationCard";
import { SavedList } from "@/components/SavedList";
import { SwipeDeck } from "@/components/SwipeDeck";
import { getMood, MAX_EXCLUDED, MAX_FEEDBACK } from "@/lib/constants";
import { countActiveFilters, matchesFilters } from "@/lib/filters";
import { getLibrary, markMaybe, markPassed, markWatched, removeMaybe, removeSaved, saveTitle, unmarkPassed, unmarkWatched, useLibrary } from "@/lib/library";
import {
  DEFAULT_FILTERS,
  isEmptySelection,
  parseFilters,
  parseSelection,
  resultsQuery,
  serializeSelection,
} from "@/lib/query";
import { addRecent, readRecent, readSnapshot, writeSnapshot, type ResultsSnapshot } from "@/lib/results-cache";
import { includesTitle } from "@/lib/titles";

type View = "swipe" | "grid";

/** AI picks go behind this many cards, so nothing changes under someone's thumb. */
const CARDS_BEFORE_AI = 3;
/** Offer a place to stop each time the list grows by this many. */
const LIST_MILESTONE = 10;
const URL_SYNC_MS = 250;
/** Fetch the next batch while there are still a few cards to look at. */
const LOW_DECK = 5;
/** Stop asking on our own when this many batches in a row add nothing that fits the filters. */
const MAX_FRUITLESS_LOADS = 3;
const GRID = "grid gap-3 sm:grid-cols-2 sm:gap-5 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3";
const SECONDARY_BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 py-2.5 font-medium transition-colors hover:border-muted/60 hover:bg-raised disabled:opacity-60";
const PRIMARY_BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-cue px-5 py-3 font-semibold text-cue-ink transition-colors hover:bg-cue/85 disabled:opacity-60";

/** Titles already dealt with. The list is cut from the front, so "No"s are the first to come round again. */
function alreadyDecided(): TitleRef[] {
  const { saved, maybe, watched, passed } = getLibrary();
  return [...passed, ...watched, ...maybe, ...saved];
}

const toRef = ({ title, year, type }: TitleRef): TitleRef => ({ title, year, type });

async function requestBatch(
  selection: TasteSelection,
  filters: Filters,
  exclude: readonly TitleRef[],
  feedback: Feedback,
  { source = "quick", signal }: { source?: "quick" | "ai"; signal?: AbortSignal } = {},
): Promise<RecommendResponse> {
  const response = await fetch("/api/recommend", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...selection, ...feedback, filters, source, exclude: exclude.slice(-MAX_EXCLUDED).map(toRef) }),
    signal,
  });
  if (!response.ok) throw new Error(`Recommendations responded ${response.status}`);
  return (await response.json()) as RecommendResponse;
}

function addBatch(
  current: ResultsSnapshot | null,
  { recommendations, picks, metadata }: RecommendResponse,
  replace: boolean,
): ResultsSnapshot {
  const isFinished = recommendations.length === 0;
  // AI picks may have arrived since this batch was asked for.
  const fresh = recommendations.filter((item) => !includesTitle(current?.shown ?? [], item));
  return {
    // Decided cards stay, so they can still be undone.
    items: [
      ...(current?.items ?? []).filter((item) => !replace || isFinished || current?.decisions[item.id]),
      ...fresh,
    ],
    shown: [...(current?.shown ?? []), ...fresh.map(toRef)],
    decisions: current?.decisions ?? {},
    picks: isFinished && current ? current.picks : picks,
    metadata: isFinished && current ? current.metadata : metadata,
    exhausted: isFinished,
  };
}

/** Slips AI picks in near the front of the deck, or at the end of the grid, where cards must not jump. */
function addAiPicks(current: ResultsSnapshot, recommendations: readonly Recommendation[], view: View): ResultsSnapshot {
  const known = [...current.shown, ...alreadyDecided()];
  const fresh = recommendations.filter((item) => !includesTitle(known, item));
  const undecided = current.items.filter((item) => !current.decisions[item.id]);
  const next = view === "swipe" ? undecided[CARDS_BEFORE_AI] : undefined;
  const position = next ? current.items.indexOf(next) : current.items.length;
  return {
    ...current,
    items: [...current.items.slice(0, position), ...fresh, ...current.items.slice(position)],
    shown: [...current.shown, ...fresh.map(toRef)],
  };
}

function collectFeedback({ items, decisions }: ResultsSnapshot): Feedback {
  const decided = (decision: Decision) =>
    items.filter((item) => decisions[item.id] === decision).slice(-MAX_FEEDBACK).map(toRef);
  return { saved: decided("saved"), passed: decided("passed") };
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

function LoadingCard() {
  return (
    <div aria-hidden="true" className="mx-auto w-full max-w-sm animate-pulse overflow-hidden rounded-3xl border border-line bg-surface">
      <div className="h-[clamp(11rem,32dvh,24rem)] bg-raised" />
      <div className="space-y-3 p-4">
        <div className="h-5 w-2/3 rounded bg-raised" />
        <div className="h-3 w-1/2 rounded bg-raised" />
        <div className="h-12 w-3/4 rounded bg-raised" />
        <div className="h-3 rounded bg-raised" />
      </div>
    </div>
  );
}

function ViewSwitch({ view, onChange }: { view: View; onChange: (view: View) => void }) {
  const options = [
    { value: "swipe", label: "Swipe", Icon: SquareStack },
    { value: "grid", label: "Grid", Icon: LayoutGrid },
  ] as const;
  return (
    <div role="group" aria-label="View" className="flex rounded-lg border border-line bg-surface p-1">
      {options.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={view === value}
          onClick={() => onChange(value)}
          className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-muted transition-colors hover:text-ink aria-pressed:bg-line aria-pressed:text-ink"
        >
          <Icon className="size-4" aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}

export function ResultsView({ canSwipeTogether }: { canSwipeTogether: boolean }) {
  const searchParams = useSearchParams();
  const library = useLibrary();
  const [selection] = useState(() => parseSelection(searchParams));
  const [filters, setFilters] = useState(() => parseFilters(searchParams));
  const [view, setView] = useState<View>(() => (searchParams.get("view") === "grid" ? "grid" : "swipe"));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<ResultsSnapshot | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(true);
  const [isFinishing, setIsFinishing] = useState(false);
  const [fruitlessLoads, setFruitlessLoads] = useState(0);

  const empty = isEmptySelection(selection);
  const selectionKey = serializeSelection(selection).toString();

  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  /** Adds to what's already on screen. If the AI is busy or used up, nobody needs to know. */
  async function loadAiPicks(after: ResultsSnapshot, signal?: AbortSignal) {
    try {
      const { recommendations } = await requestBatch(
        selection,
        filters,
        [...readRecent(), ...alreadyDecided(), ...after.shown],
        collectFeedback(after),
        { source: "ai", signal },
      );
      if (signal?.aborted || recommendations.length === 0) return;
      addRecent(recommendations.map(toRef));
      setSnapshot((current) => current && addAiPicks(current, recommendations, viewRef.current));
    } catch {
      // The other picks are enough.
    }
  }

  useEffect(() => {
    if (empty) return;
    const controller = new AbortController();
    async function loadFirstBatch() {
      try {
        const stored = readSnapshot(selectionKey);
        const nothing: Feedback = { saved: [], passed: [] };
        const request = (exclude: TitleRef[]) => requestBatch(selection, filters, exclude, nothing, { signal: controller.signal });
        async function requestFirst() {
          const recent = readRecent();
          const batch = await request([...recent, ...alreadyDecided()]);
          // Strict filters can leave nothing but what was shown last time, which is better than an empty page.
          return batch.recommendations.length === 0 && recent.length > 0 ? request(alreadyDecided()) : batch;
        }
        const loaded = stored ?? addBatch(null, await requestFirst(), true);
        if (controller.signal.aborted) return;
        if (!stored) addRecent(loaded.shown);
        setSnapshot(loaded);
        if (!stored) void loadAiPicks(loaded, controller.signal);
      } catch {
        if (controller.signal.aborted) return;
        setFailed(true);
      }
      setBusy(false);
    }
    void loadFirstBatch();
    return () => controller.abort();
    // Filters and the saved list are applied in the browser, so changing them must not start over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empty, selection, selectionKey]);

  useEffect(() => {
    if (snapshot) writeSnapshot(selectionKey, snapshot);
  }, [selectionKey, snapshot]);

  useEffect(() => {
    if (empty) return;
    const timer = setTimeout(() => {
      const query = `${resultsQuery(selection, filters)}${view === "grid" ? "&view=grid" : ""}`;
      window.history.replaceState(null, "", `/results?${query}`);
    }, URL_SYNC_MS);
    return () => clearTimeout(timer);
  }, [empty, selection, filters, view]);

  const items = useMemo(() => snapshot?.items ?? [], [snapshot]);
  /** Still to be decided on, whatever the filters say. */
  const pending = useMemo(
    () =>
      items.filter(
        (item) =>
          !snapshot?.decisions[item.id] && ![library.watched, library.saved, library.maybe].some((list) => includesTitle(list, item)),
      ),
    [items, snapshot, library],
  );
  const visible = useMemo(() => pending.filter((item) => matchesFilters(item, filters)), [pending, filters]);
  const presentPlatforms = useMemo(
    () => new Set(pending.flatMap((item) => item.offers.flatMap((offer) => offer.platform ?? []))),
    [pending],
  );
  const presentGenres = useMemo(() => new Set(pending.flatMap((item) => item.genres)), [pending]);

  async function load({ replace = false } = {}) {
    setBusy(true);
    setFailed(false);
    try {
      const batch = await requestBatch(
        selection,
        filters,
        [...alreadyDecided(), ...(snapshot?.shown ?? [])],
        snapshot ? collectFeedback(snapshot) : { saved: [], passed: [] },
      );
      // Merged into the latest state, because swiping carries on while this loads.
      setSnapshot((current) => addBatch(current, batch, replace));
      if (batch.recommendations.length > 0) void loadAiPicks(addBatch(snapshot, batch, replace));
      const isFruitful = batch.recommendations.some((item) => matchesFilters(item, filters));
      setFruitlessLoads((count) => (isFruitful ? 0 : count + 1));
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  const canLoadMore = snapshot !== null && !snapshot.exhausted;
  const shouldLoadMore =
    canLoadMore && !busy && !failed && visible.length <= LOW_DECK && fruitlessLoads < MAX_FRUITLESS_LOADS;
  useEffect(() => {
    // Waiting a moment avoids a request for every step while filters are being changed.
    if (!shouldLoadMore) return;
    const timer = setTimeout(() => void load(), 400);
    return () => clearTimeout(timer);
    // `load` changes on every render; restarting the timer for that would never let it fire.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldLoadMore, filters]);

  function changeFilters(next: Filters) {
    setFilters(next);
    // Different filters can turn up titles the last ones couldn't.
    setFruitlessLoads(0);
    setFailed(false);
    setSnapshot((current) => current && { ...current, exhausted: false });
  }

  function decide(item: Recommendation, decision: Decision) {
    if (decision === "saved") {
      saveTitle(item);
      if (getLibrary().saved.length % LIST_MILESTONE === 0) setIsFinishing(true);
    }
    if (decision === "maybe") markMaybe(item);
    if (decision === "watched") markWatched(item);
    if (decision === "passed") markPassed(item);
    setSnapshot((current) => current && { ...current, decisions: { ...current.decisions, [item.id]: decision } });
    setHistory((current) => [...current, item.id]);
  }

  function undo() {
    const id = history.at(-1);
    const item = items.find((entry) => entry.id === id);
    if (!snapshot || !item) return;
    const { [item.id]: decision, ...decisions } = snapshot.decisions;
    if (decision === "saved") removeSaved(item);
    if (decision === "maybe") removeMaybe(item);
    if (decision === "watched") unmarkWatched(item);
    if (decision === "passed") unmarkPassed(item);
    setSnapshot({ ...snapshot, decisions });
    setHistory(history.slice(0, -1));
  }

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
  const isSearching = busy || shouldLoadMore;

  function renderResults() {
    if (isFinishing && library.saved.length > 0) return <FinishCard saved={library.saved} onContinue={() => setIsFinishing(false)} />;
    if (visible.length === 0) {
      if (isSearching) return <LoadingCard />;
      if (failed) {
        return (
          <Message title="We couldn’t load your recommendations" body="Check your connection and try again. Your picks are saved.">
            <button type="button" onClick={() => load()} className={PRIMARY_BUTTON}>
              Try again
            </button>
          </Message>
        );
      }
      return (
        <Message
          title={activeFilters > 0 ? "Nothing left with these filters" : "That’s everything for these picks"}
          body={
            activeFilters > 0
              ? "Loosen the filters to see more, or change what you picked."
              : "Change what you picked to get a fresh set."
          }
        >
          {activeFilters > 0 && (
            <button type="button" onClick={() => changeFilters(DEFAULT_FILTERS)} className={PRIMARY_BUTTON}>
              Reset filters
            </button>
          )}
          {canLoadMore && (
            <button type="button" onClick={() => load()} className={SECONDARY_BUTTON}>
              Look for more
            </button>
          )}
          {history.length > 0 && (
            <button type="button" onClick={undo} className={SECONDARY_BUTTON}>
              Undo last choice
            </button>
          )}
          <Link href={`/?${selectionKey}`} className={SECONDARY_BUTTON}>
            Edit picks
          </Link>
        </Message>
      );
    }
    if (view === "swipe") {
      return (
        <SwipeDeck
          items={visible}
          availability={filters.availability}
          onDecide={decide}
          onUndo={history.length > 0 ? undo : null}
        />
      );
    }
    return (
      <>
        <div className={GRID}>
          {visible.map((item) => (
            <RecommendationCard key={item.id} item={item} availability={filters.availability} onDecide={decide} />
          ))}
        </div>
        {canLoadMore && (
          <div className="mt-8 flex justify-center">
            <button type="button" onClick={() => load()} disabled={busy} className={PRIMARY_BUTTON}>
              {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
              {busy ? "Finding more…" : "More like these"}
            </button>
          </div>
        )}
      </>
    );
  }

  function renderNotice() {
    if (snapshot?.metadata !== "sample") return null;
    return (
      <p className="mt-4 rounded-lg border border-line bg-surface px-4 py-2.5 text-sm text-muted">
        {snapshot.picks === "sample"
          ? "These come from a small built-in list, so they may not reflect every pick. Add Groq and TMDB API keys for recommendations matched to your taste."
          : "Showing sample ratings, prices and availability. Add a TMDB API key for live details."}
      </p>
    );
  }

  return (
    <div className={view === "swipe" ? "pt-3 lg:pt-10" : "pt-5 sm:pt-10"}>
      <div className="flex items-center justify-between gap-4 text-sm">
        <Link href={`/?${selectionKey}`} className="inline-flex items-center gap-1.5 text-muted hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Edit picks
        </Link>
        {canSwipeTogether && (
          <Link
            href={`/together?${resultsQuery(selection, filters)}`}
            className="inline-flex items-center gap-1.5 font-medium text-cue hover:underline"
          >
            <Users className="size-4" aria-hidden="true" />
            Swipe with friends
          </Link>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 sm:mt-3">
        <div className={`min-w-0 ${view === "swipe" ? "max-lg:sr-only" : ""}`}>
          <h1 className="text-2xl font-bold tracking-tight sm:text-4xl">Watch next</h1>
          <p className="mt-1 line-clamp-1 max-w-2xl text-muted sm:mt-2 sm:line-clamp-2">
            Based on {describeSelection(selection)}
          </p>
        </div>
        <div className="flex items-center gap-2 max-lg:w-full">
          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="filters"
            onClick={() => setFiltersOpen(!filtersOpen)}
            className={`${SECONDARY_BUTTON} flex-1 max-sm:px-2 lg:hidden`}
          >
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            {activeFilters > 0 ? `Filters (${activeFilters})` : "Filters"}
          </button>
          <ViewSwitch view={view} onChange={setView} />
          <button
            type="button"
            onClick={() => load({ replace: true })}
            disabled={busy || !canLoadMore}
            aria-label="Refresh with a new set"
            title="Refresh with a new set"
            className={`${SECONDARY_BUTTON} px-3`}
          >
            <RefreshCw className={`size-5 ${busy ? "animate-spin" : ""}`} aria-hidden="true" />
          </button>
        </div>
      </div>
      {renderNotice()}

      <div
        className={`mt-4 gap-8 lg:mt-6 lg:grid ${
          view === "swipe" ? "lg:grid-cols-[16rem_minmax(0,1fr)] xl:grid-cols-[16rem_minmax(0,1fr)_19rem]" : "lg:grid-cols-[16rem_minmax(0,1fr)]"
        }`}
      >
        <aside id="filters" aria-label="Filters" className={`mb-8 lg:mb-0 lg:block ${filtersOpen ? "" : "hidden"}`}>
          <FilterPanel
            filters={filters}
            onChange={changeFilters}
            presentPlatforms={presentPlatforms}
            presentGenres={presentGenres}
          />
          {activeFilters > 0 && (
            <button
              type="button"
              onClick={() => changeFilters(DEFAULT_FILTERS)}
              className="mt-6 text-sm text-muted underline underline-offset-4 hover:text-ink"
            >
              Reset filters
            </button>
          )}
        </aside>

        <section aria-label="Recommendations" aria-busy={busy} className="min-w-0 overflow-x-clip pb-2">
          {failed && visible.length > 0 && (
            <p role="alert" className="mb-4 rounded-lg border border-cue/50 bg-cue/10 px-4 py-2.5 text-sm">
              We couldn’t load another batch.{" "}
              <button type="button" onClick={() => load()} className="font-medium underline underline-offset-2">
                Try again
              </button>
            </p>
          )}
          {renderResults()}
        </section>

        {view === "swipe" && (
          <aside aria-labelledby="list-heading" className="hidden xl:block">
            <h2 id="list-heading" className="mb-3 text-lg font-semibold tracking-tight">
              My list
            </h2>
            <SavedList />
          </aside>
        )}
      </div>
    </div>
  );
}
