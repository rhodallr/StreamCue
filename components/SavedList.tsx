"use client";

import { X } from "lucide-react";
import { Poster } from "@/components/Poster";
import { WatchInfo } from "@/components/WatchInfo";
import { clearHidden, removeSaved, useLibrary } from "@/lib/library";
import { describeLength, typeLabel } from "@/lib/titles";

export function SavedList() {
  const { saved, watched, passed } = useLibrary();
  const hiddenCount = watched.length + passed.length;
  const hidden = [watched.length > 0 && `${watched.length} seen`, passed.length > 0 && `${passed.length} skipped`].filter(Boolean).join(" and ");
  return (
    <div>
      {saved.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-4 py-6 text-sm text-pretty text-muted">
          Nothing here yet. Swipe right on something you’d like to watch and it lands here.
        </p>
      ) : (
        <ul className="space-y-2.5">
          {saved.map((item) => (
            <li key={item.id} className="flex gap-3 rounded-xl border border-line bg-surface p-2.5">
              <span className="relative h-18 w-12 shrink-0 overflow-hidden rounded-md">
                <Poster title={item.title} url={item.posterUrl} sizes="48px" variant="thumb" />
              </span>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div>
                  <h3 className="leading-tight font-semibold">{item.title}</h3>
                  <p className="text-sm text-muted">{[typeLabel(item.type), item.year].filter(Boolean).join(" · ")}</p>
                  {describeLength(item) && <p className="text-xs text-muted">{describeLength(item)}</p>}
                </div>
                <WatchInfo item={item} availability="all" />
              </div>
              <button
                type="button"
                onClick={() => removeSaved(item)}
                aria-label={`Remove ${item.title}`}
                className="grid size-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-raised hover:text-ink"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-pretty text-muted">
        Saved in this browser only.
        {hiddenCount > 0 && (
          <>
            {" "}
            {hidden} {hiddenCount === 1 ? "title is" : "titles are"} hidden from new suggestions.{" "}
            <button type="button" onClick={clearHidden} className="underline underline-offset-2 hover:text-ink">
              Allow {hiddenCount === 1 ? "it" : "them"} again
            </button>
          </>
        )}
      </p>
    </div>
  );
}
