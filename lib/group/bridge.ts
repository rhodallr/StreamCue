import "server-only";

import type { Filters, Genre, Recommendation, TitleRef } from "@/types";
import type { BridgePick } from "@/types/group";
import { matchesFilters } from "@/lib/filters";
import { mergeTastes } from "@/lib/group/taste";
import { bridgeWithOpenAi, hasOpenAiKey, type BridgePerson } from "@/lib/openai";
import { enrich, recommendWithoutAi } from "@/lib/recommend";
import { findSample } from "@/lib/recommend-local";
import { includesTitle } from "@/lib/titles";
import { findOnTmdb, getTmdbDetails, hasTmdbKey } from "@/lib/tmdb";

export interface Voter extends BridgePerson {
  id: string;
  saidYes: readonly Recommendation[];
  saidNo: readonly Recommendation[];
}

/** Something a person is known to like, used to explain a pick to them. */
interface Evidence {
  title: string;
  genres: readonly Genre[];
  loved: boolean;
}

async function bridgeWithAi(voters: readonly Voter[], exclude: readonly TitleRef[], filters: Filters): Promise<BridgePick | null> {
  const candidates = (await bridgeWithOpenAi(voters, exclude, filters)).filter((title) => !includesTitle(exclude, title));
  const found = await Promise.all(
    candidates.map(async (candidate): Promise<BridgePick | null> => {
      const item = await enrich({ ...candidate, reason: "" });
      const reasons = voters.flatMap((voter, index) => {
        const reason = candidate.reasons.find(({ person }) => person === index + 1)?.reason;
        return reason ? [{ memberId: voter.id, name: voter.name, reason }] : [];
      });
      // A pick that can't be explained to everyone isn't a bridge.
      return item && reasons.length === voters.length ? { item, reasons } : null;
    }),
  );
  const usable = found.filter((pick) => pick !== null);
  return usable.find(({ item }) => matchesFilters(item, filters)) ?? usable[0] ?? null;
}

async function genresOf(title: TitleRef): Promise<readonly Genre[]> {
  if (hasTmdbKey()) {
    try {
      const match = await findOnTmdb(title);
      const details = match && (await getTmdbDetails(match));
      if (details) return details.genres;
    } catch {
      // The samples may still know it.
    }
  }
  return findSample(title)?.genres ?? [];
}

async function gatherEvidence(voter: Voter): Promise<Evidence[]> {
  const loved = await Promise.all(
    voter.taste.titles.map(async (title) => ({ title: title.title, genres: await genresOf(title), loved: true })),
  );
  return [...loved, ...voter.saidYes.map(({ title, genres }) => ({ title, genres, loved: false }))];
}

const sharedGenres = (item: Recommendation, evidence: Evidence) =>
  item.genres.filter((genre) => evidence.genres.includes(genre));

function closest(item: Recommendation, evidence: readonly Evidence[]) {
  let best: { evidence: Evidence; shared: Genre[] } | null = null;
  for (const entry of evidence) {
    const shared = sharedGenres(item, entry);
    if (shared.length > (best?.shared.length ?? 0)) best = { evidence: entry, shared };
  }
  return best;
}

const listGenres = (genres: readonly Genre[]) => genres.slice(0, 2).join(" and ").toLowerCase();

function explain(item: Recommendation, evidence: readonly Evidence[]): string {
  const best = closest(item, evidence);
  if (best) {
    return `It shares its ${listGenres(best.shared)} side with ${best.evidence.title}, which you ${best.evidence.loved ? "loved" : "said yes to"}.`;
  }
  const kind = `${listGenres(item.genres)} ${item.type === "movie" ? "film" : "series"}`.trim();
  return item.rating ? `Something different for you: a ${kind} that viewers rate ${item.rating.toFixed(1)} out of 10.` : `Something different for you: a ${kind}.`;
}

/** Picks the title whose worst fit across the group is best, rather than one person's favourite. */
async function bridgeFromGenres(voters: readonly Voter[], exclude: readonly TitleRef[], filters: Filters): Promise<BridgePick | null> {
  const [{ recommendations }, evidence] = await Promise.all([
    recommendWithoutAi(mergeTastes(voters.map((voter) => voter.taste)), exclude, { saved: voters.flatMap((voter) => voter.saidYes), passed: [] }, filters),
    Promise.all(voters.map(gatherEvidence)),
  ]);
  const ranked = recommendations
    .map((item) => {
      const fits = evidence.filter((list) => list.length > 0).map((list) => closest(item, list)?.shared.length ?? 0);
      return {
        item,
        matches: Number(matchesFilters(item, filters)),
        worst: fits.length > 0 ? Math.min(...fits) : 0,
        total: fits.reduce((sum, fit) => sum + fit, 0),
      };
    })
    .sort(
      (a, b) => b.matches - a.matches || b.worst - a.worst || b.total - a.total || (b.item.rating ?? 0) - (a.item.rating ?? 0),
    );
  const item = ranked[0]?.item;
  if (!item) return null;
  return {
    item,
    reasons: voters.map((voter, index) => ({ memberId: voter.id, name: voter.name, reason: explain(item, evidence[index] ?? []) })),
  };
}

/** One title for a group that agreed on nothing. */
export async function findBridgePick(voters: readonly Voter[], shown: readonly TitleRef[], filters: Filters): Promise<BridgePick | null> {
  const exclude = [...shown, ...voters.flatMap((voter) => voter.taste.titles)];
  if (hasOpenAiKey()) {
    try {
      const pick = await bridgeWithAi(voters, exclude, filters);
      if (pick) return pick;
    } catch (error) {
      console.error("[bridge] OpenAI failed:", error instanceof Error ? error.message : error);
    }
  }
  return bridgeFromGenres(voters, exclude, filters);
}
