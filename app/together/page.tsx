import type { Metadata } from "next";
import { connection } from "next/server";
import { CreateGroup } from "@/components/group/CreateGroup";
import { groupsEnabled } from "@/lib/group/store";
import { getStarterTitles } from "@/lib/starters";

export const metadata: Metadata = {
  title: "Swipe with friends",
  description: "Share a link, swipe the same titles and find something you all want to watch.",
};

export default async function TogetherPage() {
  // Rendered per request so picks carried over in the URL are there on first paint.
  await connection();
  if (!groupsEnabled()) {
    return (
      <div className="pt-16">
        <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">Swiping with friends is coming soon</h1>
        <p className="mt-3 text-lg text-muted">It isn’t switched on yet. You can still swipe on your own.</p>
      </div>
    );
  }
  const starters = await getStarterTitles();
  return (
    <>
      <header className="max-w-3xl pt-8 pb-8 sm:pt-14 sm:pb-10">
        <h1 className="text-3xl leading-tight font-bold tracking-tight sm:text-5xl">Swipe with friends</h1>
        <p className="mt-3 max-w-xl text-lg text-pretty text-muted">
          Send a link, all swipe the same titles, and get a match whenever everyone says yes. No match? You’ll still leave
          with one pick that suits you all.
        </p>
      </header>
      <CreateGroup starters={starters} />
    </>
  );
}
