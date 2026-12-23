import type { Genre, MediaType, MoodId, Offer, PlatformId, TitleDetails } from "@/types";
import { getPlatform } from "@/lib/constants";
import { REGION } from "@/lib/region";
import { normalizeTitle } from "@/lib/titles";

export interface SampleTitle extends TitleDetails {
  moods: MoodId[];
  overview: string;
  /** Completes a "why you'll like this" sentence. */
  hook: string;
}

interface SampleInput {
  title: string;
  year: number;
  type: MediaType;
  /** TMDB image name. Titles without one get a typographic poster. */
  poster?: string;
  rating: number;
  genres: Genre[];
  moods: MoodId[];
  overview: string;
  hook: string;
  included?: PlatformId[];
  /** Added to the region's typical price, so samples span the price slider. */
  rentExtra?: number;
  buyExtra?: number;
}

/** Hulu is a US service; elsewhere its catalogue mostly sits on Disney+. */
function localize(platform: PlatformId): PlatformId {
  return platform === "hulu" && REGION.code !== "US" ? "disney" : platform;
}

function isAvailableHere(platform: PlatformId): boolean {
  const { regions } = getPlatform(platform);
  return !regions || regions.includes(REGION.code);
}

function buildOffers({ included = [], rentExtra, buyExtra }: SampleInput): Offer[] {
  const offers: Offer[] = [...new Set(included.map(localize))].filter(isAvailableHere).map((platform) => ({
    type: platform === "iplayer" || platform === "channel4" ? "free" : "subscription",
    platform,
    providerName: getPlatform(platform).label,
    estimatedPrice: null,
  }));
  const paid = [
    ["rent", rentExtra, REGION.typicalPrice.rent],
    ["buy", buyExtra, REGION.typicalPrice.buy],
  ] as const;
  for (const [type, extra, base] of paid) {
    if (extra === undefined) continue;
    for (const platform of ["prime", "apple"] as const) {
      offers.push({
        type,
        platform,
        providerName: platform === "apple" ? "Apple TV" : "Prime Video",
        estimatedPrice: base + extra,
      });
    }
  }
  return offers;
}

function sample(input: SampleInput): SampleTitle {
  const { title, year, type, poster, rating, genres, moods, overview, hook } = input;
  return {
    id: `sample-${type}-${normalizeTitle(title).replace(/ /g, "-")}`,
    title,
    year,
    type,
    rating,
    genres,
    moods,
    overview,
    hook,
    imdbId: null,
    wikidataId: null,
    runtime: null,
    seasons: null,
    episodes: null,
    posterUrl: poster ? `https://image.tmdb.org/t/p/w500/${poster}.jpg` : null,
    watchUrl: null,
    offers: buildOffers(input),
  };
}

/**
 * Used whenever TMDB_API_KEY isn't set. Titles are real; ratings, prices and
 * availability are illustrative and will drift from what services offer today.
 */
