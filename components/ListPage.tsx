"use client";

import { SavedList } from "@/components/SavedList";
import { SaveListImage } from "@/components/SaveListImage";
import { useLibrary } from "@/lib/library";

export function ListPage() {
  const { saved } = useLibrary();
  return (
    <div className="max-w-2xl pt-8 sm:pt-10">
      <h1 className="mb-6 text-3xl font-bold tracking-tight sm:text-4xl">My list</h1>
      {saved.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2.5 max-sm:[&>button]:flex-1">
          <SaveListImage saved={saved} />
        </div>
      )}
      <SavedList />
    </div>
  );
}
