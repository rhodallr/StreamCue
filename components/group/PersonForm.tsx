"use client";

import { LoaderCircle } from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { PRIMARY_BUTTON } from "@/components/group/styles";
import { MAX_NAME_LENGTH } from "@/lib/group/constants";
import { readName } from "@/lib/group/client";

interface PersonFormProps {
  submitLabel: string;
  busyLabel: string;
  onSubmit: (name: string) => Promise<void>;
  children: ReactNode;
}

/** Asks for a name, with whatever else is needed in between, and shows what went wrong. */
export function PersonForm({ submitLabel, busyLabel, onSubmit, children }: PersonFormProps) {
  const nameId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name") ?? "").trim();
    if (!name) {
      setError("Add your name so your friends know it’s you.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit(name);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <label htmlFor={nameId} className="block text-xl font-semibold tracking-tight">
        Your name
      </label>
      <input
        id={nameId}
        name="name"
        type="text"
        maxLength={MAX_NAME_LENGTH}
        autoComplete="given-name"
        // Filled in here because the server can't know it.
        ref={(input) => {
          if (input && !input.value) input.value = readName();
        }}
        className="mt-3 h-12 w-full max-w-sm rounded-xl border border-line bg-surface px-4 transition-colors hover:border-muted/60 focus:border-cue focus:outline-none"
      />
      <div className="mt-10">{children}</div>
      <div className="sticky bottom-3 z-10 mt-10 flex flex-wrap items-center justify-end gap-3 rounded-2xl border border-line bg-raised/95 p-2.5 shadow-2xl shadow-black/60 backdrop-blur sm:bottom-5">
        <p role="alert" className="mr-auto px-2 text-sm font-medium text-cue empty:hidden">
          {error}
        </p>
        <button type="submit" disabled={busy} className={`${PRIMARY_BUTTON} max-sm:w-full`}>
          {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
          {busy ? busyLabel : submitLabel}
        </button>
      </div>
    </form>
  );
}
