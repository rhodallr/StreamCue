import "server-only";

import type { Feedback, Filters, Genre, MediaType, Recommendation, TasteSelection, TitleRef } from "@/types";
import { BATCH_SIZE, getMood } from "@/lib/constants";
import { matchesFilters } from "@/lib/filters";
import { sample, shuffle } from "@/lib/random";
import { REGION } from "@/lib/region";
import { indexTitles } from "@/lib/titles";
import {
  discover, findOnTmdb, getDetailsAndKeywords, getRelated, hasGenre,
  type DiscoverQuery, type Keyword, type TmdbMatch,
} from "@/lib/tmdb";
import { findGenres, findTheme, readVibe, type Vibe } from "@/lib/vibe";

/**
 * Recommendations without AI. Several sources each suggest titles: what viewers of the picks also liked,
 * titles with the same themes, and well-rated titles in the genres, moods and vibe asked for. Every
 * suggestion is then scored against the viewer's taste, with a little chance so no two visits are the same.
 */

const MAX_SEEDS = 8;
const RECENT_SAVES = 5;
const RECENT_PASSES = 10;
/** Close matches whose own related titles are worth a look. */
const MAX_STEPPING_STONES = 6;
/** How many titles to look up in full before settling for a shorter batch. */
const MAX_LOOKUPS = 80;
/** Each round widens the search, for when strict filters leave too little. */
const ROUNDS = [1, 2, 3] as const;
const CHANCE = 0.45;
/** One slow search shouldn't hold up the rest. */
const PATIENCE_MS = 3000;
/** Share of the usual number of votes a title needs. */
const REACH = { broad: 1, niche: 0.2, rare: 0.03 } as const;

/** With this many ratings, most people have seen a title or decided against it. Series get fewer ratings. */
const FAMOUS_VOTES: Record<MediaType, number> = { movie: 6000, tv: 1500 };
/** Two in five cards are famous, so there's something to recognise and more to discover. */
const FAME_PATTERN = [false, true, false, false, true] as const;

/** Keywords about how a title was made or how it feels, which don't say what it's about. */
const NOT_A_THEME =
  /\b(?:based on|sequel|prequel|remake|reboot|stinger|director|anime|manga|miniseries|cartoon|franchise|spin-?off|3d|imax|live action|cinematic|cult|neo-noir|film)\b|^(?:admiring|amused|angry|anxious|assertive|audacious|awestruck|bold|clinical|comforting|complex|complicated|critical|cautionary|defiant|dramatic|earnest|excited|exuberant|familiar|foreboding|hilarious|hopeful|intense|intimate|joyful|joyous|playful|powerful|provocative|serious|sentimental|suspenseful|sympathetic|tense|thoughtful|urgent|whimsical|witty)$/i;

/** Useful for finding titles, but awkward to read on a card. */
const NOT_FOR_CARDS = /\b(?:period|lgbt\w*|gay|lesbian|romantic|allegory|tragedy|surreal\w*|sex\w*|nudity|love|usa|america|century|\d+s?)\b/i;

interface Seed {
  match: TmdbMatch;
  /** TMDB has no Romance, Thriller or Horror for series, so those are read from the keywords. */
  genres: Genre[];
  keywords: Keyword[];
}

interface Candidate {
  match: TmdbMatch;
  /** Total from every source that suggested it. */
  support: number;
  /** Picks whose viewers also liked it. */
  because: Set<string>;
  moods: Set<string>;
  vibe: Set<string>;
}

type Origin = Partial<{ because: string; mood: string; vibe: string }>;

interface Lane extends Origin {
  query: Omit<DiscoverQuery, "minVotes">;
  weight: number;
  /** Themes have fewer titles than genres, so they accept less well-known ones. */
  reach?: keyof typeof REACH;
  /** Looks at fewer pages. */
  brief?: boolean;
}

