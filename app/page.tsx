import { connection } from "next/server";
import { TastePicker } from "@/components/TastePicker";
import { groupsEnabled } from "@/lib/group/store";
import { getStarterTitles } from "@/lib/starters";

const STEPS = [
  { title: "Pick what you’ve loved", detail: "Films or shows. They tell us your taste." },
  { title: "Add a vibe", detail: "Whatever you’re in the mood for." },
  { title: "Swipe your matches", detail: "Say yes to build your watchlist." },
];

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
          Tell us what you’ve loved and we’ll find films and series that fit, with where to stream them.
        </p>
        <ol className="mt-6 grid gap-x-6 gap-y-3 sm:grid-cols-3">
          {STEPS.map(({ title, detail }, index) => (
            <li key={title} className="flex gap-3">
              <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-cue text-sm font-bold text-cue-ink">
                {index + 1}
              </span>
              <p className="text-sm leading-snug text-muted">
                <strong className="block text-base font-semibold text-ink">{title}</strong>
                {detail}
              </p>
            </li>
          ))}
        </ol>
      </header>
      <TastePicker starters={starters} canSwipeTogether={groupsEnabled()} />
    </>
  );
}
