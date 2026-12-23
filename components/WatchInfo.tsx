import { ExternalLink } from "lucide-react";
import type { AvailabilityFilter, Offer, Recommendation } from "@/types";
import { getPlatform } from "@/lib/constants";
import { isIncluded } from "@/lib/filters";
import { formatPrice } from "@/lib/region";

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

interface WatchInfoProps {
  item: Recommendation;
  availability: AvailabilityFilter;
}

export function WatchInfo({ item, availability }: WatchInfoProps) {
  const services = includedServices(item.offers);
  // Prices are noise to someone who asked for titles their subscriptions already cover.
  const showPrices = availability !== "included";
  const rent = showPrices ? lowestPrice(item.offers, "rent") : null;
  const buy = showPrices ? lowestPrice(item.offers, "buy") : null;
  const prices = [rent !== null && `rent ~${formatPrice(rent)}`, buy !== null && `buy ~${formatPrice(buy)}`]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="space-y-2">
      {services.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted">Included with</span>
          {services.map(({ name, color }) => (
            <span key={name} className="inline-flex items-center gap-1.5 rounded-md bg-raised px-2 py-1 text-xs font-medium">
              {color && <span className="size-1.5 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />}
              {name}
            </span>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        {prices && (
          <span>
            {services.length > 0 ? "Or" : "To"} {prices} (est.)
          </span>
        )}
        {item.offers.length === 0 && <span>No streaming info for your region yet</span>}
        {item.watchUrl && (
          <a
            href={item.watchUrl}
            target="_blank"
            rel="noreferrer"
            draggable={false}
            className="inline-flex items-center gap-1 font-medium text-cue hover:underline"
          >
            Where to watch
            <span className="sr-only">{item.title} (opens in a new tab)</span>
            <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        )}
      </div>
    </div>
  );
}
