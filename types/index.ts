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
  /** Used to look up IMDb and Rotten Tomatoes scores. */
  imdbId: string | null;
  /** Used to find the title's Wikipedia article. */
  wikidataId: string | null;
  /** Whole running time in minutes. For series this covers every episode and is an estimate. */
  runtime: number | null;
  /** Null for films. */
  seasons: number | null;
  episodes: number | null;
  genres: Genre[];
  /** TMDB's viewer score out of 10. */
  rating: number | null;
  offers: Offer[];
  /** Page listing where to watch, when known. */
  watchUrl: string | null;
}

export interface Recommendation extends TitleDetails {
  reason: string;
}

export interface CriticRatings {
  /** Out of 10. */
  imdb: number | null;
  /** Tomatometer percentage. */
  rottenTomatoes: number | null;
  /** What the Tomatometer covers when it isn't the whole title, such as "season 1". */
  rottenTomatoesScope: string | null;
  /** The title's own Rotten Tomatoes page, when known. */
  rottenTomatoesUrl: string | null;
}

/** What someone did with a recommendation. */
export type Decision = "saved" | "maybe" | "passed" | "watched";

/** Reactions to earlier recommendations, used to steer the next batch. */
export interface Feedback {
  saved: TitleRef[];
  passed: TitleRef[];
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
  picks: "ai" | "tmdb" | "sample";
  /** Where posters, ratings and availability came from. */
  metadata: "tmdb" | "sample";
}
