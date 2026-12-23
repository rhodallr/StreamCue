import type { Filters, Offer, TitleDetails } from "@/types";
import { PRICE_CEILING } from "@/lib/constants";

export function isIncluded(offer: Offer): boolean {
  return offer.type === "subscription" || offer.type === "free";
}

function offerMatches(offer: Offer, filters: Filters): boolean {
  if (filters.platforms.length > 0) {
    if (offer.platform === null || !filters.platforms.includes(offer.platform)) return false;
  }
  if (filters.availability === "all") return true;
  if (filters.availability === "included") return isIncluded(offer);
  if (isIncluded(offer)) return false;

  const { minPrice, maxPrice } = filters;
  if (offer.estimatedPrice === null) return minPrice === 0 && maxPrice === PRICE_CEILING;
  // The top of the slider means "and above".
  return offer.estimatedPrice >= minPrice && (maxPrice === PRICE_CEILING || offer.estimatedPrice <= maxPrice);
}

export function matchesFilters(title: TitleDetails, filters: Filters): boolean {
  if (filters.format !== "all" && title.type !== filters.format) return false;
  if (filters.genres.length > 0 && !filters.genres.some((genre) => title.genres.includes(genre))) return false;
  // Platform, availability and price must all hold for the same offer.
  const filtersOffers = filters.platforms.length > 0 || filters.availability !== "all";
  return !filtersOffers || title.offers.some((offer) => offerMatches(offer, filters));
}

export function countActiveFilters(filters: Filters): number {
  return (
    filters.platforms.length +
    filters.genres.length +
    (filters.availability === "all" ? 0 : 1) +
    (filters.format === "all" ? 0 : 1)
  );
}
