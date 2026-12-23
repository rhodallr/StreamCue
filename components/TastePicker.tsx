"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { MoodId, TasteSelection, TitleSummary } from "@/types";
import { Chip } from "@/components/Chip";
import { SelectionBar } from "@/components/SelectionBar";
import { TitlePill } from "@/components/TitlePill";
import { TitleSearch } from "@/components/TitleSearch";
import { MAX_TITLES, MAX_VIBE_LENGTH, MOODS } from "@/lib/constants";
import { parseSelection, serializeSelection } from "@/lib/query";
import { includesTitle, isSameTitle } from "@/lib/titles";

const URL_SYNC_MS = 250;

export function TastePicker({ starters }: { starters: TitleSummary[] }) {
  const searchParams = useSearchParams();
  const [selection, setSelection] = useState<TasteSelection>(() => parseSelection(searchParams));
  // Titles added through search (or a shared link) join the pills, ahead of the starters.
  const [added, setAdded] = useState<TitleSummary[]>(() =>
    selection.titles
      .filter((title) => !includesTitle(starters, title))
      .map((title) => ({ ...title, id: `picked-${title.type}-${title.year}-${title.title}`, posterUrl: null })),
  );

  // Keeping the picks in the URL means Back from the results restores them.
  useEffect(() => {
    const timer = setTimeout(() => {
      const query = serializeSelection(selection).toString();
      window.history.replaceState(null, "", query ? `/?${query}` : "/");
    }, URL_SYNC_MS);
    return () => clearTimeout(timer);
  }, [selection]);

  const isSelected = (title: TitleSummary) => includesTitle(selection.titles, title);
  const atLimit = selection.titles.length >= MAX_TITLES;

  function toggleTitle(title: TitleSummary) {
    if (!isSelected(title)) {
      if (atLimit) return;
      if (!includesTitle([...added, ...starters], title)) setAdded([title, ...added]);
    }
    setSelection((current) => ({
      ...current,
      titles: includesTitle(current.titles, title)
        ? current.titles.filter((entry) => !isSameTitle(entry, title))
        : [...current.titles, { title: title.title, year: title.year, type: title.type }],
    }));
  }

  function toggleMood(id: MoodId) {
    setSelection((current) => ({
      ...current,
      moods: current.moods.includes(id) ? current.moods.filter((mood) => mood !== id) : [...current.moods, id],
    }));
  }

  return (
    <>
      <section aria-labelledby="titles-heading">
        <h2 id="titles-heading" className="text-xl font-semibold tracking-tight">
          What have you loved?
        </h2>
        <p className="mt-1 mb-4 text-muted">Search for anything you’ve seen, or pick from these.</p>
        <TitleSearch isSelected={isSelected} onToggle={toggleTitle} />
        {atLimit && (
          <p role="status" className="mt-3 text-sm text-muted">
            That’s the limit of {MAX_TITLES} titles. Remove one to add another.
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2.5">
          {[...added, ...starters].map((title) => (
            <TitlePill key={title.id} title={title} selected={isSelected(title)} onToggle={() => toggleTitle(title)} />
          ))}
        </div>
      </section>

      <section aria-labelledby="moods-heading" className="mt-12">
        <h2 id="moods-heading" className="text-xl font-semibold tracking-tight">
          What are you in the mood for?
        </h2>
        <div className="mt-4 flex flex-wrap gap-2.5">
          {MOODS.map((mood) => (
            <Chip key={mood.id} selected={selection.moods.includes(mood.id)} onToggle={() => toggleMood(mood.id)}>
              {mood.label}
            </Chip>
          ))}
        </div>
        <label htmlFor="vibe" className="mt-6 block text-sm font-medium text-muted">
          Something more specific? (optional)
        </label>
        <input
          id="vibe"
          type="text"
          maxLength={MAX_VIBE_LENGTH}
          value={selection.vibe}
          onChange={(event) => setSelection((current) => ({ ...current, vibe: event.target.value }))}
          placeholder="Rainy Sunday, small town, nobody dies"
          className="mt-2 h-12 w-full max-w-2xl rounded-xl border border-line bg-surface px-4 transition-colors placeholder:text-muted/80 hover:border-muted/60 focus:border-cue focus:outline-none"
        />
      </section>

      <SelectionBar selection={selection} onClear={() => setSelection({ titles: [], moods: [], vibe: "" })} />
    </>
  );
}
