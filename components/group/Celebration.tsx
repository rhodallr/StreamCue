"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import type { Recommendation } from "@/types";
import { Poster } from "@/components/Poster";
import { listNames, typeLabel } from "@/lib/titles";

const DOTS = Array.from({ length: 18 }, (_, index) => {
  const angle = (index / 18) * Math.PI * 2;
  const reach = index % 2 === 0 ? 17 : 12;
  return {
    x: `${(Math.cos(angle) * reach).toFixed(2)}rem`,
    y: `${(Math.sin(angle) * reach).toFixed(2)}rem`,
    size: `${0.5 + (index % 3) * 0.35}rem`,
  };
});

interface CelebrationProps {
  matches: readonly Recommendation[];
  names: readonly string[];
  /** Whether there are cards left for this person. */
  canKeepSwiping: boolean;
  onContinue: () => void;
  onSeeMatches: () => void;
}

/** Fills the screen when everyone has said yes to the same thing. */
export function Celebration({ matches, names, canKeepSwiping, onContinue, onSeeMatches }: CelebrationProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const [first] = matches;
  if (!first) return null;
  const isSingle = matches.length === 1;

  return (
    <dialog
      ref={dialog}
      aria-labelledby="match-heading"
      onCancel={(event) => {
        event.preventDefault();
        onContinue();
      }}
      // The cards underneath listen for arrow keys.
      onKeyDown={(event) => event.stopPropagation()}
      className="animate-cue-open m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto bg-cue text-cue-ink backdrop:bg-transparent"
    >
      <div className="mx-auto flex min-h-full max-w-lg flex-col items-center justify-center gap-6 overflow-x-clip px-5 py-8 text-center">
        <div className="relative">
          <div aria-hidden="true">
            {DOTS.map(({ x, y, size }, index) => (
              <span
                key={index}
                style={{ "--x": x, "--y": y, width: size, height: size } as CSSProperties}
                className={`animate-match-dot absolute top-1/2 left-1/2 rounded-full ${index % 3 === 0 ? "bg-ink" : "bg-cue-ink"}`}
              />
            ))}
          </div>
          <div className="animate-match-poster relative flex justify-center">
            {matches.slice(0, 3).map((item, index) => (
              <div
                key={item.id}
                style={{ zIndex: 3 - index }}
                className={`relative aspect-2/3 overflow-hidden rounded-2xl shadow-2xl shadow-cue-ink/50 ${
                  isSingle ? "h-[min(46dvh,24rem)]" : "h-[min(34dvh,17rem)] not-first:-ml-16"
                }`}
              >
                <Poster title={item.title} url={item.posterUrl} sizes="256px" />
              </div>
            ))}
          </div>
        </div>

        <div className="animate-match-rise">
          <h2 id="match-heading" className="text-5xl leading-none font-extrabold tracking-tight sm:text-6xl">
            {isSingle ? "It’s a match!" : `${matches.length} matches!`}
          </h2>
          <p className="mt-4 text-xl leading-snug font-bold text-balance">
            {isSingle ? first.title : listNames(matches.map(({ title }) => title))}
          </p>
          {isSingle && <p className="font-medium">{[typeLabel(first.type), first.year].filter(Boolean).join(" · ")}</p>}
          <p className="mt-2 text-pretty">
            {listNames(names)} {names.length === 2 ? "both" : "all"} said yes.
          </p>
        </div>

        <div className="animate-match-rise flex w-full flex-col gap-2.5 sm:flex-row-reverse">
          <button
            type="button"
            onClick={onContinue}
            className="flex-1 rounded-xl bg-cue-ink px-5 py-3.5 font-semibold text-ink transition-opacity hover:opacity-90 focus-visible:outline-cue-ink"
          >
            {canKeepSwiping ? "Keep swiping" : "Continue"}
          </button>
          {canKeepSwiping && (
            <button
              type="button"
              onClick={onSeeMatches}
              className="flex-1 rounded-xl border-2 border-cue-ink px-5 py-3 font-semibold transition-colors hover:bg-cue-ink/10 focus-visible:outline-cue-ink"
            >
              See your matches
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
