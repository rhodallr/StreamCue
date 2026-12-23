"use client";

import { Check, LoaderCircle, Search } from "lucide-react";
import { useEffect, useId, useState, type KeyboardEvent } from "react";
import type { SearchResponse, TitleSummary } from "@/types";
import { Poster } from "@/components/Poster";
import { typeLabel } from "@/lib/titles";

interface TitleSearchProps {
  isSelected: (title: TitleSummary) => boolean;
  onToggle: (title: TitleSummary) => void;
}

interface Outcome {
  query: string;
  results: TitleSummary[];
  failed: boolean;
}

const DEBOUNCE_MS = 200;

export function TitleSearch({ isSelected, onToggle }: TitleSearchProps) {
  const listId = useId();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const query = text.trim();
  const searchable = query.length >= 2;

  useEffect(() => {
    if (!searchable) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal: controller.signal });
        if (!response.ok) throw new Error(`Search responded ${response.status}`);
        const { results } = (await response.json()) as SearchResponse;
        if (!controller.signal.aborted) setOutcome({ query, results, failed: false });
      } catch {
        if (!controller.signal.aborted) setOutcome({ query, results: [], failed: true });
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, searchable]);

  const pending = searchable && outcome?.query !== query;
  const results = searchable ? (outcome?.results ?? []) : [];
  const showPanel = open && searchable && (outcome !== null || pending);

  function choose(title: TitleSummary) {
    onToggle(title);
    setText("");
    setOpen(false);
    setActive(-1);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setOpen(false);
      return;
    }
    if (!showPanel || results.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => (current < 0 && step < 0 ? results.length - 1 : (current + step + results.length) % results.length));
    } else if (event.key === "Enter" && !pending) {
      event.preventDefault();
      const title = results[Math.max(active, 0)];
      if (title) choose(title);
    }
  }

  const Icon = pending ? LoaderCircle : Search;
  return (
    <div className="relative max-w-2xl">
      <Icon
        className={`pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted ${pending ? "animate-spin" : ""}`}
        aria-hidden="true"
      />
      <input
        type="text"
        role="combobox"
        aria-label="Search for a movie or TV series you liked"
        aria-expanded={showPanel}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showPanel && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        placeholder="Start typing a movie or series"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={handleKeyDown}
        className="h-14 w-full rounded-xl border border-line bg-surface pr-4 pl-12 text-lg transition-colors placeholder:text-muted hover:border-muted/60 focus:border-cue focus:outline-none"
      />
      <div
        // Keeps focus in the input so choosing with the mouse doesn't close the panel first.
        onMouseDown={(event) => event.preventDefault()}
        className={`absolute inset-x-0 top-full z-20 mt-2 max-h-96 overflow-y-auto rounded-xl border border-line bg-raised p-1.5 shadow-2xl shadow-black/50 ${showPanel ? "" : "hidden"}`}
      >
        <ul id={listId} role="listbox" aria-label="Search results">
          {results.map((title, index) => {
            const selected = isSelected(title);
            return (
              <li
                key={title.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={selected}
                onClick={() => choose(title)}
                onMouseEnter={() => setActive(index)}
                className={`flex cursor-pointer items-center gap-3 rounded-lg p-2 ${index === active ? "bg-line" : ""}`}
              >
                <span className="relative h-13 w-9 shrink-0 overflow-hidden rounded-md">
                  <Poster title={title.title} url={title.posterUrl} sizes="36px" variant="thumb" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 leading-tight font-semibold">{title.title}</span>
                  <span className="block text-sm text-muted">
                    {title.year && `${title.year}, `}
                    {typeLabel(title.type)}
                  </span>
                </span>
                {selected && <Check className="mr-2 size-5 text-cue" aria-hidden="true" />}
              </li>
            );
          })}
        </ul>
        {results.length === 0 && (
          <p role="status" className="px-3 py-4 text-muted">
            {pending
              ? "Searching…"
              : outcome?.failed
                ? "Search isn’t responding. Try again in a moment."
                : `Nothing found for “${query}”. Check the spelling or try another title.`}
          </p>
        )}
      </div>
    </div>
  );
}
