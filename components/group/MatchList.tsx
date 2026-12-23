import type { Recommendation } from "@/types";
import { Poster } from "@/components/Poster";
import { WatchInfo } from "@/components/WatchInfo";
import { describeLength, typeLabel } from "@/lib/titles";

export function MatchList({ matches }: { matches: readonly Recommendation[] }) {
  return (
    <ul className="grid gap-x-4 gap-y-7 min-[26rem]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
      {matches.map((item) => (
        <li key={item.id} className="max-[26rem]:grid max-[26rem]:grid-cols-[6.5rem_1fr] max-[26rem]:gap-4">
          <div className="relative aspect-2/3 overflow-hidden rounded-xl">
            <Poster title={item.title} url={item.posterUrl} sizes="(min-width: 1024px) 290px, (min-width: 640px) 33vw, 50vw" />
          </div>
          <div className="min-[26rem]:mt-3">
            <h3 className="leading-tight font-semibold text-balance">{item.title}</h3>
            <p className="mt-0.5 text-sm text-muted">{[typeLabel(item.type), item.year].filter(Boolean).join(" · ")}</p>
            <p className="mb-2 text-sm">{describeLength(item)}</p>
            <WatchInfo item={item} availability="all" />
          </div>
        </li>
      ))}
    </ul>
  );
}
