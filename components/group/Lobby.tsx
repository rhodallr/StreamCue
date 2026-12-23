"use client";

import { Check, Copy, LoaderCircle, Share2, X } from "lucide-react";
import { useState } from "react";
import type { GroupState } from "@/types/group";
import { QrCode } from "@/components/group/QrCode";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/group/styles";
import { MAX_MEMBERS, MIN_MEMBERS } from "@/lib/group/constants";

interface LobbyProps {
  state: GroupState;
  onStart: () => Promise<void>;
  onRemove: (memberId: string) => void;
}

export function Lobby({ state, onStart, onRemove }: LobbyProps) {
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // Only rendered once the group has loaded, so there is always a window.
  const link = `${window.location.origin}${window.location.pathname}`;
  const you = state.members.find(({ id }) => id === state.youId);
  const host = state.members.find(({ isHost }) => isHost);
  const canStart = state.members.length >= MIN_MEMBERS;

  async function start() {
    setStarting(true);
    setError(null);
    try {
      await onStart();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Something went wrong. Please try again.");
    }
    setStarting(false);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Your browser blocked copying. Select the link and copy it yourself.");
    }
  }

  async function share() {
    // Closing the share sheet counts as an error, and needs no message.
    await navigator.share({ title: "StreamCue", text: "Help me find something to watch", url: link }).catch(() => undefined);
  }

  return (
    <div className="pt-8 sm:pt-14">
      <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">
        {state.round > 1 ? `Ready for round ${state.round}?` : "Invite your friends"}
      </h1>
      <p className="mt-3 max-w-xl text-lg text-pretty text-muted">
        They can scan this code or open the link. No account needed.
      </p>

      <div className="mt-8 grid max-w-4xl gap-8 md:grid-cols-2 md:gap-12">
        <section aria-label="Invitation">
          <div className="mx-auto max-w-64 md:mx-0 md:max-w-none">
            <QrCode value={link} label="QR code for joining this group" />
          </div>
          <p className="mt-4 rounded-lg border border-line bg-surface px-3 py-2.5 text-sm break-all select-all">{link}</p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={copy} className={`${SECONDARY_BUTTON} flex-1`}>
              {copied ? <Check className="size-4 text-cue" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
              <span role="status">{copied ? "Copied" : "Copy link"}</span>
            </button>
            {"share" in navigator && (
              <button type="button" onClick={share} className={`${SECONDARY_BUTTON} flex-1`}>
                <Share2 className="size-4" aria-hidden="true" />
                Share
              </button>
            )}
          </div>
        </section>

        <section aria-labelledby="people-heading">
          <h2 id="people-heading" className="text-xl font-semibold tracking-tight">
            Who’s in{" "}
            <span className="font-normal text-muted tabular-nums">
              {state.members.length} of {MAX_MEMBERS}
            </span>
          </h2>
          <ul aria-live="polite" className="mt-3 divide-y divide-line border-y border-line">
            {state.members.map(({ id, name, isHost }) => (
              <li key={id} className="flex min-h-13 items-center gap-3 py-2">
                <span className="truncate text-lg font-semibold">{name}</span>
                <span className="text-sm text-muted">{[id === state.youId && "you", isHost && "host"].filter(Boolean).join(", ")}</span>
                {you?.isHost && id !== state.youId && (
                  <button
                    type="button"
                    onClick={() => onRemove(id)}
                    aria-label={`Remove ${name}`}
                    className="ml-auto grid size-9 place-items-center rounded-full text-muted hover:bg-raised hover:text-ink"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-6">
            {you?.isHost ? (
              <>
                <button type="button" onClick={start} disabled={!canStart || starting} className={`${PRIMARY_BUTTON} w-full`}>
                  {starting && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
                  Start swiping
                </button>
                <p className="mt-2 text-sm text-pretty text-muted">
                  {canStart ? "Nobody else can join once you start." : "You can start when at least one friend has joined."}
                </p>
              </>
            ) : (
              <p className="flex items-center gap-2 text-muted">
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                Waiting for {host?.name ?? "your friend"} to start
              </p>
            )}
            {error && (
              <p role="alert" className="mt-3 text-sm font-medium text-cue">
                {error}
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
