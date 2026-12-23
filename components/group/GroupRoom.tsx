"use client";

import { ArrowLeft, Heart, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Decision, Recommendation, TitleSummary } from "@/types";
import type { GroupMember, GroupState } from "@/types/group";
import { Celebration } from "@/components/group/Celebration";
import { GroupResults } from "@/components/group/GroupResults";
import { JoinGroup } from "@/components/group/JoinGroup";
import { Lobby } from "@/components/group/Lobby";
import { MatchList } from "@/components/group/MatchList";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/group/styles";
import { SwipeDeck } from "@/components/SwipeDeck";
import { GroupClient } from "@/lib/group/client";
import { MIN_MEMBERS } from "@/lib/group/constants";
import { listNames } from "@/lib/titles";

function Notice({ title, body }: { title: string; body: string }) {
  return (
    <div className="pt-16 sm:pt-24">
      <h1 className="text-3xl font-bold tracking-tight text-balance sm:text-5xl">{title}</h1>
      <p className="mt-3 max-w-xl text-lg text-pretty text-muted">{body}</p>
      <Link href="/together" className={`${PRIMARY_BUTTON} mt-6`}>
        Start a new group
      </Link>
    </div>
  );
}

function Progress({ members, youId, deckSize, yourAnswers }: { members: GroupMember[]; youId: string; deckSize: number; yourAnswers: number }) {
  return (
    <ul aria-label="Progress" className="flex gap-3">
      {members.map(({ id, name, answered }) => {
        const count = id === youId ? yourAnswers : answered;
        return (
          <li key={id} className="min-w-0 flex-1">
            <span className="block truncate text-xs font-medium text-muted">{id === youId ? "You" : name}</span>
            <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden="true">
              <span
                className="block h-full origin-left rounded-full bg-cue transition-transform duration-300"
                style={{ transform: `scaleX(${deckSize > 0 ? count / deckSize : 0})` }}
              />
            </span>
            <span className="sr-only">
              {count} of {deckSize}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Waiting({ state, onCarryOn }: { state: GroupState; onCarryOn: (memberId: string) => void }) {
  const waitingFor = state.members.filter(({ answered }) => answered < state.deckSize);
  return (
    <div className="pt-10">
      <h1 className="text-3xl font-bold tracking-tight text-balance">
        {waitingFor.length > 0 ? `You’re done. Waiting for ${listNames(waitingFor.map(({ name }) => name))}` : "Adding up the answers"}
      </h1>
      <p className="mt-2 text-pretty text-muted">The result appears here as soon as everyone has finished.</p>
      <ul className="mt-5 flex flex-wrap gap-2">
        {waitingFor
          .filter(({ id }) => id !== state.youId)
          .map(({ id, name }) => (
            <li key={id}>
              <button type="button" onClick={() => onCarryOn(id)} className={SECONDARY_BUTTON}>
                Carry on without {name}
              </button>
            </li>
          ))}
      </ul>
    </div>
  );
}

export function GroupRoom({ code, starters }: { code: string; starters: TitleSummary[] }) {
  const [client] = useState(() => new GroupClient(code));
  const { status, invite, state, deck, votes, fresh, offline } = useSyncExternalStore(
    client.subscribe,
    client.getSnapshot,
    client.getServerSnapshot,
  );
  const [history, setHistory] = useState<{ round: number; indexes: number[] }>({ round: 0, indexes: [] });
  const [showMatches, setShowMatches] = useState(false);

  const cards = useMemo(() => (deck && deck.round === state?.round ? deck.items : []), [deck, state?.round]);
  const pending = useMemo(() => cards.filter((_, index) => !(index in votes)), [cards, votes]);
  const matches = useMemo(() => {
    const current = (state?.matches ?? []).flatMap((index) => cards[index] ?? []);
    return [...current, ...(state?.earlierMatches ?? [])];
  }, [cards, state]);

  // Each step replaces the whole page, so start it from the top.
  const step = state ? `${state.stage}:${state.round}:${state.finished}:${pending.length === 0}` : status;
  const lastStep = useRef(step);
  useEffect(() => {
    if (lastStep.current !== step) window.scrollTo(0, 0);
    lastStep.current = step;
  }, [step]);

  if (status === "loading") {
    return (
      <div role="status" className="flex items-center gap-3 pt-24 text-muted">
        <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
        {offline ? "We can’t reach StreamCue. Trying again…" : "Opening your group…"}
      </div>
    );
  }
  if (status === "ended") {
    return <Notice title="This group has ended" body="Groups delete themselves a day after they were last used. Check the link, or start a new one." />;
  }
  if (status === "removed") {
    return <Notice title="You’re no longer in this group" body="Someone carried on without you. You can start a group of your own." />;
  }
  if (status === "invited" && invite) {
    if (invite.canJoin) {
      return <JoinGroup invite={invite} starters={starters} onJoin={(name, taste) => client.join(name, taste)} />;
    }
    return invite.isFull ? (
      <Notice title="This group is full" body={`${listNames(invite.names)} are already in.`} />
    ) : (
      <Notice
        title="They’ve already started"
        body={`${listNames(invite.names)} are swiping. Ask ${invite.hostName} to start another round and this same link will let you in.`}
      />
    );
  }
  if (!state) return null;

  const names = state.members.map(({ name }) => name);
  const act = (action: Parameters<GroupClient["act"]>[0]) => void client.act(action).catch(() => undefined);
  const restart = () => {
    setShowMatches(false);
    act({ action: "restart" });
  };

  function decide(item: Recommendation, decision: Decision) {
    const index = cards.indexOf(item);
    if (index < 0 || !state) return;
    client.answer(index, decision === "saved");
    const earlier = history.round === state.round ? history.indexes : [];
    setHistory({ round: state.round, indexes: [...earlier, index] });
  }

  const lastAnswer = history.round === state.round ? history.indexes.at(-1) : undefined;
  // Everyone has already been told about a match, so it can't be taken back.
  const canUndo = lastAnswer !== undefined && !state.matches.includes(lastAnswer);

  function undo() {
    if (lastAnswer === undefined) return;
    client.answer(lastAnswer, null);
    setHistory({ ...history, indexes: history.indexes.slice(0, -1) });
  }

  function renderStep() {
    if (!state) return null;
    if (state.stage === "lobby") {
      return (
        <Lobby
          state={state}
          onStart={() => client.act({ action: "start" })}
          onRemove={(memberId) => act({ action: "remove", memberId })}
        />
      );
    }
    if (state.stage === "building" || cards.length === 0) {
      return (
        <div role="status" className="flex flex-col items-center pt-24 text-center">
          <LoaderCircle className="size-8 animate-spin text-cue" aria-hidden="true" />
          <h1 className="mt-5 text-2xl font-bold tracking-tight text-balance sm:text-3xl">Choosing titles for {listNames(names)}</h1>
          <p className="mt-2 text-muted">This can take up to half a minute.</p>
        </div>
      );
    }
    if (state.members.length < MIN_MEMBERS) {
      return (
        <div className="pt-16">
          <h1 className="text-3xl font-bold tracking-tight">Everyone else has left</h1>
          <p className="mt-3 text-lg text-muted">Go back to the invitation to swipe with someone else.</p>
          <button type="button" onClick={restart} className={`${PRIMARY_BUTTON} mt-6`}>
            Invite friends again
          </button>
        </div>
      );
    }
    if (state.finished) return <GroupResults state={state} matches={matches} onRestart={restart} />;

    const isDone = pending.length === 0;
    return (
      <div className="pt-4 sm:pt-8">
        <div className="mx-auto max-w-sm">
          <Progress members={state.members} youId={state.youId} deckSize={state.deckSize} yourAnswers={cards.length - pending.length} />
          {!isDone && matches.length > 0 && (
            <button
              type="button"
              onClick={() => setShowMatches(!showMatches)}
              className="mt-3 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-cue hover:underline"
            >
              {showMatches ? <ArrowLeft className="size-4" aria-hidden="true" /> : <Heart className="size-4" aria-hidden="true" />}
              {showMatches ? "Back to swiping" : `${matches.length} ${matches.length === 1 ? "match" : "matches"} so far`}
            </button>
          )}
        </div>
        {isDone && (
          <div className="mx-auto max-w-sm">
            <Waiting state={state} onCarryOn={(memberId) => act({ action: "remove", memberId })} />
          </div>
        )}
        {(isDone || showMatches) && matches.length > 0 ? (
          <div className="mt-8">
            <h2 className="mb-4 text-xl font-semibold tracking-tight">Matches so far</h2>
            <MatchList matches={matches} />
          </div>
        ) : (
          !isDone && (
            <div className="mt-3 overflow-x-clip">
              <SwipeDeck
                key={state.round}
                items={pending}
                availability={state.filters.availability}
                onDecide={decide}
                onUndo={canUndo ? undo : null}
                isGroup
              />
            </div>
          )
        )}
      </div>
    );
  }

  const freshMatches = fresh.flatMap((index) => cards[index] ?? []);
  return (
    <>
      {offline && (
        <p role="status" className="mt-4 rounded-lg border border-cue/50 bg-cue/10 px-4 py-2.5 text-sm">
          You’re offline. Keep swiping and we’ll send your answers when you’re back.
        </p>
      )}
      {renderStep()}
      {freshMatches.length > 0 && (
        <Celebration
          key={fresh.join()}
          matches={freshMatches}
          names={names}
          canKeepSwiping={pending.length > 0}
          onContinue={() => client.dismissMatches()}
          onSeeMatches={() => {
            client.dismissMatches();
            setShowMatches(true);
          }}
        />
      )}
    </>
  );
}
