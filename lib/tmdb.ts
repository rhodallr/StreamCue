import "server-only";

import type { Filters, Genre, MediaType, Offer, OfferType, PlatformId, TitleDetails, TitleRef, TitleSummary } from "@/types";
import { REGION } from "@/lib/region";
import { isSameTitle } from "@/lib/titles";

const API_URL = "https://api.themoviedb.org/3";
const IMAGE_URL = "https://image.tmdb.org/t/p";
const HOUR = 60 * 60;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

const GENRE_IDS: Record<MediaType, Partial<Record<Genre, number>>> = {
  movie: {
    Action: 28, Adventure: 12, Animation: 16, Comedy: 35, Crime: 80, Documentary: 99, Drama: 18,
    Family: 10751, Fantasy: 14, Horror: 27, Mystery: 9648, Romance: 10749, "Sci-Fi": 878, Thriller: 53,
  },
  tv: {
    Action: 10759, Adventure: 10759, Animation: 16, Comedy: 35, Crime: 80, Documentary: 99, Drama: 18,
    Family: 10751, Fantasy: 10765, Mystery: 9648, "Sci-Fi": 10765,
  },
};

interface TmdbListItem {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  vote_count?: number;
}

interface TmdbList {
  results?: TmdbListItem[];
}

interface TmdbProvider {
  provider_name: string;
}

type TmdbOfferKind = "flatrate" | "free" | "ads" | "rent" | "buy";

interface TmdbDetails extends TmdbListItem {
  imdb_id?: string | null;
  external_ids?: { imdb_id?: string | null; wikidata_id?: string | null };
  runtime?: number | null;
  number_of_seasons?: number;
  number_of_episodes?: number;
  episode_run_time?: number[];
  last_episode_to_air?: { runtime?: number | null } | null;
  "season/1"?: { episodes?: { runtime?: number | null }[] };
  genres?: { id: number }[];
  vote_average?: number;
  "watch/providers"?: {
    results?: Record<string, { link?: string } & Partial<Record<TmdbOfferKind, TmdbProvider[]>>>;
  };
}

export interface TmdbMatch extends TitleSummary {
  tmdbId: number;
  /** How many people have rated it, which is a fair measure of how well known it is. */
  votes: number;
  released: boolean;
}

export function hasTmdbKey(): boolean {
  return Boolean(process.env.TMDB_API_KEY?.trim());
}

