"use client";

import { Dices, List } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Recommendation } from "@/types";
import { Poster } from "@/components/Poster";
import { SaveListImage } from "@/components/SaveListImage";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/styles";
import { WatchInfo } from "@/components/WatchInfo";
import { shuffle } from "@/lib/random";
import { describeLength, typeLabel } from "@/lib/titles";

interface FinishCardProps {
  saved: readonly Recommendation[];
  onContinue: () => void;
}

/** A good place to stop: enough titles to choose from, and a hand with choosing. */
export function FinishCard({ saved, onContinue }: FinishCardProps) {
  const [pick, setPick] = useState<Recommendation | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => window.scrollTo({ top: 0 }), []);
  // The buttons that led here are gone, so take the keyboard and screen reader along.
  useEffect(() => heading.current?.focus({ preventScroll: true }), [pick]);

  function choose() {
    setPick(shuffle(saved.filter(({ id }) => id !== pick?.id))[0] ?? null);
  }

  return (
    <section
      aria-labelledby="finish-heading"
      className="mx-auto flex w-full max-w-sm flex-col items-center rounded-3xl border border-line bg-surface p-5 text-center shadow-xl shadow-black/40"
    >
      {pick ? (
        <div key={pick.id} className="animate-finish-rise flex flex-col items-center">
          <div className="relative aspect-2/3 h-60 overflow-hidden rounded-xl">
            <Poster title={pick.title} url={pick.posterUrl} sizes="160px" />
          </div>
          <p className="mt-4 text-sm font-medium text-muted">Tonight, watch</p>
          <h2 ref={heading} tabIndex={-1} id="finish-heading" className="text-2xl leading-tight font-bold tracking-tight text-balance outline-none">
            {pick.title}
          </h2>
          <p className="mt-1 mb-3 text-sm text-muted">
            {[typeLabel(pick.type), pick.year, pick.type === "movie" && describeLength(pick)].filter(Boolean).join(" · ")}
          </p>
          <div className="[&_div]:justify-center">
            <WatchInfo item={pick} availability="all" />
          </div>
        </div>
      ) : (
        <>
          <div className="animate-finish-rise flex justify-center pt-2" aria-hidden="true">
            {saved.slice(0, 5).map((item, index, shown) => (
              <div
                key={item.id}
                style={{ rotate: `${(index - (shown.length - 1) / 2) * 5}deg` }}
                className="relative aspect-2/3 h-32 origin-bottom overflow-hidden rounded-lg shadow-lg shadow-black/50 not-first:-ml-10"
              >
                <Poster title={item.title} url={item.posterUrl} sizes="86px" />
              </div>
            ))}
          </div>
          <h2 ref={heading} tabIndex={-1} id="finish-heading" className="mt-6 text-2xl font-bold tracking-tight text-balance outline-none">
            You have {saved.length} titles saved
          </h2>
          <p className="mt-1.5 text-pretty text-muted">That’s plenty to choose from. Want us to pick tonight’s?</p>
        </>
      )}
      <div className="mt-5 flex w-full flex-col gap-2.5">
        <button type="button" onClick={choose} className={pick ? SECONDARY_BUTTON : PRIMARY_BUTTON}>
          <Dices className="size-4" aria-hidden="true" />
          {pick ? "Pick another" : "Pick one for tonight"}
        </button>
        <SaveListImage saved={saved} />
        <Link href="/list" className={SECONDARY_BUTTON}>
          <List className="size-4" aria-hidden="true" />
          See my list
        </Link>
        <button type="button" onClick={onContinue} className="min-h-11 text-sm font-medium text-muted underline underline-offset-4 hover:text-ink">
          Keep swiping
        </button>
      </div>
    </section>
  );
}
