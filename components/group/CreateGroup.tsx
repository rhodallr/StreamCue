"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { FormatFilter, PlatformId, TitleSummary } from "@/types";
import { Chip } from "@/components/Chip";
import { PersonForm } from "@/components/group/PersonForm";
import { TasteFields } from "@/components/TasteFields";
import { getMood, REGION_PLATFORMS } from "@/lib/constants";
import { createGroup } from "@/lib/group/client";
import { DEFAULT_FILTERS, isEmptySelection, parseFilters, parseSelection, serializeSelection } from "@/lib/query";

const FORMATS: readonly { value: FormatFilter; label: string }[] = [
  { value: "all", label: "Films and series" },
  { value: "movie", label: "Films only" },
  { value: "tv", label: "Series only" },
];

export function CreateGroup({ starters }: { starters: TitleSummary[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [selection, setSelection] = useState(() => parseSelection(searchParams));
  // Coming from the home page, the picks are already made, so just show them.
  const [hasPicks] = useState(() => !isEmptySelection(selection));
  const [format, setFormat] = useState<FormatFilter>(() => parseFilters(searchParams).format);
  const [platforms, setPlatforms] = useState<PlatformId[]>(() => parseFilters(searchParams).platforms);

  async function handleSubmit(name: string) {
    const code = await createGroup(name, selection, {
      ...DEFAULT_FILTERS,
      format,
      platforms,
      availability: platforms.length > 0 ? "included" : "all",
    });
    router.push(`/together/${code}`);
  }

  return (
    <PersonForm submitLabel="Create group" busyLabel="Creating…" onSubmit={handleSubmit}>
      {hasPicks ? (
        <section aria-labelledby="picks-heading">
          <h2 id="picks-heading" className="text-xl font-semibold tracking-tight">
            Your picks
          </h2>
          <p className="mt-1 text-muted">Your friends add their own when they join.</p>
          <p className="mt-3 max-w-2xl text-pretty">
            {[
              ...selection.titles.map(({ title }) => title),
              ...selection.moods.map((id) => getMood(id).label),
              ...(selection.vibe ? [`“${selection.vibe}”`] : []),
            ].join(", ")}{" "}
            <Link href={`/?${serializeSelection(selection)}`} className="font-medium text-cue hover:underline">
              Edit
            </Link>
          </p>
        </section>
      ) : (
        <TasteFields starters={starters} selection={selection} onChange={setSelection} />
      )}

      <section aria-labelledby="deck-heading" className="mt-12">
        <h2 id="deck-heading" className="text-xl font-semibold tracking-tight">
          What should be in the deck?
        </h2>
        <div role="group" aria-label="Format" className="mt-4 flex flex-wrap gap-2.5">
          {FORMATS.map(({ value, label }) => (
            <Chip key={value} selected={format === value} onToggle={() => setFormat(value)}>
              {label}
            </Chip>
          ))}
        </div>
        <p id="services-label" className="mt-6 text-sm font-medium text-muted">
          Only titles included with these services (optional)
        </p>
        <div role="group" aria-labelledby="services-label" className="mt-3 flex flex-wrap gap-2">
          {REGION_PLATFORMS.map(({ id, label, color }) => (
            <Chip
              key={id}
              size="sm"
              selected={platforms.includes(id)}
              onToggle={() =>
                setPlatforms(platforms.includes(id) ? platforms.filter((entry) => entry !== id) : [...platforms, id])
              }
            >
              <span className="size-2 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
              {label}
            </Chip>
          ))}
        </div>
      </section>
    </PersonForm>
  );
}
