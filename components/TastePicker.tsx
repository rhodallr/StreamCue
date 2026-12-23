"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { TasteSelection, TitleSummary } from "@/types";
import { SelectionBar } from "@/components/SelectionBar";
import { TasteFields } from "@/components/TasteFields";
import { parseSelection, serializeSelection } from "@/lib/query";

const URL_SYNC_MS = 250;

interface TastePickerProps {
  starters: TitleSummary[];
  canSwipeTogether: boolean;
}

export function TastePicker({ starters, canSwipeTogether }: TastePickerProps) {
  const searchParams = useSearchParams();
  const [selection, setSelection] = useState<TasteSelection>(() => parseSelection(searchParams));

  // Keeping the picks in the URL means Back from the results restores them.
  useEffect(() => {
    const timer = setTimeout(() => {
      const query = serializeSelection(selection).toString();
      window.history.replaceState(null, "", query ? `/?${query}` : "/");
    }, URL_SYNC_MS);
    return () => clearTimeout(timer);
  }, [selection]);

  return (
    <>
      <TasteFields starters={starters} selection={selection} onChange={setSelection} />
      <SelectionBar
        selection={selection}
        canSwipeTogether={canSwipeTogether}
        onClear={() => setSelection({ titles: [], moods: [], vibe: "" })}
      />
    </>
  );
}
