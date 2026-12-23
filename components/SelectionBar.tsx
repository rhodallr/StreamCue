import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { TasteSelection } from "@/types";
import { isEmptySelection, resultsQuery } from "@/lib/query";

interface SelectionBarProps {
  selection: TasteSelection;
  onClear: () => void;
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

export function SelectionBar({ selection, onClear }: SelectionBarProps) {
  const empty = isEmptySelection(selection);
  const vibes = selection.moods.length + (selection.vibe.trim() ? 1 : 0);
  const summary = [
    selection.titles.length > 0 && plural(selection.titles.length, "title"),
    vibes > 0 && plural(vibes, "vibe"),
  ].filter(Boolean);
  const buttonClass =
    "inline-flex shrink-0 items-center gap-2 rounded-lg px-4 py-3 font-semibold whitespace-nowrap transition-colors sm:px-5";

  return (
    <section
      aria-label="Your selection"
      className="sticky bottom-3 z-10 mt-12 flex items-center justify-between gap-3 rounded-2xl border border-line bg-raised/95 p-2.5 pl-4 shadow-2xl shadow-black/60 backdrop-blur sm:bottom-5 sm:pl-5"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-4">
        <p role="status" className="text-sm font-medium sm:text-base">
          {empty ? "Pick a title or a vibe to start" : `${summary.join(", ")} selected`}
        </p>
        {!empty && (
          <button type="button" onClick={onClear} className="text-sm text-muted underline underline-offset-4 hover:text-ink">
            Clear
          </button>
        )}
      </div>
      {empty ? (
        <button type="button" disabled className={`${buttonClass} bg-line text-muted`}>
          Get Recommendations
        </button>
      ) : (
        <Link href={`/results?${resultsQuery(selection)}`} className={`${buttonClass} bg-cue text-cue-ink hover:bg-cue/85`}>
          Get Recommendations
          <ArrowRight className="size-4 max-sm:hidden" aria-hidden="true" />
        </Link>
      )}
    </section>
  );
}
