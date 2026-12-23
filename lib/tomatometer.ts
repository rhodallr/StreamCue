export interface Tomatometer {
  score: number;
  /** What the score covers when it isn't the whole title, such as "season 1". */
  scope: string | null;
}

const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
const SEASON = new RegExp(
  `\\b(${ORDINALS.join("|")}|\\d+(?:st|nd|rd|th)|last|final)(?: and (?:last|final))? (?:season|series|part)\\b|\\b(season|series|part|volume) (\\d+)\\b`,
  "i",
);
const WHOLE_SERIES = /\b(?:overall|entire|whole) (?:series|show)\b|\b(?:series|show) (?:overall|as a whole)\b|\boverall (?:score|rating|approval)\b|\bboth (?:seasons|series)\b/i;
/** Scores for something other than the title or one of its seasons. */
const OFF_TOPIC = /\b(?:episodes?|pilot|audience|respectively|spin-?off|films?|movies?) /i;

function seasonOf(text: string): string | null {
  const match = SEASON.exec(text);
  if (!match) return null;
  if (match[2]) return `${match[2].toLowerCase().replace("series", "season")} ${Number(match[3])}`;
  const word = (match[1] ?? "").toLowerCase();
  if (word === "last" || word === "final") return "final season";
  const index = ORDINALS.indexOf(word);
  return `season ${index >= 0 ? index + 1 : Number.parseInt(word, 10)}`;
}

const isScore = (score: number) => score >= 0 && score <= 100;

/** Drops templates from the inside out, since they nest. */
function dropTemplates(text: string): string {
  let previous;
  do {
    previous = text;
    text = text.replace(/\{\{[^{}]*\}\}/g, "");
  } while (text !== previous);
  return text;
}

function average(scores: readonly number[]): Tomatometer | null {
  if (scores.length === 0) return null;
  const score = Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length);
  return { score, scope: scores.length === 1 ? "season 1" : "season average" };
}

/** Season-by-season scores from the standard reception table, or a hand-made table of Rotten Tomatoes scores. */
function readTables(wikitext: string): number[] {
  const standard = [...wikitext.matchAll(/\|\s*rotten_tomatoes\d+\s*=\s*(\d{1,3})\s*%/g)].map((match) => Number(match[1]));
  if (standard.length > 0) return standard.filter(isScore);
  const table = /\{\|(?:(?!\|\})[\s\S])*?\|\+[^\n]*Rotten Tomatoes[\s\S]*?\n\|\}/i.exec(wikitext)?.[0] ?? "";
  return [...table.matchAll(/\|\s*(\d{1,3})%\s*\(/g)].map((match) => Number(match[1])).filter(isScore);
}

/**
 * Reads the Rotten Tomatoes score out of a Wikipedia article's source. It gives up rather than guess
 * when a score belongs to an episode, an audience poll or anything else that isn't the title itself.
 */
export function readTomatometer(source: string, type: "movie" | "tv"): Tomatometer | null {
  const wikitext = source
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<ref[^>]*\/>/gi, "")
    .replace(/<ref[\s\S]*?<\/ref>/gi, "");
  const tableScores = type === "tv" ? readTables(wikitext) : [];

  const prose = dropTemplates(
    wikitext.replace(/\{\{\s*(?:Rotten Tomatoes prose|RT prose)\s*\|\s*(\d{1,3})\b/gi, "On Rotten Tomatoes, $1% of reviews are positive. {{x"),
  )
    .replace(/\{\|[\s\S]*?\n\|\}/g, "")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/&nbsp;/g, " ")
    .replace(/'{2,}/g, "");

  const seasons = new Map<string, number>();
  let unlabelled: number | null = null;
  let heading: string | null = null;
  for (const line of prose.split("\n")) {
    const title = /^=+\s*(.*?)\s*=+\s*$/.exec(line)?.[1];
    if (title !== undefined) {
      heading = seasonOf(title);
      continue;
    }
    for (const sentence of line.split(/(?<=[.!?]["”]?)\s+(?=["“]?[A-Z])/)) {
      const score = Number(/(\d{1,3})(?:%| percent)/.exec(sentence)?.[1] ?? Number.NaN);
      if (!/Rotten Tomatoes/i.test(sentence) || !isScore(score)) continue;
      if (type === "movie") {
        if (/\baudience\b/i.test(sentence)) continue;
        return { score, scope: null };
      }
      const named = seasonOf(sentence);
      if (!named && WHOLE_SERIES.test(sentence)) return { score, scope: null };
      if (OFF_TOPIC.test(sentence)) continue;
      const season = named ?? heading;
      if (!season) unlabelled ??= score;
      else if (!seasons.has(season)) seasons.set(season, score);
    }
  }

  if (tableScores.length > 0) return average(tableScores);
  if (unlabelled !== null) return { score: unlabelled, scope: null };
  const [only] = seasons;
  return seasons.size === 1 && only ? { score: only[1], scope: only[0] } : average([...seasons.values()]);
}
