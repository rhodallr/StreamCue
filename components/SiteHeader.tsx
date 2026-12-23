import Link from "next/link";
import { ListLink } from "@/components/ListLink";

export function SiteHeader() {
  return (
    <div className="border-b border-line/70">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
          {/* The dot in the corner is a film cue mark: the projectionist's signal that the next reel is coming. */}
          <svg viewBox="0 0 28 22" className="h-5" aria-hidden="true">
            <rect x="1.5" y="1.5" width="25" height="19" rx="3.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
            <circle cx="20" cy="8" r="3.25" className="fill-cue" />
          </svg>
          StreamCue
        </Link>
        <ListLink />
      </div>
    </div>
  );
}
