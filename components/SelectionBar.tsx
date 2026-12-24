import { ArrowRight, Users } from "lucide-react";
import Link from "next/link";
import type { TasteSelection } from "@/types";
import { clearSnapshots } from "@/lib/results-cache";
import { isEmptySelection, resultsQuery, serializeSelection } from "@/lib/query";

interface SelectionBarProps {
  selection: TasteSelection;
  onClear: () => void;
  canSwipeTogether: boolean;
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

export function SelectionBar({ selection, onClear, canSwipeTogether }: SelectionBarProps) {
  const empty = isEmptySelection(selection);
  const vibes = selection.moods.length + (selection.vibe.trim() ? 1 : 0);
  const summary = [
    selection.titles.length > 0 && plural(selection.titles.length, "title"),
    vibes > 0 && plural(vibes, "vibe"),
  ].filter(Boolean);
  const buttonClass =
    "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg px-4 py-3 max-sm:grow max-sm:px-2.5 max-sm:text-sm font-semibold whitespace-nowrap transition-colors sm:px-5";

  return (
    <section
      aria-label="Your selection"
      className="sticky bottom-3 z-10 mt-12 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-2xl border border-line bg-raised/95 p-2.5 shadow-2xl shadow-black/60 backdrop-blur sm:bottom-5"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 px-1.5 sm:pl-2.5">
        <p role="status" className="text-sm font-medium sm:text-base">
          {empty ? "Pick a title or a vibe to start" : `${summary.join(", ")} selected`}
        </p>
        {!empty && (
          <button type="button" onClick={onClear} className="text-sm text-muted underline underline-offset-4 hover:text-ink">
            Clear
          </button>
        )}
      </div>
      <div className="flex gap-2 max-sm:w-full max-sm:flex-wrap">
        {canSwipeTogether && (
          <Link
            href={`/together?${serializeSelection(selection)}`}
            className={`${buttonClass} border border-line bg-surface hover:border-muted/60 hover:bg-line`}
          >
            <Users className="size-4" aria-hidden="true" />
            <span className="sm:hidden">With friends</span>
            <span className="max-sm:hidden">Swipe with friends</span>
          </Link>
        )}
        {empty ? (
          <button type="button" disabled className={`${buttonClass} bg-line text-muted max-sm:hidden`}>
            Get Recommendations
          </button>
        ) : (
          <Link href={`/results?${resultsQuery(selection)}`} onClick={clearSnapshots} className={`${buttonClass} bg-cue text-cue-ink hover:bg-cue/85`}>
            Get Recommendations
            <ArrowRight className="size-4 max-sm:hidden" aria-hidden="true" />
          </Link>
        )}
      </div>
    </section>
  );
}
