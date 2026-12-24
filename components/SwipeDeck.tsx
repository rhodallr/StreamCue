"use client";

import { Bookmark, Check, Clock, Eye, MoveHorizontal, Undo2, X } from "lucide-react";
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import type { AvailabilityFilter, Decision, Recommendation } from "@/types";
import { Poster } from "@/components/Poster";
import { Ratings } from "@/components/Ratings";
import { WatchInfo } from "@/components/WatchInfo";
import { describeLength, typeLabel } from "@/lib/titles";

/** How far a card must be dragged, in pixels, for letting go to count as a choice. */
const SWIPE_DISTANCE = 100;
/** A quick flick counts from a shorter distance. Speed is in pixels per millisecond. */
const FLICK_DISTANCE = 40;
const FLICK_SPEED = 0.6;
/** Smaller movements are taps, so links and buttons on the card still work. */
const TAP_SLOP = 8;
const EXIT_MS = 220;
const CARDS_IN_VIEW = 3;
/** Matches the length of the swipe-demo animation. */
const DEMO_MS = 3600;
const HAS_SWIPED_KEY = "streamcue:has-swiped";

function hasSwiped(): boolean {
  try {
    return localStorage.getItem(HAS_SWIPED_KEY) !== null;
  } catch {
    return true;
  }
}

interface SwipeDeckProps {
  items: readonly Recommendation[];
  availability: AvailabilityFilter;
  onDecide: (item: Recommendation, decision: Decision) => void;
  onUndo: (() => void) | null;
  /** Swiping with friends: a yes counts towards a match instead of going on your list. */
  isGroup?: boolean;
}

interface Drag {
  pointerId: number;
  startX: number;
  startY: number;
  startedAt: number;
  moved: boolean;
  x: number;
  y: number;
}

interface Exit {
  id: string;
  decision: Decision;
}

function exitTransform(decision: Decision): string {
  if (decision === "saved") return "translateX(130%) rotate(16deg)";
  if (decision === "passed") return "translateX(-130%) rotate(-16deg)";
  if (decision === "maybe") return "translateY(30%) scale(0.9)";
  return "translateY(-30%) scale(0.9)";
}

function Stamp({ side, strength, demo, children }: { side: "left" | "right"; strength: number; demo: boolean; children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      style={{ opacity: Math.min(1, Math.max(0, strength)) }}
      className={`absolute top-5 z-10 rounded-lg border-3 px-3 py-1 text-xl font-extrabold ${
        side === "left" ? "left-5 -rotate-12 border-cue bg-canvas/70 text-cue" : "right-5 rotate-12 border-ink bg-canvas/70 text-ink"
      } ${demo ? (side === "left" ? "animate-swipe-demo-yes" : "animate-swipe-demo-no") : ""}`}
    >
      {children}
    </span>
  );
}

