import type { Genre, MoodId, PlatformId } from "@/types";
import { REGION } from "@/lib/region";

export const BATCH_SIZE = 20;
export const MAX_TITLES = 12;
export const MAX_VIBE_LENGTH = 200;
export const MAX_EXCLUDED = 1500;
export const MAX_FEEDBACK = 30;
export const PRICE_CEILING = 20;

export const GENRES: readonly Genre[] = [
  "Action",
  "Adventure",
  "Animation",
  "Comedy",
  "Crime",
  "Documentary",
  "Drama",
  "Family",
  "Fantasy",
  "Horror",
  "Mystery",
  "Romance",
  "Sci-Fi",
  "Thriller",
];

/** `avoid` marks genres that spoil the mood, and `keywords` are TMDB themes that suit it. */
export const MOODS: readonly { id: MoodId; label: string; genres: Genre[]; avoid?: Genre[]; keywords?: string[] }[] = [
  { id: "cozy", label: "Cozy", genres: ["Comedy", "Family"], avoid: ["Crime", "Horror", "Thriller", "Action"] },
  { id: "mind-bending", label: "Mind-bending", genres: ["Sci-Fi", "Mystery"], keywords: ["time travel", "alternate reality", "dream"] },
  { id: "fast-paced", label: "Fast-paced", genres: ["Action"] },
  { id: "slow-burn", label: "Slow burn", genres: ["Drama", "Mystery"] },
  { id: "dark-comedy", label: "Dark comedy", genres: ["Comedy", "Crime"], avoid: ["Family", "Animation"], keywords: ["dark comedy"] },
  { id: "true-story", label: "True story", genres: ["Documentary"], keywords: ["based on true story", "biography"] },
  { id: "visual-masterpiece", label: "Visual masterpiece", genres: ["Adventure", "Animation"] },
  { id: "weekend-binge", label: "Weekend binge", genres: ["Drama", "Crime"] },
  { id: "feel-good", label: "Feel-good", genres: ["Comedy", "Romance"], avoid: ["Crime", "Horror", "Thriller"], keywords: ["feel good"] },
  { id: "edge-of-seat", label: "Edge of your seat", genres: ["Thriller"] },
];

interface Platform {
  id: PlatformId;
  label: string;
  /** Dot colour on badges and filters. */
  color: string;
  /** Countries where the service is worth listing. Omit for services listed everywhere. */
  regions?: string[];
}

export const PLATFORMS: readonly Platform[] = [
  { id: "netflix", label: "Netflix", color: "#e50914" },
  { id: "prime", label: "Prime Video", color: "#1a98ff" },
  { id: "disney", label: "Disney+", color: "#3fc6d8" },
  { id: "apple", label: "Apple TV+", color: "#e8e8ed" },
  { id: "hulu", label: "Hulu", color: "#1ce783" },
  { id: "max", label: "HBO Max", color: "#9a6bff" },
  { id: "paramount", label: "Paramount+", color: "#2f7bff" },
  { id: "peacock", label: "Peacock", color: "#f7c948", regions: ["US"] },
  { id: "now", label: "NOW", color: "#00d6b4", regions: ["GB", "IE"] },
  { id: "iplayer", label: "BBC iPlayer", color: "#ff4c98", regions: ["GB"] },
  { id: "channel4", label: "Channel 4", color: "#aaff89", regions: ["GB"] },
  { id: "itvx", label: "ITVX", color: "#dcf454", regions: ["GB"] },
];

export const REGION_PLATFORMS = PLATFORMS.filter(
  (platform) => !platform.regions || platform.regions.includes(REGION.code),
);

const PLATFORM_BY_ID = new Map(PLATFORMS.map((platform) => [platform.id, platform]));

export function getPlatform(id: PlatformId): Platform {
  const platform = PLATFORM_BY_ID.get(id);
  if (!platform) throw new Error(`Unknown platform: ${id}`);
  return platform;
}

const MOOD_BY_ID = new Map(MOODS.map((mood) => [mood.id, mood]));

export function getMood(id: MoodId) {
  const mood = MOOD_BY_ID.get(id);
  if (!mood) throw new Error(`Unknown mood: ${id}`);
  return mood;
}
