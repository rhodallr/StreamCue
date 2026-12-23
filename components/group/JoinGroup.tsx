"use client";

import { useState } from "react";
import type { TasteSelection, TitleSummary } from "@/types";
import type { GroupInvite } from "@/types/group";
import { PersonForm } from "@/components/group/PersonForm";
import { TasteFields } from "@/components/TasteFields";
import { listNames } from "@/lib/titles";

interface JoinGroupProps {
  invite: GroupInvite;
  starters: TitleSummary[];
  onJoin: (name: string, taste: TasteSelection) => Promise<void>;
}

export function JoinGroup({ invite, starters, onJoin }: JoinGroupProps) {
  const [selection, setSelection] = useState<TasteSelection>({ titles: [], moods: [], vibe: "" });
  const others = invite.names.filter((name) => name !== invite.hostName);

  return (
    <>
      <header className="max-w-3xl pt-8 pb-8 sm:pt-14 sm:pb-10">
        <h1 className="text-3xl leading-tight font-bold tracking-tight text-balance sm:text-5xl">
          {invite.hostName} wants to find something to watch with you
        </h1>
        <p className="mt-3 max-w-xl text-lg text-pretty text-muted">
          Add a few things you’ve loved, then you all swipe the same titles. Anything everyone says yes to is a match.
          {others.length > 0 && ` ${listNames(others)} ${others.length === 1 ? "has" : "have"} joined too.`}
        </p>
      </header>
      <PersonForm submitLabel="Join" busyLabel="Joining…" onSubmit={(name) => onJoin(name, selection)}>
        <TasteFields starters={starters} selection={selection} onChange={setSelection} />
      </PersonForm>
    </>
  );
}
