import { Check } from "lucide-react";
import type { TitleSummary } from "@/types";
import { Poster } from "@/components/Poster";
import { typeLabel } from "@/lib/titles";

interface TitlePillProps {
  title: TitleSummary;
  selected: boolean;
  onToggle: () => void;
}

export function TitlePill({ title, selected, onToggle }: TitlePillProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onToggle}
      className={`flex max-w-full items-center gap-3 rounded-xl border p-1.5 pr-4 text-left transition-colors ${
        selected ? "border-cue bg-cue/15" : "border-line bg-surface hover:border-muted/60 hover:bg-raised"
      }`}
    >
      <span className="relative h-13 w-9 shrink-0 overflow-hidden rounded-md">
        <Poster title={title.title} url={title.posterUrl} sizes="36px" variant="thumb" />
        {selected && (
          <span className="absolute inset-0 grid place-items-center bg-canvas/60">
            <span className="grid size-5 place-items-center rounded-full bg-cue text-cue-ink">
              <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
            </span>
          </span>
        )}
      </span>
      <span className="min-w-0">
        <span className="block truncate leading-tight font-semibold">{title.title}</span>
        <span className="block text-sm text-muted">
          {title.year && `${title.year}, `}
          {typeLabel(title.type)}
        </span>
      </span>
    </button>
  );
}