async function orNull<T>(promise: Promise<T>, patience = 8000): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), patience);
  });
  try {
    return await Promise.race([promise, limit]);
  } catch (error) {
    console.error("[recommend] TMDB lookup failed:", error instanceof Error ? error.message : error);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function pairs<T>(items: readonly T[]): [T, T][] {
  return items.flatMap((item, index) => items.slice(index + 1).map((other): [T, T] => [item, other]));
}

const isPresent = <T>(value: T | null): value is T => value !== null;

async function findSeeds(titles: readonly TitleRef[]): Promise<Seed[]> {
  const seeds = await Promise.all(
    titles.map(async (title) => {
      const match = await findOnTmdb(title);
      if (!match) return null;
      const details = await orNull(getDetailsAndKeywords(match));
      const keywords = (details?.keywords ?? []).filter(({ name }) => !NOT_A_THEME.test(name));
      const implied = findGenres(keywords.map(({ name }) => name).join(" ; ")).filter((genre) => !hasGenre(match.type, genre));
      return { match, genres: [...match.genres, ...implied], keywords };
    }),
  );
  return seeds.filter(isPresent);
}

/** How strongly each genre features in what the viewer likes. */
function weighGenres(liked: readonly Pick<Seed, "genres">[], passed: readonly TmdbMatch[], wanted: readonly Genre[]): Map<Genre, number> {
  const taste = new Map<Genre, number>();
  const add = (genres: readonly Genre[], weight: number) => {
    for (const genre of genres) taste.set(genre, (taste.get(genre) ?? 0) + weight / genres.length);
  };
  for (const { genres } of liked) add(genres, 1);
  for (const { genres } of passed) add(genres, -0.25);
  for (const genre of wanted) add([genre], 1);
  return taste;
}

function similarity(genres: readonly Genre[], taste: ReadonlyMap<Genre, number>): number {
  const length = Math.hypot(...taste.values());
  if (length === 0 || genres.length === 0) return 0;
  return genres.reduce((sum, genre) => sum + (taste.get(genre) ?? 0), 0) / (length * Math.sqrt(genres.length));
}

/** Pulls scores with few votes towards the middle, so an obscure 10 doesn't beat a well-loved 8. */
function quality({ score, votes }: TmdbMatch): number {
  const settled = ((score ?? 0) * votes + 6.3 * 300) / (votes + 300);
  return Math.min(1, Math.max(-1, (settled - 6.3) / 2));
}

const isFamous = ({ votes, type }: TmdbMatch) => votes >= FAMOUS_VOTES[type];

/** Lesser-known titles have to be good to be worth a card. Series score higher than films on TMDB. */
function isBelowPar(match: TmdbMatch): boolean {
  const bar = (match.type === "movie" ? 6.7 : 7.2) + (isFamous(match) ? 0 : 0.2);
  return (match.score ?? 0) < bar || match.votes < 40;
}

/** Alternates famous and lesser-known titles, starting with a lesser-known one. */
function mixByFame<T>(items: readonly T[], getMatch: (item: T) => TmdbMatch): T[] {
  const famous = items.filter((item) => isFamous(getMatch(item)));
  const others = items.filter((item) => !isFamous(getMatch(item)));
  const mixed: T[] = [];
  while (famous.length + others.length > 0) {
    const [first, second] = FAME_PATTERN[mixed.length % FAME_PATTERN.length] ? [famous, others] : [others, famous];
    mixed.push(...(first.length > 0 ? first : second).splice(0, 1));
  }
  return mixed;
}

/** The searches worth making for this viewer in one format. */
function planLanes(
  type: MediaType,
  taste: ReadonlyMap<Genre, number>,
  seeds: readonly Seed[],
  moods: readonly ReturnType<typeof getMood>[],
  moodThemes: ReadonlyMap<string, number[]>,
  { themes }: Vibe,
  filters: Filters,
  round: number,
): Lane[] {
  const top = [...taste]
    .filter(([genre, weight]) => weight > 0 && hasGenre(type, genre))
    .sort((a, b) => b[1] - a[1])
    .map(([genre]) => genre);
  const wanted = filters.genres.filter((genre) => hasGenre(type, genre));
  if (filters.genres.length > 0 && wanted.length === 0) return [];

  const lanes: Lane[] = [];
  for (const { name, ids } of themes) lanes.push({ query: { type, keywords: ids }, weight: 1.1, reach: "niche", vibe: name });
  for (const [one, other] of pairs(themes)) {
    // Titles with both themes are the best answer, and too rare to come across by chance.
    for (const first of one.ids.slice(0, 2)) {
      for (const second of other.ids.slice(0, 2)) {
        lanes.push({ query: { type, keywords: [first, second], everyKeyword: true }, weight: 2.2, reach: "rare", vibe: `${one.name} and ${other.name}` });
      }
    }
  }
  // Searched one by one, so a title that shares several themes outranks one that shares a single vague one.
  for (const { keywords } of sample(seeds, 2)) {
    for (const { id } of sample(keywords, 4)) lanes.push({ query: { type, keywords: [id] }, weight: 0.3, reach: "niche", brief: true });
  }
  for (const mood of moods) {
    lanes.push({ query: { type, genres: mood.genres }, weight: 0.7, mood: mood.label });
    const keywords = moodThemes.get(mood.id) ?? [];
    if (keywords.length > 0) lanes.push({ query: { type, keywords }, weight: 0.9, reach: "niche", mood: mood.label });
  }
  if (wanted.length > 0) {
    const partner = top.find((genre) => !wanted.includes(genre));
    if (partner) for (const genre of wanted.slice(0, 3)) lanes.push({ query: { type, genres: [genre, partner], everyGenre: true }, weight: 0.5 });
    lanes.push({ query: { type, genres: wanted }, weight: 0.3 });
  } else {
    const [first, second, third] = top;
    for (const pair of [[first, second], [first, third], [second, third]]) {
      const genres = pair.filter((genre) => genre !== undefined);
      if (genres.length === 2) lanes.push({ query: { type, genres, everyGenre: true }, weight: 0.4 });
    }
    if (first && (!second || round > 1)) lanes.push({ query: { type, genres: top.slice(0, 2) }, weight: 0.1 });
  }
  // With nothing to go on, or nothing left, any well-loved title is better than an empty page.
  if (lanes.length === 0 || round === ROUNDS.length) lanes.push({ query: { type, genres: wanted }, weight: 0.1 });
  return lanes;
}

/** Always the best page, plus a couple from further down that change from visit to visit. */
async function searchLane({ query, reach = "broad", brief }: Lane, filters: Filters, shown: number, round: number): Promise<TmdbMatch[]> {
  const usual = query.type === "movie" ? 800 : 200;
  const minVotes = Math.round((usual * REACH[reach]) / round ** 2);
  const search = (page: number) => orNull(discover({ ...query, minVotes }, filters, page), PATIENCE_MS);
  const first = await search(1);
  if (!first) return [];
  const depth = Math.min(first.totalPages, 4 * round + Math.ceil(shown / 40), 500);
  const deeper = sample(Array.from({ length: Math.max(0, depth - 1) }, (_, index) => index + 2), brief ? 1 : 2 * round);
  const pages = await Promise.all(deeper.map(search));
  return [first, ...pages].flatMap((page) => page?.matches ?? []);
}

/** Picks the best first, but marks down more of the same so one pick or genre doesn't fill the batch. */
function arrange(scored: readonly { candidate: Candidate; score: number }[], count: number): Candidate[] {
  const remaining = [...scored].sort((a, b) => b.score - a.score).slice(0, count * 4);
  const used = new Map<string, number>();
  const traits = ({ match, because, moods }: Candidate) => [
    ...[...because].map((title) => ({ name: `because:${title}`, cost: 0.07 })),
    ...[...moods].map((mood) => ({ name: `mood:${mood}`, cost: 0.05 })),
    { name: `genres:${match.genres.slice(0, 2).join()}`, cost: 0.12 },
    { name: `type:${match.type}`, cost: 0.02 },
  ];
  const chosen: Candidate[] = [];
  while (chosen.length < count && remaining.length > 0) {
    let best = 0;
    let bestScore = -Infinity;
    remaining.forEach(({ candidate, score }, index) => {
      const cost = traits(candidate).reduce((sum, trait) => sum + (used.get(trait.name) ?? 0) * trait.cost, 0);
      if (score - cost > bestScore) [best, bestScore] = [index, score - cost];
    });
    const [picked] = remaining.splice(best, 1);
    if (!picked) break;
    for (const { name } of traits(picked.candidate)) used.set(name, (used.get(name) ?? 0) + 1);
    chosen.push(picked.candidate);
  }
  return chosen;
}

const joinWords = (words: readonly string[]) => words.slice(0, 2).join(" and ");

function explain(
  { match, because, moods, vibe }: Candidate,
  genres: readonly Genre[],
  keywords: readonly Keyword[],
  seeds: readonly Seed[],
  wantedMoods: TasteSelection["moods"],
): string {
  const kind = `${joinWords(genres).toLowerCase()} ${match.type === "movie" ? "film" : "series"}`.trim();
  const aKind = `${/^[aeiou]/.test(kind) ? "An" : "A"} ${kind}`;
  if (vibe.size > 0) {
    const [combined] = [...vibe].filter((name) => name.includes(" and "));
    return `${aKind} that fits “${combined ?? joinWords([...vibe])}”.`;
  }
  if (because.size > 1) return `Viewers who liked ${joinWords([...because])} also rate this ${kind}.`;

  const ids = new Set(keywords.map(({ id }) => id));
  const closest = seeds
    .map((seed) => ({
      title: seed.match.title,
      themes: seed.keywords.filter(({ id, name }) => ids.has(id) && !NOT_FOR_CARDS.test(name)).map(({ name }) => name.replace(/,.*/, "")),
      genres: seed.genres.filter((genre) => genres.includes(genre)),
    }))
    // Name the pick that led here where there is one.
    .sort((a, b) => Number(because.has(b.title)) - Number(because.has(a.title)) || b.themes.length - a.themes.length || b.genres.length - a.genres.length)[0];
  if (closest && closest.themes.length > 0) {
    return `This ${kind} shares ${joinWords(closest.themes)} ${closest.themes.length > 1 ? "themes" : "as a theme"} with ${closest.title}.`;
  }
  const [liked] = because;
  if (liked) return `Viewers who liked ${liked} also rate this ${kind}.`;
  const suited = wantedMoods.map(getMood).find((entry) => entry.genres.some((genre) => genres.includes(genre)));
  const mood = [...moods][0] ?? suited?.label;
  if (mood) return `A well-rated ${kind} for a ${mood.toLowerCase()} mood.`;
  if (closest && closest.genres.length > 1) return `A well-rated ${kind} in the same vein as ${closest.title}.`;
  return `A well-rated ${kind} worth an evening.`;
}

export async function recommendFromTmdb(
  selection: TasteSelection,
  exclude: readonly TitleRef[],
  feedback: Feedback,
  filters: Filters,
): Promise<Recommendation[]> {
  // Recent saves count as extra picks, so the suggestions follow what the viewer responds to.
  const liked = [...sample(selection.titles, MAX_SEEDS), ...feedback.saved.slice(-RECENT_SAVES)].slice(0, MAX_SEEDS + 2);
  const moods = selection.moods.map(getMood);
  const [seeds, passed, vibe, moodThemes] = await Promise.all([
    findSeeds(liked),
    Promise.all(feedback.passed.slice(-RECENT_PASSES).map((title) => orNull(findOnTmdb(title)))),
    readVibe(selection.vibe),
    Promise.all(moods.map(async (mood) => [mood.id, (await Promise.all((mood.keywords ?? []).map(findTheme))).flatMap(({ ids }) => ids)] as const)),
  ]);

  const taste = weighGenres(seeds, passed.filter(isPresent), [...moods.flatMap((mood) => mood.genres), ...vibe.genres]);
  const avoid = new Set(moods.flatMap((mood) => mood.avoid ?? []));
  const languages = new Set(seeds.length > 0 ? seeds.map(({ match }) => match.language) : [REGION.locale.slice(0, 2)]);
  const formatShare = (type: MediaType) => seeds.filter(({ match }) => match.type === type).length / Math.max(1, seeds.length);

  const isSeen = indexTitles([...selection.titles, ...exclude]);
  const candidates = new Map<string, Candidate>();
  function suggest(match: TmdbMatch, support: number, { because, mood, vibe: theme }: Origin) {
    if (!match.released || isSeen(match)) return;
    if (filters.format !== "all" && match.type !== filters.format) return;
    if (filters.genres.length > 0 && !filters.genres.some((genre) => match.genres.includes(genre))) return;
    const candidate = candidates.get(match.id) ?? { match, support: 0, because: new Set(), moods: new Set(), vibe: new Set() };
    candidate.support += support;
    if (because) candidate.because.add(because);
    if (mood) candidate.moods.add(mood);
    if (theme) candidate.vibe.add(theme);
    candidates.set(match.id, candidate);
  }
  const suggestList = (matches: readonly TmdbMatch[], weight: number, because: string) =>
    matches.forEach((match, index) => suggest(match, weight * (1 - (0.5 * index) / matches.length), { because }));

  const score = ({ match, support }: Candidate) =>
    Math.min(support, 2.2) +
    similarity(match.genres, taste) * 1.1 +
    quality(match) * 0.5 +
    (languages.has(match.language) ? 0.3 : 0) +
    (filters.format === "all" ? formatShare(match.type) * 0.25 : 0) -
    match.genres.filter((genre) => avoid.has(genre)).length * 0.5 -
    (isBelowPar(match) ? 0.9 : 0);

  async function followSeeds() {
    await Promise.all(
      seeds.map(async ({ match }) => {
        const pages = await Promise.all([1, 2].map((page) => orNull(getRelated(match, page), PATIENCE_MS)));
        suggestList(pages.flatMap((page) => page ?? []), 1, match.title);
      }),
    );
    // What viewers of the closest matches liked leads further than the picks alone.
    const stones = arrange([...candidates.values()].map((candidate) => ({ candidate, score: score(candidate) + Math.random() })), MAX_STEPPING_STONES);
    await Promise.all(
      stones.map(async ({ match, because }) => {
        const [origin] = because;
        if (origin) suggestList((await orNull(getRelated(match, 1), PATIENCE_MS)) ?? [], 0.5, origin);
      }),
    );
  }

  const found: { match: TmdbMatch; item: Recommendation }[] = [];
  const checked = new Set<string>();
  const types = (["movie", "tv"] as const).filter((type) => filters.format === "all" || filters.format === type);
  for (const round of ROUNDS) {
    const lanes = types.flatMap((type) => planLanes(type, taste, seeds, moods, new Map(moodThemes), vibe, filters, round));
    await Promise.all([
      round === 1 ? followSeeds() : null,
      ...lanes.map(async (lane) => {
        for (const match of await searchLane(lane, filters, exclude.length, round)) suggest(match, lane.weight, lane);
      }),
    ]);

    const fresh = [...candidates.values()].filter(({ match }) => !checked.has(match.id));
    const scored = fresh.map((candidate) => ({ candidate, score: score(candidate) + Math.random() * CHANCE }));
    const best = [true, false].flatMap((famous) => arrange(scored.filter(({ candidate }) => isFamous(candidate.match) === famous), MAX_LOOKUPS));
    const queue = mixByFame(best, ({ match }) => match).slice(0, MAX_LOOKUPS);
    while (found.length < BATCH_SIZE && queue.length > 0) {
      // Only a full lookup shows where a title streams, so some won't fit and need replacing.
      const next = queue.splice(0, BATCH_SIZE - found.length);
      const looked = await Promise.all(next.map((candidate) => orNull(getDetailsAndKeywords(candidate.match), PATIENCE_MS * 1.5)));
      next.forEach((candidate, index) => {
        checked.add(candidate.match.id);
        const { details, keywords } = looked[index] ?? { details: null, keywords: [] };
        if (!details || !matchesFilters(details, filters)) return;
        found.push({ match: candidate.match, item: { ...details, reason: explain(candidate, details.genres, keywords, seeds, selection.moods) } });
      });
    }
    if (found.length >= BATCH_SIZE) break;
  }
  // Shuffled, so that starting again never opens with the same few cards.
  return mixByFame(shuffle(found), ({ match }) => match).map(({ item }) => item);
}
