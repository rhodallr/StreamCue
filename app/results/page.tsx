import type { Metadata } from "next";
import { connection } from "next/server";
import { ResultsView } from "@/components/ResultsView";
import { groupsEnabled } from "@/lib/group/store";

export const metadata: Metadata = { title: "Your recommendations", robots: { index: false } };

export default async function ResultsPage() {
  // Rendered per request so the filters in the URL are there on first paint.
  await connection();
  return <ResultsView canSwipeTogether={groupsEnabled()} />;
}