export function SwipeDeck({ items, availability, onDecide, onUndo, isGroup = false }: SwipeDeckProps) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const [exit, setExit] = useState<Exit | null>(null);
  const [announcement, setAnnouncement] = useState("");
  // Shown until someone swipes for the first time. The deck only ever renders in the browser, so this is safe.
  const [demo, setDemo] = useState(() => !hasSwiped());
  const wasDragged = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const top = items[0];

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (!demo) return;
    const end = setTimeout(() => setDemo(false), DEMO_MS);
    return () => clearTimeout(end);
  }, [demo]);

  function decide(decision: Decision) {
    if (!top || exit) return;
    setDemo(false);
    setDrag(null);
    setExit({ id: top.id, decision });
    timer.current = setTimeout(() => {
      setExit(null);
      onDecide(top, decision);
      const outcome = { saved: isGroup ? "liked" : "added to your list", maybe: "added to your maybes", passed: "skipped", watched: "marked as seen" }[decision];
      setAnnouncement(`${top.title} ${outcome}. ${items[1] ? `Next: ${items[1].title}.` : ""}`);
    }, EXIT_MS);
  }

  // Arrow keys work anywhere on the page, except where they already do something.
  const decideRef = useRef(decide);
  useEffect(() => {
    decideRef.current = decide;
  });
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select")) return;
      if (event.key === "ArrowLeft") decideRef.current("passed");
      if (event.key === "ArrowRight") decideRef.current("saved");
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function handlePointerDown(event: PointerEvent<HTMLElement>) {
    if (exit || drag || (event.pointerType === "mouse" && event.button !== 0)) return;
    wasDragged.current = false;
    setDemo(false);
    setDrag({
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startedAt: event.timeStamp,
      moved: false,
      x: 0,
      y: 0,
    });
  }

  function handlePointerMove(event: PointerEvent<HTMLElement>) {
    if (drag?.pointerId !== event.pointerId) return;
    const x = event.clientX - drag.startX;
    const y = event.clientY - drag.startY;
    if (!drag.moved) {
      if (Math.hypot(x, y) < TAP_SLOP) return;
      // Captured only once it's clearly a drag, because capturing would swallow taps on links.
      event.currentTarget.setPointerCapture(event.pointerId);
      wasDragged.current = true;
    }
    setDrag({ ...drag, moved: true, x, y });
  }

  function handlePointerUp(event: PointerEvent<HTMLElement>) {
    if (drag?.pointerId !== event.pointerId) return;
    const x = drag.moved ? event.clientX - drag.startX : 0;
    const speed = Math.abs(x) / Math.max(1, event.timeStamp - drag.startedAt);
    const isSwipe = Math.abs(x) > SWIPE_DISTANCE || (Math.abs(x) > FLICK_DISTANCE && speed > FLICK_SPEED);
    if (!isSwipe) {
      setDrag(null);
      return;
    }
    try {
      localStorage.setItem(HAS_SWIPED_KEY, "1");
    } catch {
      // The demo then plays again next time.
    }
    decide(x > 0 ? "saved" : "passed");
  }

  function handleClickCapture(event: MouseEvent<HTMLElement>) {
    // Letting go over a link or button after a drag isn't a click on it.
    if (!wasDragged.current) return;
    wasDragged.current = false;
    event.preventDefault();
    event.stopPropagation();
  }

  const roundButton =
    "inline-flex h-14 items-center justify-center gap-2 rounded-full border px-3 font-semibold transition-colors disabled:opacity-50";

  return (
    <div className="mx-auto w-full max-w-sm">
      {/* On phones the card fills the screen below the controls, so there's no need to scroll while swiping. */}
      <div className="relative grid max-lg:min-h-[calc(100svh-15rem)]">
        {items.slice(0, CARDS_IN_VIEW).map((item, depth) => {
          const isTop = depth === 0;
          const leaving = exit?.id === item.id ? exit.decision : null;
          const offset = isTop && drag ? drag.x : 0;
          // The cards behind move up as soon as the top one starts to leave.
          const restingDepth = exit && !isTop ? depth - 1 : depth;
          const transform = leaving
            ? exitTransform(leaving)
            : isTop
              ? `translate(${offset}px, ${drag ? drag.y * 0.15 : 0}px) rotate(${offset / 22}deg)`
              : `translateY(${restingDepth * 12}px) scale(${1 - restingDepth * 0.04})`;

          return (
            <article
              key={item.id}
              aria-label={item.title}
              inert={!isTop}
              onPointerDown={isTop ? handlePointerDown : undefined}
              onPointerMove={isTop ? handlePointerMove : undefined}
              onPointerUp={isTop ? handlePointerUp : undefined}
              onPointerCancel={() => setDrag(null)}
              onClickCapture={isTop ? handleClickCapture : undefined}
              style={{
                transform,
                zIndex: CARDS_IN_VIEW - depth,
                opacity: leaving ? 0 : 1,
                transitionDuration: isTop && drag ? "0ms" : `${EXIT_MS}ms`,
              }}
              className={`col-start-1 row-start-1 flex touch-pinch-zoom flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-xl shadow-black/40 transition-[transform,opacity] ease-out select-none ${
                isTop ? "cursor-grab active:cursor-grabbing" : ""
              } ${isTop && demo ? "animate-swipe-demo" : ""}`}
            >
              <Stamp side="left" demo={isTop && demo} strength={leaving === "saved" ? 1 : offset / SWIPE_DISTANCE}>
                Yes
              </Stamp>
              <Stamp side="right" demo={isTop && demo} strength={leaving === "passed" ? 1 : -offset / SWIPE_DISTANCE}>
                No
              </Stamp>

              <div className="relative min-h-24 flex-1 lg:h-[clamp(11rem,32dvh,24rem)] lg:flex-none [&_img]:pointer-events-none [&_img]:object-top">
                <Poster title={item.title} url={item.posterUrl} sizes="(min-width: 640px) 384px, 100vw" />
                {!isGroup && (
                  <button
                    type="button"
                    onClick={() => decide("watched")}
                    className="absolute right-3 bottom-3 inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-canvas/85 px-4 text-sm font-semibold transition-colors hover:bg-canvas"
                  >
                    <Eye className="size-4" aria-hidden="true" />
                    I’ve seen this
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-2.5 p-4 lg:flex-1 lg:gap-3">
                <div>
                  <h2 className="text-xl leading-tight font-bold tracking-tight">{item.title}</h2>
                  <p className="mt-1 text-sm text-muted">
                    {[typeLabel(item.type), item.year, item.genres.slice(0, 2).join(", ")].filter(Boolean).join(" · ")}
                  </p>
                  {describeLength(item) && (
                    <p className="mt-1 flex items-center gap-1.5 text-sm font-medium">
                      <Clock className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
                      {describeLength(item)}
                    </p>
                  )}
                </div>
                <Ratings item={item} />
                <p className="text-sm leading-relaxed text-pretty max-lg:line-clamp-2">{item.reason}</p>
                <WatchInfo item={item} availability={availability} />
              </div>
            </article>
          );
        })}
        {demo && top && (
          <p className="pointer-events-none absolute inset-x-0 top-24 z-10 mx-auto flex w-max items-center gap-2 rounded-full border border-line bg-canvas px-4 py-2.5 text-sm font-semibold shadow-lg shadow-black/50">
            <MoveHorizontal className="size-4 text-cue" aria-hidden="true" />
            Swipe right for yes, left for no
          </p>
        )}
      </div>

      <div className="sticky bottom-0 z-10 mt-4 flex touch-manipulation items-center justify-center gap-2 bg-linear-to-t lg:mt-8 from-canvas from-70% to-transparent pt-4 pb-4 lg:pt-5">
        <button
          type="button"
          onClick={() => onUndo?.()}
          disabled={!onUndo || exit !== null}
          aria-label="Undo last choice"
          title="Undo last choice"
          className="grid size-11 shrink-0 place-items-center rounded-full border border-line text-muted transition-colors hover:text-ink disabled:opacity-40"
        >
          <Undo2 className="size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => decide("passed")}
          disabled={!top}
          className={`${roundButton} flex-1 border-line bg-surface hover:border-muted/60 hover:bg-raised`}
        >
          <X className="size-5" aria-hidden="true" />
          No
        </button>
        {!isGroup && (
          <button
            type="button"
            onClick={() => decide("maybe")}
            disabled={!top}
            className={`${roundButton} flex-1 border-line bg-surface hover:border-muted/60 hover:bg-raised`}
          >
            <Bookmark className="size-5" aria-hidden="true" />
            Maybe
          </button>
        )}
        <button
          type="button"
          onClick={() => decide("saved")}
          disabled={!top}
          className={`${roundButton} flex-1 border-cue bg-cue text-cue-ink hover:bg-cue/85`}
        >
          <Check className="size-5" strokeWidth={2.5} aria-hidden="true" />
          Yes
        </button>
      </div>
      <p className="text-center text-sm text-muted pointer-coarse:hidden">
        Drag the card, or use the ← and → keys.
      </p>
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