async function tmdb<T>(path: string, params: Record<string, string>, revalidate: number): Promise<T> {
  const key = process.env.TMDB_API_KEY?.trim();
  if (!key) throw new Error("TMDB_API_KEY is not set");

  const url = new URL(`${API_URL}${path}`);
  url.search = new URLSearchParams({ language: REGION.locale, ...params }).toString();
  const headers: Record<string, string> = { accept: "application/json" };
  // Read access tokens are JWTs and go in a header; classic API keys go in the query string.
  if (key.startsWith("eyJ")) headers.authorization = `Bearer ${key}`;
  else url.searchParams.set("api_key", key);

  const response = await fetch(url, {
    headers,
    next: { revalidate },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`TMDB responded ${response.status} for ${path}`);
  return (await response.json()) as T;
}

function toMatch(item: TmdbListItem, type: MediaType): TmdbMatch | null {
  const title = item.title ?? item.name;
  if (!title) return null;
  const date = item.release_date ?? item.first_air_date ?? "";
  const year = Number(date.slice(0, 4));
  return {
    id: `tmdb-${type}-${item.id}`,
    tmdbId: item.id,
    title,
    year: year || null,
    type,
    posterUrl: item.poster_path ? `${IMAGE_URL}/w500${item.poster_path}` : null,
    votes: item.vote_count ?? 0,
    released: date !== "" && date <= new Date().toISOString().slice(0, 10),
  };
}

function toMatches(list: TmdbList, type: MediaType): TmdbMatch[] {
  return (list.results ?? []).flatMap((item) => toMatch(item, type) ?? []);
}

export async function searchTmdb(query: string): Promise<TmdbMatch[]> {
  const list = await tmdb<TmdbList>("/search/multi", { query, include_adult: "false" }, HOUR);
  return (list.results ?? []).flatMap((item) =>
    item.media_type === "movie" || item.media_type === "tv" ? (toMatch(item, item.media_type) ?? []) : [],
  );
}

/** Finds the TMDB entry for a title, or null rather than guessing at a near miss. */
export async function findOnTmdb(ref: TitleRef): Promise<TmdbMatch | null> {
  const list = await tmdb<TmdbList>(`/search/${ref.type}`, { query: ref.title, include_adult: "false" }, DAY);
  for (const item of list.results ?? []) {
    const match = toMatch(item, ref.type);
    if (!match) continue;
    const original = item.original_title ?? item.original_name ?? match.title;
    if (isSameTitle(match, ref) || isSameTitle({ ...match, title: original }, ref)) return match;
  }
  return null;
}

const PLATFORM_PATTERNS: readonly [RegExp, PlatformId][] = [
  [/^netflix/i, "netflix"],
  [/^amazon (prime )?video|^prime video/i, "prime"],
  [/^disney/i, "disney"],
  [/^apple tv|^itunes/i, "apple"],
  [/^hulu/i, "hulu"],
  [/^(hbo )?max\b/i, "max"],
  [/^paramount/i, "paramount"],
  [/^peacock/i, "peacock"],
  [/^now( tv)?\b/i, "now"],
  [/^bbc iplayer/i, "iplayer"],
  [/^channel 4/i, "channel4"],
  [/^itvx/i, "itvx"],
];

/** Add-on channels need a second subscription, so they'd be misleading as "included". */
const ADD_ON_CHANNEL = /\bchannel$/i;

const OFFER_KINDS: readonly [TmdbOfferKind, OfferType][] = [
  ["flatrate", "subscription"],
  ["free", "free"],
  ["ads", "free"],
  ["rent", "rent"],
  ["buy", "buy"],
];

function toOffers(details: TmdbDetails): Offer[] {
  const region = details["watch/providers"]?.results?.[REGION.code];
  const offers: Offer[] = [];
  for (const [kind, type] of OFFER_KINDS) {
    for (const { provider_name: providerName } of region?.[kind] ?? []) {
      if (ADD_ON_CHANNEL.test(providerName)) continue;
      const platform = findPlatform(providerName);
      const isDuplicate = offers.some(
        (offer) => offer.type === type && (platform ? offer.platform === platform : offer.providerName === providerName),
      );
      if (isDuplicate) continue;
      offers.push({
        type,
        platform,
        providerName,
        estimatedPrice: type === "rent" || type === "buy" ? REGION.typicalPrice[type] : null,
      });
    }
  }
  return offers;
}

function toGenres(details: TmdbDetails, type: MediaType): Genre[] {
  const ids = new Set((details.genres ?? []).map((genre) => genre.id));
  return (Object.entries(GENRE_IDS[type]) as [Genre, number][])
    .filter(([, id]) => ids.has(id))
    .map(([genre]) => genre);
}

/** TMDB has no total for a series, so this multiplies a typical episode by the number of episodes. */
function toRuntime(details: TmdbDetails, type: MediaType): number | null {
  if (type === "movie") return details.runtime || null;
  const firstSeason = (details["season/1"]?.episodes ?? []).flatMap(({ runtime }) => runtime || []);
  // A finale can run far longer than the rest, so the latest episode is the last resort.
  const lengths = [firstSeason, details.episode_run_time ?? [], [details.last_episode_to_air?.runtime ?? 0]]
    .map((list) => list.filter((minutes) => minutes > 0))
    .find((list) => list.length > 0);
  if (!lengths || !details.number_of_episodes) return null;
  const average = lengths.reduce((sum, minutes) => sum + minutes, 0) / lengths.length;
  return Math.round(average * details.number_of_episodes);
}

export async function getTmdbDetails(match: Pick<TmdbMatch, "tmdbId" | "type">): Promise<TitleDetails | null> {
  const details = await tmdb<TmdbDetails>(
    `/${match.type}/${match.tmdbId}`,
    { append_to_response: `watch/providers,external_ids${match.type === "tv" ? ",season/1" : ""}` },
    6 * HOUR,
  );
  const summary = toMatch(details, match.type);
  if (!summary) return null;
  const { id, title, year, type, posterUrl } = summary;
  return {
    id, title, year, type, posterUrl,
    imdbId: details.imdb_id || details.external_ids?.imdb_id || null,
    wikidataId: details.external_ids?.wikidata_id || null,
    runtime: toRuntime(details, type),
    seasons: details.number_of_seasons || null,
    episodes: details.number_of_episodes || null,
    genres: toGenres(details, type),
    rating: details.vote_count && details.vote_average ? Math.round(details.vote_average * 10) / 10 : null,
    offers: toOffers(details),
    watchUrl: details["watch/providers"]?.results?.[REGION.code]?.link ?? null,
  };
}

export async function getRelated(match: TmdbMatch, page: number): Promise<TmdbMatch[]> {
  const list = await tmdb<TmdbList>(`/${match.type}/${match.tmdbId}/recommendations`, { page: String(page) }, DAY);
  return toMatches(list, match.type);
}

const MONETIZATION: Record<Filters["availability"], string | null> = {
  all: null,
  included: "flatrate|free|ads",
  paid: "rent|buy",
};

function findPlatform(providerName: string): PlatformId | null {
  if (ADD_ON_CHANNEL.test(providerName)) return null;
  return PLATFORM_PATTERNS.find(([pattern]) => pattern.test(providerName))?.[1] ?? null;
}

/** TMDB filters by its own provider ids, which differ between countries. */
async function getProviderIds(type: MediaType, platforms: readonly PlatformId[]): Promise<number[]> {
  const list = await tmdb<{ results?: { provider_id: number; provider_name: string }[] }>(
    `/watch/providers/${type}`,
    { watch_region: REGION.code },
    WEEK,
  );
  return (list.results ?? []).flatMap(({ provider_id, provider_name }) => {
    const platform = findPlatform(provider_name);
    return platform && platforms.includes(platform) ? [provider_id] : [];
  });
}

export async function discover(
  type: MediaType,
  genres: readonly Genre[],
  { platforms, availability }: Pick<Filters, "platforms" | "availability">,
  page: number,
): Promise<TmdbMatch[]> {
  const genreIds = genres.flatMap((genre) => GENRE_IDS[type][genre] ?? []);
  // Asking for a genre TMDB doesn't have for this format shouldn't return everything.
  if (genres.length > 0 && genreIds.length === 0) return [];

  const providerIds = platforms.length > 0 ? await getProviderIds(type, platforms) : [];
  if (platforms.length > 0 && providerIds.length === 0) return [];

  const monetization = MONETIZATION[availability];
  const list = await tmdb<TmdbList>(
    `/discover/${type}`,
    {
      sort_by: "vote_average.desc",
      "vote_count.gte": type === "movie" ? "1000" : "300",
      include_adult: "false",
      page: String(page),
      ...(genreIds.length > 0 && { with_genres: [...new Set(genreIds)].join("|") }),
      ...(providerIds.length > 0 && { with_watch_providers: providerIds.join("|") }),
      ...(monetization && { with_watch_monetization_types: monetization }),
      ...((providerIds.length > 0 || monetization) && { watch_region: REGION.code }),
    },
    DAY,
  );
  return toMatches(list, type);
}

/** The most-rated titles, 20 to a page. */
export async function getPopular(type: MediaType, page: number): Promise<TmdbMatch[]> {
  const list = await tmdb<TmdbList>(
    `/discover/${type}`,
    { sort_by: "vote_count.desc", include_adult: "false", page: String(page) },
    WEEK,
  );
  return toMatches(list, type);
}
