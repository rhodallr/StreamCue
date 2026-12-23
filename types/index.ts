export type MediaType = "movie" | "tv";

export type Genre =
  | "Action"
  | "Adventure"
  | "Animation"
  | "Comedy"
  | "Crime"
  | "Documentary"
  | "Drama"
  | "Family"
  | "Fantasy"
  | "Horror"
  | "Mystery"
  | "Romance"
  | "Sci-Fi"
  | "Thriller";

export type PlatformId =
  | "netflix"
  | "prime"
  | "disney"
  | "apple"
  | "hulu"
  | "max"
  | "paramount"
  | "peacock"
  | "now"
  | "iplayer"
  | "channel4"
  | "itvx";

export type MoodId =
  | "cozy"
  | "mind-bending"
  | "fast-paced"
  | "slow-burn"
  | "dark-comedy"
  | "true-story"
  | "visual-masterpiece"
  | "weekend-binge"
  | "feel-good"
  | "edge-of-seat";

/** `free` covers free and ad-supported services. */
export type OfferType = "subscription" | "free" | "rent" | "buy";

export interface Offer {
  type: OfferType;
  /** Null when the provider isn't one of the platforms we filter by. */
  platform: PlatformId | null;
  providerName: string;
  /** Typical price in the region's currency. TMDB has no prices, so this is always an estimate. */
  estimatedPrice: number | null;
}

/** The minimum needed to identify a title. */
export interface TitleRef {
  title: string;
  year: number | null;
  type: MediaType;
}

export interface TitleSummary extends TitleRef {
  id: string;
  posterUrl: string | null;
}

export interface TitleDetails extends TitleSummary {
  overview: string;
  genres: Genre[];
  /** Out of 10. */
  rating: number | null;
  offers: Offer[];
  /** Page listing where to watch, when known. */
  watchUrl: string | null;
}

export interface Recommendation extends TitleDetails {
  reason: string;
}

export interface TasteSelection {
  titles: TitleRef[];
  moods: MoodId[];
  vibe: string;
}

export type AvailabilityFilter = "all" | "included" | "paid";
export type FormatFilter = "all" | MediaType;

export interface Filters {
  platforms: PlatformId[];
  availability: AvailabilityFilter;
  minPrice: number;
  maxPrice: number;
  format: FormatFilter;
  genres: Genre[];
}

export interface SearchResponse {
  results: TitleSummary[];
  source: "tmdb" | "wikipedia" | "sample";
}

export interface RecommendResponse {
  recommendations: Recommendation[];
  /** Who chose the titles and wrote the reasons. */
  picks: "openai" | "tmdb" | "sample";
  /** Where posters, ratings and availability came from. */
  metadata: "tmdb" | "sample";
}
