import { ExternalLink, Star } from "lucide-react";
import type { Offer, Recommendation } from "@/types";
import { Poster } from "@/components/Poster";
import { getPlatform } from "@/lib/constants";
import { isIncluded } from "@/lib/filters";
import { formatPrice } from "@/lib/region";
import { typeLabel } from "@/lib/titles";

function lowestPrice(offers: readonly Offer[], type: "rent" | "buy"): number | null {
  const prices = offers.flatMap((offer) => (offer.type === type ? (offer.estimatedPrice ?? []) : []));
  return prices.length > 0 ? Math.min(...prices) : null;
}

/** One badge per service: known platforms first, others by name. */
function includedServices(offers: readonly Offer[]): { name: string; color: string | null }[] {
  const services = new Map<string, string | null>();
  const included = offers.filter(isIncluded);
  for (const { platform } of included) {
    if (platform) services.set(getPlatform(platform).label, getPlatform(platform).color);
  }
  for (const { platform, providerName } of included) {
    if (!platform) services.set(providerName, null);
  }
  return [...services].slice(0, 4).map(([name, color]) => ({ name, color }));
}

export function RecommendationCard({ item }: { item: Recommendation }) {
  const services = includedServices(item.offers);
  const rent = lowestPrice(item.offers, "rent");
  const buy = lowestPrice(item.offers, "buy");
  const prices = [rent !== null && `Rent ~${formatPrice(rent)}`, buy !== null && `Buy ~${formatPrice(buy)}`].filter(Boolean);

  return (
    <article className="flex h-full gap-4 rounded-2xl border border-line bg-surface p-3 transition-colors hover:border-muted/50 sm:flex-col sm:gap-0 sm:overflow-hidden sm:p-0">
      <div className="relative aspect-2/3 w-24 shrink-0 self-start overflow-hidden rounded-lg sm:w-full sm:rounded-none">
        <Poster title={item.title} url={item.posterUrl} sizes="(min-width: 1280px) 240px, (min-width: 768px) 33vw, (min-width: 640px) 50vw, 96px" />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2.5 sm:p-4">
        <div>
          <h2 className="text-lg leading-tight font-semibold tracking-tight">{item.title}</h2>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted">
            <span className="rounded border border-line bg-raised px-1.5 py-px text-xs font-medium text-ink/90">
              {typeLabel(item.type)}
            </span>
            {item.year && <span>{item.year}</span>}
            {item.rating !== null && (
              <span className="inline-flex items-center gap-1 text-ink">
                <Star className="size-3.5 fill-cue text-cue" aria-hidden="true" />
                <span className="sr-only">Rated</span>
                {item.rating.toFixed(1)}
              </span>
            )}
          </p>
        </div>

        <p className="text-sm leading-relaxed text-pretty text-ink/90">{item.reason}</p>

        {item.overview && (
          <details className="text-sm text-muted">
            <summary className="w-fit hover:text-ink">What’s it about?</summary>
            <p className="mt-1.5 leading-relaxed">{item.overview}</p>
          </details>
        )}

        <div className="mt-auto space-y-2 pt-1">
          {services.length > 0 && (
            <ul aria-label="Included with" className="flex flex-wrap gap-1.5">
              {services.map(({ name, color }) => (
                <li key={name} className="inline-flex items-center gap-1.5 rounded-md bg-raised px-2 py-1 text-xs font-medium">
                  {color && <span className="size-1.5 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />}
                  {name}
                </li>
              ))}
            </ul>
          )}
          {prices.length > 0 && <p className="text-xs text-muted">{prices.join(", ")} (est.)</p>}
          {item.offers.length === 0 && <p className="text-xs text-muted">No streaming info for your region yet</p>}
          {item.watchUrl && (
            <a
              href={item.watchUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-cue hover:underline"
            >
              Where to watch
              <span className="sr-only">{item.title} (opens in a new tab)</span>
              <ExternalLink className="size-3" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}
