import { connection } from "next/server";
import { TastePicker } from "@/components/TastePicker";
import { groupsEnabled } from "@/lib/group/store";
import { getStarterTitles } from "@/lib/starters";

export default async function HomePage() {
  // Rendered per request so a selection in the URL is there on first paint.
  await connection();
  const starters = await getStarterTitles();

  return (
    <>
      <header className="max-w-3xl pt-10 pb-8 sm:pt-16 sm:pb-10">
        <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-6xl">
          Stop scrolling. Find what to watch next.
        </h1>
        <p className="mt-4 max-w-xl text-lg text-pretty text-muted">
          Pick a few things you’ve loved, add a mood, and get films and series that fit, with where to stream them.
        </p>
      </header>
      <TastePicker starters={starters} canSwipeTogether={groupsEnabled()} />
    </>
  );
}
