import { Bookmark, Check, Eye, X } from "lucide-react";
import type { AvailabilityFilter, Decision, Recommendation } from "@/types";
import { Poster } from "@/components/Poster";
import { Ratings } from "@/components/Ratings";
import { WatchInfo } from "@/components/WatchInfo";
import { describeLength, typeLabel } from "@/lib/titles";

interface RecommendationCardProps {
  item: Recommendation;
  availability: AvailabilityFilter;
  onDecide: (item: Recommendation, decision: Decision) => void;
}

const ACTIONS = [
  { decision: "passed", label: "No", Icon: X },
  { decision: "watched", label: "Seen", Icon: Eye },
  { decision: "maybe", label: "Maybe", Icon: Bookmark },
  { decision: "saved", label: "Yes", Icon: Check },
] as const;

export function RecommendationCard({ item, availability, onDecide }: RecommendationCardProps) {
  return (
    <article className="flex h-full gap-4 rounded-2xl border border-line bg-surface p-3 transition-colors hover:border-muted/50 sm:flex-col sm:gap-0 sm:overflow-hidden sm:p-0">
      <div className="relative aspect-2/3 w-24 shrink-0 self-start overflow-hidden rounded-lg sm:w-full sm:rounded-none">
        <Poster title={item.title} url={item.posterUrl} sizes="(min-width: 768px) 280px, (min-width: 640px) 50vw, 96px" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3 sm:p-4">
        <div>
          <h2 className="text-lg leading-tight font-semibold tracking-tight">{item.title}</h2>
          <p className="mt-1 text-sm text-muted">{[typeLabel(item.type), item.year].filter(Boolean).join(" · ")}</p>
          {describeLength(item) && <p className="mt-0.5 text-sm font-medium">{describeLength(item)}</p>}
        </div>
        <Ratings item={item} />
        <p className="text-sm leading-relaxed text-pretty">{item.reason}</p>
        <div className="mt-auto space-y-3">
          <WatchInfo item={item} availability={availability} />
          <div className="grid grid-cols-2 gap-1.5">
            {ACTIONS.map(({ decision, label, Icon }) => (
              <button
                key={decision}
                type="button"
                onClick={() => onDecide(item, decision)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line py-2 text-sm font-medium transition-colors hover:border-cue hover:bg-cue/15"
              >
                <Icon className="size-4" aria-hidden="true" />
                {label}
                <span className="sr-only">: {item.title}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </article>
  );
}