export const SAMPLE_TITLES: readonly SampleTitle[] = [
  sample({
    title: "Inception", year: 2010, type: "movie", rating: 8.4,
    poster: "oYuLEt3zVCKq57qu2F8dT7NIa6f",
    genres: ["Action", "Sci-Fi", "Adventure"], moods: ["mind-bending", "fast-paced", "visual-masterpiece"],
    overview: "A thief who steals secrets from dreams is hired to plant an idea instead.",
    hook: "a heist staged inside dreams within dreams, with an ending you'll argue about",
    included: ["netflix"], rentExtra: 0, buyExtra: 0,
  }),
  sample({
    title: "Breaking Bad", year: 2008, type: "tv", rating: 8.9,
    poster: "ztkUQFLlC19CCMYHW9o1zWhJRNq",
    genres: ["Drama", "Crime"], moods: ["slow-burn", "weekend-binge", "edge-of-seat"],
    overview: "A chemistry teacher with a terminal diagnosis starts cooking methamphetamine.",
    hook: "a patient, tightening portrait of an ordinary man talking himself into crime",
    included: ["netflix"], buyExtra: 6,
  }),
  sample({
    title: "Parasite", year: 2019, type: "movie", rating: 8.5,
    poster: "7IiTTgloJzvGI1TAYymCfbfl3vT",
    genres: ["Thriller", "Drama", "Comedy"], moods: ["dark-comedy", "slow-burn", "edge-of-seat"],
    overview: "A struggling family cons its way into a wealthy household, one job at a time.",
    hook: "a sly class satire that turns into a thriller before you notice",
    included: ["prime"], rentExtra: 0, buyExtra: 2,
  }),
  sample({
    title: "Severance", year: 2022, type: "tv", rating: 8.4,
    poster: "pPHpeI2X1qEd1CS1SeyrdhZ4qnT",
    genres: ["Drama", "Mystery", "Sci-Fi"], moods: ["mind-bending", "slow-burn", "weekend-binge"],
    overview: "Office workers have their work and home memories surgically divided.",
    hook: "an eerie office mystery that keeps changing what you think you know",
    included: ["apple"],
  }),
  sample({
    title: "Interstellar", year: 2014, type: "movie", rating: 8.4,
    poster: "gEU2QniE6E77NI6lCU6MxlNBvIx",
    genres: ["Adventure", "Drama", "Sci-Fi"], moods: ["mind-bending", "visual-masterpiece"],
    overview: "Explorers travel through a wormhole to find humanity a new home.",
    hook: "vast space adventure tied to one father's promise to his daughter",
    included: ["paramount"], rentExtra: 0, buyExtra: 2,
  }),
  sample({
    title: "The Bear", year: 2022, type: "tv", rating: 8.2,
    poster: "sHFlbKS3WLqMnp9t2ghADIJFnuQ",
    genres: ["Drama", "Comedy"], moods: ["fast-paced", "weekend-binge"],
    overview: "A fine-dining chef returns to Chicago to run his family's sandwich shop.",
    hook: "kitchen chaos at full volume, with real tenderness underneath",
    included: ["hulu"],
  }),
  sample({
    title: "Spirited Away", year: 2001, type: "movie", rating: 8.5,
    poster: "39wmItIWsg5sZMyRUHLkWBcuVCM",
    genres: ["Animation", "Family", "Fantasy"], moods: ["cozy", "visual-masterpiece"],
    overview: "A girl works in a bathhouse for spirits to free her transformed parents.",
    hook: "a hand-drawn world so detailed you could live in it",
    included: ["netflix"], buyExtra: 4,
  }),
  sample({
    title: "Succession", year: 2018, type: "tv", rating: 8.3,
    poster: "7HW47XbkNQ5fiwQFYGWdw9gs144",
    genres: ["Drama", "Comedy"], moods: ["dark-comedy", "weekend-binge"],
    overview: "Siblings fight for control of their ageing father's media empire.",
    hook: "viciously funny family warfare where every apology is a tactic",
    included: ["max", "now"], buyExtra: 8,
  }),
  sample({
    title: "Knives Out", year: 2019, type: "movie", rating: 7.8,
    poster: "pThyQovXQrw2m0s9x82twj48Jq4",
    genres: ["Comedy", "Crime", "Mystery"], moods: ["cozy", "dark-comedy"],
    overview: "A detective questions a wealthy novelist's family after his death.",
    hook: "a warm, knitwear-heavy whodunnit that plays fair with its clues",
    included: ["prime"], rentExtra: 0, buyExtra: 0,
  }),
  sample({
    title: "Stranger Things", year: 2016, type: "tv", rating: 8.6,
    poster: "49WJfeN0moxb9IPfGn8AIqMGskD",
    genres: ["Sci-Fi", "Mystery", "Drama"], moods: ["weekend-binge", "edge-of-seat"],
    overview: "A boy's disappearance leads his friends to secret experiments and another world.",
    hook: "eighties adventure with monsters, bikes and a gang worth rooting for",
    included: ["netflix"],
  }),
  sample({
    title: "Dune", year: 2021, type: "movie", rating: 7.8,
    poster: "d5NXSklXo0qyIYkgV94XAgMIckC",
    genres: ["Sci-Fi", "Adventure"], moods: ["slow-burn", "visual-masterpiece"],
    overview: "A noble heir is drawn into a war over the universe's most valuable planet.",
    hook: "monumental science fiction that lets its world breathe",
    included: ["max"], rentExtra: 0, buyExtra: 2,
  }),
  sample({
    title: "Fleabag", year: 2016, type: "tv", rating: 8.3,
    poster: "27vEYsRKa3eAniwmoccOoluEXQ1",
    genres: ["Comedy", "Drama"], moods: ["dark-comedy", "weekend-binge"],
    overview: "A sharp, grieving Londoner confides in the audience and in nobody else.",
    hook: "a confession disguised as comedy, short enough for one evening",
    included: ["prime", "iplayer"],
  }),
  sample({
    title: "Get Out", year: 2017, type: "movie", rating: 7.6,
    poster: "tFXcEccSQMf3lfhfXKSU9iRBpa3",
    genres: ["Horror", "Mystery", "Thriller"], moods: ["slow-burn", "edge-of-seat", "dark-comedy"],
    overview: "A weekend with his girlfriend's parents turns sinister for a young photographer.",
    hook: "social unease that curdles into horror, with every early detail paying off",
    rentExtra: 0, buyExtra: 0,
  }),
  sample({
    title: "Chernobyl", year: 2019, type: "tv", rating: 8.6,
    poster: "hlLXt2tOPT6RRnjiUmoxyG1LTFi",
    genres: ["Drama", "Thriller"], moods: ["true-story", "slow-burn", "edge-of-seat"],
    overview: "The 1986 nuclear disaster, and the people who worked to contain it.",
    hook: "a real disaster told with the dread of a horror film",
    included: ["max", "now"], buyExtra: 4,
  }),
  sample({
    title: "The Grand Budapest Hotel", year: 2014, type: "movie", rating: 8.0,
    poster: "eWdyYQreja6JGCzqHWXpWHDrrPo",
    genres: ["Comedy", "Drama"], moods: ["cozy", "dark-comedy", "visual-masterpiece"],
    overview: "A legendary concierge and his lobby boy are caught up in a stolen painting.",
    hook: "a storybook caper where every frame looks hand-iced",
    included: ["disney"], rentExtra: 0, buyExtra: 0,
  }),
  sample({
    title: "Arcane", year: 2021, type: "tv", rating: 8.7,
    poster: "fqldf2t8ztc9aiwn3k6mlX3tvRT",
    genres: ["Animation", "Drama", "Sci-Fi", "Action"], moods: ["visual-masterpiece", "fast-paced", "weekend-binge"],
    overview: "Two sisters end up on opposite sides of a conflict between twin cities.",
    hook: "painterly animation around a sibling story that genuinely hurts",
    included: ["netflix"],
  }),
  sample({
    title: "Spider-Man: Into the Spider-Verse", year: 2018, type: "movie", rating: 8.4,
    poster: "iiZZdoQBEYBv6id8su7ImL0oCbD",
    genres: ["Animation", "Action", "Adventure"], moods: ["fast-paced", "visual-masterpiece", "feel-good"],
    overview: "Brooklyn teenager Miles Morales meets Spider-People from other dimensions.",
    hook: "a comic book that moves, with a big-hearted hero finding his feet",
    included: ["disney"], rentExtra: 0, buyExtra: 2,
  }),
  sample({
    title: "Ted Lasso", year: 2020, type: "tv", rating: 8.4,
    poster: "5fhZdwP1DVJ0FyVH6vrFdHwpXIn",
    genres: ["Comedy", "Drama"], moods: ["cozy", "feel-good", "weekend-binge"],
    overview: "An American football coach is hired to manage an English soccer club.",
    hook: "relentless kindness, good jokes and a dressing room you'll miss",
    included: ["apple"],
  }),
  sample({
    title: "Everything Everywhere All at Once", year: 2022, type: "movie", rating: 7.8,
    poster: "w3LxiVYdWWRvEVdn5RYq6jIqkb1",
    genres: ["Action", "Adventure", "Sci-Fi", "Comedy"], moods: ["mind-bending", "fast-paced"],
    overview: "A laundromat owner must connect with her other lives to save reality.",
    hook: "multiverse mayhem that is really about a mother and daughter",
    included: ["prime"], rentExtra: 1, buyExtra: 2,
  }),
  sample({
    title: "Andor", year: 2022, type: "tv", rating: 8.3,
    poster: "59SVNwLfoMnZPPB6ukW6dlPxAdI",
    genres: ["Sci-Fi", "Action", "Drama"], moods: ["slow-burn", "edge-of-seat", "weekend-binge"],
    overview: "A thief is drawn step by step into a rebellion against the Empire.",
    hook: "a grown-up spy thriller that happens to have spaceships",
    included: ["disney"],
  }),
  sample({
    title: "Free Solo", year: 2018, type: "movie", rating: 8.0,
    poster: "v4QfYZMACODlWul9doN9RxE99ag",
    genres: ["Documentary", "Adventure"], moods: ["true-story", "edge-of-seat", "visual-masterpiece"],
    overview: "Alex Honnold prepares to climb El Capitan without a rope.",
    hook: "a real climb that's more nerve-shredding than most thrillers",
    included: ["disney"], buyExtra: 0,
  }),
  sample({
    title: "Slow Horses", year: 2022, type: "tv", rating: 8.0,
    poster: "dnpatlJrEPiDSn5fzgzvxtiSnMo",
    genres: ["Drama", "Thriller", "Crime"], moods: ["dark-comedy", "fast-paced", "weekend-binge"],
    overview: "Disgraced MI5 agents keep stumbling into cases that matter.",
    hook: "a scruffy spy series with a filthy sense of humour and brisk plots",
    included: ["apple"],
  }),
  sample({
    title: "Paddington 2", year: 2017, type: "movie", rating: 7.5,
    poster: "1OJ9vkD5xPt3skC6KguyXAgagRZ",
    genres: ["Family", "Comedy", "Adventure"], moods: ["cozy", "feel-good"],
    overview: "A bear is wrongly jailed for stealing the pop-up book he wanted to buy.",
    hook: "pure kindness and marmalade, with a gloriously silly villain",
    rentExtra: 0, buyExtra: 0,
  }),
  sample({
    title: "Dark", year: 2017, type: "tv", rating: 8.4,
    poster: "apbrbWs8M9lyOpJYU5WXrpFbk1Z",
    genres: ["Mystery", "Sci-Fi", "Drama", "Crime"], moods: ["mind-bending", "slow-burn", "weekend-binge"],
    overview: "Missing children expose a time-travel conspiracy spanning four families.",
    hook: "a time-travel puzzle that rewards keeping a family tree to hand",
    included: ["netflix"],
  }),
  sample({
    title: "Hereditary", year: 2018, type: "movie", rating: 7.3,
    poster: "4GFPuL14eXi66V96xBWY73Y9PfR",
    genres: ["Horror", "Mystery", "Thriller"], moods: ["slow-burn", "edge-of-seat"],
    overview: "After a grandmother's death, a family uncovers what she left behind.",
    hook: "grief-soaked horror that tightens until you forget to breathe",
    rentExtra: 0, buyExtra: 2,
  }),
  sample({
    title: "Our Planet", year: 2019, type: "tv", rating: 8.6,
    poster: "wRSnArnQBmeUYb5GWDU595bGsBr",
    genres: ["Documentary"], moods: ["visual-masterpiece", "cozy", "true-story"],
    overview: "David Attenborough narrates a tour of the natural world and its fragility.",
    hook: "astonishing wildlife photography with David Attenborough as your guide",
    included: ["netflix"],
  }),
  sample({
    title: "Mad Max: Fury Road", year: 2015, type: "movie", rating: 7.6,
    poster: "hA2ple9q4qnwxp3hKVNhroipsir",
    genres: ["Action", "Adventure", "Sci-Fi"], moods: ["fast-paced", "visual-masterpiece", "edge-of-seat"],
    overview: "Max and Furiosa flee a desert tyrant in an armoured truck.",
    hook: "one two-hour chase, staged with real cars and barely a pause",
    included: ["max"], rentExtra: 0, buyExtra: 0,
  }),
  sample({
    title: "Only Murders in the Building", year: 2021, type: "tv", rating: 8.3,
    genres: ["Comedy", "Crime", "Mystery"], moods: ["cozy", "dark-comedy", "weekend-binge"],
    overview: "Three true-crime fans investigate a death in their own apartment block.",
    hook: "a snug New York mystery led by an unlikely trio with perfect timing",
    included: ["hulu"],
  }),
  sample({
    title: "The Social Network", year: 2010, type: "movie", rating: 7.4,
    poster: "n0ybibhJtQ5icDqTp8eRytcIHJx",
    genres: ["Drama"], moods: ["true-story", "fast-paced"],
    overview: "The founding of Facebook, and the lawsuits that followed.",
    hook: "rapid-fire dialogue that makes depositions feel like duels",
    rentExtra: 0, buyExtra: 0,
  }),
  sample({
    title: "Black Mirror", year: 2011, type: "tv", rating: 8.3,
    poster: "5UaYsGZOFhjFDwQh6GuLjjA1WlF",
    genres: ["Sci-Fi", "Drama", "Mystery"], moods: ["mind-bending", "dark-comedy"],
    overview: "Standalone stories about technology and the worst uses we find for it.",
    hook: "self-contained nightmares about gadgets you nearly own already",
    included: ["netflix"],
  }),
  sample({
    title: "Past Lives", year: 2023, type: "movie", rating: 7.7,
    poster: "k3waqVXSnvCZWfJYNtdamTgTtTA",
    genres: ["Drama", "Romance"], moods: ["slow-burn", "cozy"],
    overview: "Childhood friends from Seoul reunite for one week in New York.",
    hook: "a quiet, aching romance about the lives we didn't pick",
    rentExtra: 1, buyExtra: 2,
  }),
  sample({
    title: "Shōgun", year: 2024, type: "tv", rating: 8.5,
    poster: "7O4iVfOMQmdCSxhOg1WnzG1AgYT",
    genres: ["Drama", "Adventure"], moods: ["slow-burn", "visual-masterpiece", "weekend-binge"],
    overview: "A shipwrecked English pilot becomes a pawn in feudal Japan's power struggle.",
    hook: "chess-like politics and exquisite detail in feudal Japan",
    included: ["hulu"],
  }),
  sample({
    title: "Oppenheimer", year: 2023, type: "movie", rating: 8.1,
    poster: "8Gxv8gSFCU0XGDykEGv7zR1n2ua",
    genres: ["Drama"], moods: ["true-story", "visual-masterpiece", "edge-of-seat"],
    overview: "The physicist who led the atomic bomb project faces its consequences.",
    hook: "three hours of history that move with the pulse of a thriller",
    included: ["now"], rentExtra: 1, buyExtra: 4,
  }),
  sample({
    title: "Derry Girls", year: 2018, type: "tv", rating: 8.1,
    genres: ["Comedy"], moods: ["cozy", "feel-good", "weekend-binge"],
    overview: "Teenagers navigate school and family in 1990s Northern Ireland.",
    hook: "quick, loud, joyful comedy with a killer nineties soundtrack",
    included: ["netflix", "channel4"],
  }),
  sample({
    title: "Dune: Part Two", year: 2024, type: "movie", rating: 8.1,
    poster: "1pdfLvkbY9ohJlCjQH2CZjjYVvJ",
    genres: ["Sci-Fi", "Adventure"], moods: ["visual-masterpiece", "edge-of-seat"],
    overview: "Paul Atreides joins the Fremen and seeks revenge for his family.",
    hook: "sandworm-sized spectacle with a hero you grow to fear",
    included: ["max"], rentExtra: 2, buyExtra: 7,
  }),
  sample({
    title: "Planet Earth II", year: 2016, type: "tv", rating: 8.6,
    genres: ["Documentary"], moods: ["visual-masterpiece", "true-story", "edge-of-seat"],
    overview: "Animals survive in islands, mountains, jungles, deserts, grasslands and cities.",
    hook: "wildlife footage so tense it plays like an action film",
    included: ["iplayer"], buyExtra: 2,
  }),
];

/** Shown as pills on the home page. The rest of the samples are left to be discovered. */
const STARTER_COUNT = 24;
export const STARTER_TITLES = SAMPLE_TITLES.slice(0, STARTER_COUNT);
