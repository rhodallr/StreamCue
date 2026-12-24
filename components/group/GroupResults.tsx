"use client";

import { Check, ListPlus, LoaderCircle, RefreshCw } from "lucide-react";
import type { Recommendation } from "@/types";
import type { GroupState } from "@/types/group";
import { MatchList } from "@/components/group/MatchList";
import { SaveImage } from "@/components/SaveImage";
import { SECONDARY_BUTTON } from "@/components/styles";
import { Poster } from "@/components/Poster";
import { Ratings } from "@/components/Ratings";
import { WatchInfo } from "@/components/WatchInfo";
import { saveTitle, useLibrary } from "@/lib/library";
import { describeLength, includesTitle, listNames, typeLabel } from "@/lib/titles";

interface GroupResultsProps {
  state: GroupState;
  matches: readonly Recommendation[];
  onRestart: () => void;
}

export function GroupResults({ state, matches, onRestart }: GroupResultsProps) {
  const library = useLibrary();
  const names = state.members.map(({ name }) => name);
  const { pick } = state;

  if (matches.length === 0 && state.stage !== "done") {
    return (
      <div role="status" className="flex flex-col items-center pt-24 text-center">
        <LoaderCircle className="size-8 animate-spin text-cue" aria-hidden="true" />
        <h1 className="mt-5 text-2xl font-bold tracking-tight text-balance sm:text-3xl">No match, so we’re finding a middle ground</h1>
        <p className="mt-2 max-w-md text-pretty text-muted">
          Looking for one title that has something in it for {listNames(names)}.
        </p>
      </div>
    );
  }

  const shown = matches.length > 0 ? matches : pick ? [pick.item] : [];
  const allSaved = shown.every((item) => includesTitle(library.saved, item));

  const actions = (
    <div className="mt-6 flex flex-wrap gap-2.5 max-sm:[&>button]:w-full">
      {shown.length > 0 && (
        <>
          <SaveImage
            headline={listNames(names)}
            summary={
              matches.length === 0
                ? "Our pick to watch together"
                : matches.length === 1
                  ? "Our match to watch together"
                  : `Our ${matches.length} matches to watch together`
            }
            items={shown}
            reasons={matches.length === 0 ? pick?.reasons : undefined}
            fileName="streamcue-matches.png"
          />
          <button type="button" onClick={() => shown.forEach(saveTitle)} disabled={allSaved} className={SECONDARY_BUTTON}>
            {allSaved ? <Check className="size-4" aria-hidden="true" /> : <ListPlus className="size-4" aria-hidden="true" />}
            {allSaved ? "In My list" : "Add to My list"}
          </button>
        </>
      )}
      <button type="button" onClick={onRestart} className={SECONDARY_BUTTON}>
        <RefreshCw className="size-4" aria-hidden="true" />
        Swipe another round
      </button>
    </div>
  );

  if (matches.length > 0) {
    return (
      <div className="pt-8 sm:pt-14">
        <h1 className="text-3xl font-bold tracking-tight text-balance sm:text-5xl">
          {matches.length === 1 ? "You have a match" : `You have ${matches.length} matches`}
        </h1>
        <p className="mt-3 text-lg text-pretty text-muted">
          {listNames(names)} {names.length === 2 ? "both" : "all"} said yes to {matches.length === 1 ? "this" : "these"}.
        </p>
        {actions}
        <div className="mt-10">
          <MatchList matches={matches} />
        </div>
      </div>
    );
  }

  if (!pick) {
    return (
      <div className="pt-8 sm:pt-14">
        <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">No match this time</h1>
        <p className="mt-3 max-w-xl text-lg text-pretty text-muted">
          We couldn’t find a middle ground either. Another round brings a fresh set of titles.
        </p>
        {actions}
      </div>
    );
  }

  const { item, reasons } = pick;
  return (
    <div className="pt-8 sm:pt-14">
      <div className="grid gap-6 sm:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] sm:gap-10">
        <div className="relative aspect-2/3 w-full overflow-hidden rounded-2xl max-sm:max-w-52">
          <Poster title={item.title} url={item.posterUrl} sizes="272px" />
        </div>
        <div>
          <p className="text-lg text-pretty text-muted">You didn’t match on anything, so here’s one title with something for each of you.</p>
          <h1 className="mt-2 text-4xl leading-none font-extrabold tracking-tight text-balance sm:text-6xl">{item.title}</h1>
          <p className="mt-3 text-muted">
            {[typeLabel(item.type), item.year, item.genres.slice(0, 3).join(", ")].filter(Boolean).join(" · ")}
          </p>
          <p className="mb-4 font-medium">{describeLength(item)}</p>
          <Ratings item={item} />
          <dl className="mt-6 max-w-xl space-y-4">
            {reasons.map(({ memberId, name, reason }) => (
              <div key={memberId}>
                <dt className="font-semibold text-cue">For {name}</dt>
                <dd className="text-lg leading-snug text-pretty">{reason}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-6">
            <WatchInfo item={item} availability="all" />
          </div>
          {actions}
        </div>
      </div>
    </div>
  );
}
