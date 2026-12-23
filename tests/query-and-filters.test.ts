import { describe, expect, it } from "vitest";
import type { Filters, Offer, TasteSelection, TitleDetails } from "@/types";
import { matchesFilters } from "@/lib/filters";
import { DEFAULT_FILTERS, parseFilters, parseSelection, resultsQuery } from "@/lib/query";
import { isSameTitle } from "@/lib/titles";

const selection: TasteSelection = {
  titles: [
    { title: "Shōgun", year: 2024, type: "tv" },
    { title: "What's Up, Doc? & Co ~ 100%", year: null, type: "movie" },
  ],
  moods: ["cozy", "slow-burn"],
  vibe: "rainy, small town & quiet",
};

const filters: Filters = {
  platforms: ["netflix", "max"],
  availability: "paid",
  minPrice: 2,
  maxPrice: 12,
  format: "tv",
  genres: ["Drama", "Sci-Fi"],
};

function titleWith(offers: Partial<Offer>[]): TitleDetails {
  return {
    id: "x", title: "X", year: 2020, type: "movie", posterUrl: null, imdbId: null, genres: ["Drama"],
    rating: null, watchUrl: null, wikidataId: null, runtime: null, seasons: null, episodes: null,
    offers: offers.map((offer) => ({
      type: "subscription", platform: "netflix", providerName: "Netflix", estimatedPrice: null, ...offer,
    })),
  };
}

describe("results URL", () => {
  it("round-trips a selection and its filters", () => {
    const params = new URLSearchParams(resultsQuery(selection, filters));
    expect(parseSelection(params)).toEqual(selection);
    expect(parseFilters(params)).toEqual(filters);
  });

  it("ignores values it doesn't recognise", () => {
    const params = new URLSearchParams("t=book~2020~X&t=movie~&moods=cozy,nope&platforms=vhs&min=abc&max=999&format=vinyl");
    expect(parseSelection(params)).toEqual({ titles: [], moods: ["cozy"], vibe: "" });
    expect(parseFilters(params)).toEqual(DEFAULT_FILTERS);
  });
});

describe("isSameTitle", () => {
  it("tolerates accents, punctuation and a one-year difference, but not a remake", () => {
    const dune = { title: "Dune", year: 2021, type: "movie" } as const;
    expect(isSameTitle({ title: "Shogun", year: 2024, type: "tv" }, { title: "Shōgun", year: 2023, type: "tv" })).toBe(true);
    expect(isSameTitle(dune, { ...dune, year: 1984 })).toBe(false);
    expect(isSameTitle(dune, { ...dune, type: "tv" })).toBe(false);
  });
});

describe("matchesFilters", () => {
  it("needs one offer to satisfy platform and availability together", () => {
    const title = titleWith([{ platform: "netflix" }, { platform: "prime", type: "rent", estimatedPrice: 3.49 }]);
    const included = { ...DEFAULT_FILTERS, availability: "included" } as const;
    expect(matchesFilters(title, { ...included, platforms: ["netflix"] })).toBe(true);
    expect(matchesFilters(title, { ...included, platforms: ["prime"] })).toBe(false);
  });

  it("applies the price range to paid offers only", () => {
    const title = titleWith([{ platform: "prime", type: "buy", estimatedPrice: 7.99 }]);
    const paid = { ...DEFAULT_FILTERS, availability: "paid" } as const;
    expect(matchesFilters(title, { ...paid, maxPrice: 8 })).toBe(true);
    expect(matchesFilters(title, { ...paid, maxPrice: 7 })).toBe(false);
    expect(matchesFilters(title, { ...paid, minPrice: 8 })).toBe(false);
    expect(matchesFilters(title, { ...DEFAULT_FILTERS, minPrice: 8 })).toBe(true);
  });

  it("keeps titles with no known offers until an offer filter is on", () => {
    expect(matchesFilters(titleWith([]), DEFAULT_FILTERS)).toBe(true);
    expect(matchesFilters(titleWith([]), { ...DEFAULT_FILTERS, platforms: ["netflix"] })).toBe(false);
  });
});
