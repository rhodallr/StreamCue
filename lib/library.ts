import { useSyncExternalStore } from "react";
import type { Recommendation, TitleRef } from "@/types";
import { includesTitle, isSameTitle } from "@/lib/titles";

/** Kept in this browser, because there are no accounts. */
interface Library {
  /** Newest first. */
  saved: Recommendation[];
  /** Not a yes yet. Also newest first. */
  maybe: Recommendation[];
  /** Titles marked "I've seen this", which are never recommended again. */
  watched: TitleRef[];
  /** Recent "No"s, so the next visit brings something new. */
  passed: TitleRef[];
}

const KEY = "streamcue:library";
const EMPTY: Library = { saved: [], maybe: [], watched: [], passed: [] };
const MAX_PASSED = 500;
const listeners = new Set<() => void>();
let current: Library | null = null;

function load(): Library {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Library> | null;
    return { saved: stored?.saved ?? [], maybe: stored?.maybe ?? [], watched: stored?.watched ?? [], passed: stored?.passed ?? [] };
  } catch {
    return EMPTY;
  }
}

/** The current library, for use outside rendering. */
export function getLibrary(): Library {
  current ??= load();
  return current;
}

function update(change: (library: Library) => Library): void {
  current = change(getLibrary());
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Storage can be full or blocked; the list then lasts until the page closes.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  // Keeps other open tabs in step.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== KEY && event.key !== null) return;
    current = null;
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useLibrary(): Library {
  return useSyncExternalStore(subscribe, getLibrary, () => EMPTY);
}

const without = <T extends TitleRef>(list: readonly T[], title: TitleRef) => list.filter((entry) => !isSameTitle(entry, title));

export function saveTitle(item: Recommendation): void {
  update((library) => ({
    ...library,
    saved: includesTitle(library.saved, item) ? library.saved : [item, ...library.saved],
    maybe: without(library.maybe, item),
  }));
}

export function markMaybe(item: Recommendation): void {
  update((library) => ({ ...library, maybe: [item, ...without(library.maybe, item)] }));
}

export function removeMaybe(title: TitleRef): void {
  update((library) => ({ ...library, maybe: without(library.maybe, title) }));
}

export function removeSaved(title: TitleRef): void {
  update((library) => ({ ...library, saved: without(library.saved, title) }));
}

export function markWatched({ title, year, type }: TitleRef): void {
  update((library) => ({
    ...library,
    saved: without(library.saved, { title, year, type }),
    maybe: without(library.maybe, { title, year, type }),
    watched: [...without(library.watched, { title, year, type }), { title, year, type }],
  }));
}

export function unmarkWatched(title: TitleRef): void {
  update((library) => ({ ...library, watched: without(library.watched, title) }));
}

export function markPassed({ title, year, type }: TitleRef): void {
  update((library) => ({ ...library, passed: [...library.passed, { title, year, type }].slice(-MAX_PASSED) }));
}

export function unmarkPassed(title: TitleRef): void {
  update((library) => ({ ...library, passed: without(library.passed, title) }));
}

export function clearHidden(): void {
  update((library) => ({ ...library, watched: [], passed: [] }));
}
