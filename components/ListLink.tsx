"use client";

import Link from "next/link";
import { useLibrary } from "@/lib/library";

export function ListLink() {
  const { saved } = useLibrary();
  return (
    <Link href="/list" className="inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-ink">
      My list
      {saved.length > 0 && (
        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-cue px-1.5 text-xs font-bold text-cue-ink tabular-nums">
          {saved.length}
        </span>
      )}
    </Link>
  );
}
