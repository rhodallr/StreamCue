import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Feedback, Filters, Recommendation, TasteSelection, TitleRef } from "@/types";
import type { BridgePick, CreatedGroup, GroupAction, GroupCredentials, GroupStage, GroupState, GroupView } from "@/types/group";
import { BATCH_SIZE, MAX_EXCLUDED, MAX_FEEDBACK } from "@/lib/constants";
import { matchesFilters } from "@/lib/filters";
import { findBridgePick } from "@/lib/group/bridge";
import { createCode, MAX_MEMBERS, MIN_MEMBERS } from "@/lib/group/constants";
import { getGroupStore, type GroupStore } from "@/lib/group/store";
import { mergeTastes } from "@/lib/group/taste";
import { getRecommendations, recommendWithoutAi } from "@/lib/recommend";

/** Longer than a request can run, so slow work isn't mistaken for work that died. */
const ABANDONED_MS = 75_000;
/** Strict filters can leave a batch short, so ask again, but not for so long that people give up. */
const MAX_BATCHES = 3;
const DECK_BUDGET_MS = 15_000;

/** An error whose message is safe to show to the person. */
export class GroupError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

interface Member {
  id: string;
  name: string;
  taste: TasteSelection;
  tokenHash: string;
  joinedAt: number;
}

/** What later rounds need to know about earlier ones. */
interface History extends Feedback {
  shown: TitleRef[];
  matches: Recommendation[];
}

interface Group {
  code: string;
  /** The stored form, `<stage>:<round>`, which every write checks. */
  rawStage: string;
  stage: GroupStage;
  round: number;
  stageSince: number;
  hostId: string;
  filters: Filters;
  members: Member[];
  deckSize: number;
  votes: Map<string, Record<number, boolean>>;
  voteFields: string[];
  history: History;
  pick: BridgePick | null;
}

const EMPTY_HISTORY: History = { shown: [], matches: [], saved: [], passed: [] };

const memberField = (id: string) => `m:${id}`;
const voteField = (round: number, memberId: string, index: number) => `v:${round}:${memberId}:${index}`;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const toRef = ({ title, year, type }: TitleRef): TitleRef => ({ title, year, type });

function stageFields(stage: GroupStage, round: number) {
  return { stage: `${stage}:${round}`, since: String(Date.now()) };
}

function requireStore(): GroupStore {
  const store = getGroupStore();
  if (!store) throw new GroupError(503, "Swiping with friends isn’t switched on yet.");
  return store;
}

function parseGroup(code: string, fields: Record<string, string>): Group {
  const [stage, round] = (fields.stage ?? "").split(":");
  const group: Group = {
    code,
    rawStage: fields.stage ?? "",
    stage: stage as GroupStage,
    round: Number(round),
    stageSince: Number(fields.since),
    hostId: fields.host ?? "",
    filters: JSON.parse(fields.filters ?? "null") as Filters,
    members: [],
    deckSize: Number(fields.size ?? 0),
    votes: new Map(),
    voteFields: [],
    history: fields.history ? (JSON.parse(fields.history) as History) : EMPTY_HISTORY,
    pick: fields.pick ? (JSON.parse(fields.pick) as BridgePick) : null,
  };
  for (const [field, value] of Object.entries(fields)) {
    if (field.startsWith("m:")) group.members.push(JSON.parse(value) as Member);
    if (field.startsWith("v:")) {
      group.voteFields.push(field);
      const [, voteRound, memberId = "", index] = field.split(":");
      if (Number(voteRound) !== group.round) continue;
      group.votes.set(memberId, { ...group.votes.get(memberId), [Number(index)]: value === "1" });
    }
  }
  group.members.sort((a, b) => a.joinedAt - b.joinedAt);
  return group;
}

async function loadGroup(store: GroupStore, code: string): Promise<Group> {
  const fields = await store.read(code);
  if (!fields) throw new GroupError(404, "This group has ended.");
  return parseGroup(code, fields);
}

function findMember(group: Group, credentials: GroupCredentials | null): Member | null {
  const member = group.members.find(({ id }) => id === credentials?.memberId);
  if (!member || !credentials) return null;
  const matches = timingSafeEqual(Buffer.from(hashToken(credentials.token)), Buffer.from(member.tokenHash));
  return matches ? member : null;
}

function requireMember(group: Group, credentials: GroupCredentials | null): Member {
  const member = findMember(group, credentials);
  if (!member) throw new GroupError(403, "You’re no longer in this group.");
  return member;
}

function hasDeck({ stage }: Group): boolean {
  return stage === "swiping" || stage === "picking" || stage === "done";
}

function matchedIndexes(group: Group): number[] {
  if (!hasDeck(group) || group.members.length < MIN_MEMBERS) return [];
  return Array.from({ length: group.deckSize }, (_, index) => index).filter((index) =>
    group.members.every(({ id }) => group.votes.get(id)?.[index] === true),
  );
}

const countVotes = (group: Group, memberId: string) => Object.keys(group.votes.get(memberId) ?? {}).length;

function isFinished(group: Group): boolean {
  return (
    hasDeck(group) &&
    group.members.length >= MIN_MEMBERS &&
    group.members.every(({ id }) => countVotes(group, id) >= group.deckSize)
  );
}

function toState(group: Group, you: Member): GroupState {
  return {
    stage: group.stage,
    round: group.round,
    youId: you.id,
    members: group.members.map(({ id, name }) => ({ id, name, isHost: id === group.hostId, answered: countVotes(group, id) })),
    filters: group.filters,
    deckSize: group.deckSize,
    votes: group.votes.get(you.id) ?? {},
    matches: matchedIndexes(group),
    finished: isFinished(group),
    earlierMatches: group.history.matches,
    pick: group.pick,
  };
}

function newMember(name: string, taste: TasteSelection): { member: Member; token: string } {
  const token = randomBytes(24).toString("hex");
  const id = randomBytes(6).toString("hex");
  return { member: { id, name, taste, tokenHash: hashToken(token), joinedAt: Date.now() }, token };
}

export async function createGroup(name: string, taste: TasteSelection, filters: Filters): Promise<CreatedGroup> {
  const store = requireStore();
  const { member, token } = newMember(name, taste);
  const code = createCode();
  const created = await store.change(code, "", {
    ...stageFields("lobby", 1),
    host: member.id,
    filters: JSON.stringify(filters),
    [memberField(member.id)]: JSON.stringify(member),
  });
  if (!created) throw new GroupError(503, "That didn’t work. Please try again.");
  return { code, memberId: member.id, token };
}

export async function joinGroup(code: string, name: string, taste: TasteSelection): Promise<GroupCredentials> {
  const store = requireStore();
  const group = await loadGroup(store, code);
  if (group.members.length >= MAX_MEMBERS) throw new GroupError(409, `This group is full. Up to ${MAX_MEMBERS} people can swipe together.`);
  const { member, token } = newMember(name, taste);
  const joined =
    group.stage === "lobby" && (await store.change(code, group.rawStage, { [memberField(member.id)]: JSON.stringify(member) }));
  if (!joined) throw new GroupError(409, "This group has already started swiping.");
  return { memberId: member.id, token };
}

export async function viewGroup(code: string, credentials: GroupCredentials | null): Promise<GroupView> {
  const group = await loadGroup(requireStore(), code);
  const you = findMember(group, credentials);
  if (you) return { member: toState(group, you) };
  const isFull = group.members.length >= MAX_MEMBERS;
  return {
    invite: {
      hostName: group.members.find(({ id }) => id === group.hostId)?.name ?? "A friend",
      names: group.members.map(({ name }) => name),
      canJoin: group.stage === "lobby" && !isFull,
      isFull,
    },
  };
}

async function readDeck(store: GroupStore, group: Group): Promise<Recommendation[]> {
  const deck = hasDeck(group) ? await store.readDeck(group.code, group.round) : null;
  return deck ? (JSON.parse(deck) as Recommendation[]) : [];
}

export async function getDeck(code: string, credentials: GroupCredentials | null) {
  const store = requireStore();
  const group = await loadGroup(store, code);
  requireMember(group, credentials);
  return { round: group.round, items: await readDeck(store, group) };
}

/** Whether slow work under this stage was cut off, so someone else may take it over. */
const isAbandoned = (group: Group) => Date.now() - group.stageSince > ABANDONED_MS;

async function chooseDeck({ members, filters, history }: Group): Promise<Recommendation[]> {
  const people = members.map(({ name, taste }) => ({ name, taste }));
  const selection = mergeTastes(members.map((member) => member.taste));
  // Everyone's favourites are left out, not only those that made it into the merged selection.
  const exclude: TitleRef[] = [...history.shown, ...members.flatMap((member) => member.taste.titles)];
  const feedback = { saved: history.saved.slice(-MAX_FEEDBACK), passed: history.passed.slice(-MAX_FEEDBACK) };
  const deck: Recommendation[] = [];
  const startedAt = Date.now();
  for (let batch = 0; batch < MAX_BATCHES && deck.length < BATCH_SIZE; batch++) {
    if (batch > 0 && Date.now() - startedAt > DECK_BUDGET_MS) break;
    const excluded = exclude.slice(-MAX_EXCLUDED);
    // One slow AI answer per round is enough.
    const { recommendations } =
      batch === 0
        ? await getRecommendations(selection, excluded, feedback, filters, people)
        : await recommendWithoutAi(selection, excluded, feedback, filters);
    if (recommendations.length === 0) break;
    exclude.push(...recommendations.map(toRef));
    deck.push(...recommendations.filter((item) => matchesFilters(item, filters)));
  }
  return deck.slice(0, BATCH_SIZE);
}

async function start(store: GroupStore, group: Group, you: Member): Promise<void> {
  if (you.id !== group.hostId) throw new GroupError(403, "Only the person who made the group can start it.");
  if (group.members.length < MIN_MEMBERS) throw new GroupError(409, "Wait for at least one friend to join.");
  const canStart = group.stage === "lobby" || (group.stage === "building" && isAbandoned(group));
  // Pressing Start twice must not build two decks. Joining closes at the same moment.
  if (!canStart || !(await store.change(group.code, group.rawStage, stageFields("building", group.round)))) return;

  const building = `building:${group.round}`;
  try {
    // Read again, because someone may have joined just before the stage changed.
    const current = await loadGroup(store, group.code);
    const deck = await chooseDeck(current);
    if (deck.length === 0) throw new GroupError(409, "Nothing fits those services and format. Make a new group with fewer limits.");
    await store.writeDeck(group.code, group.round, JSON.stringify(deck));
    await store.change(group.code, building, { ...stageFields("swiping", group.round), size: String(deck.length) });
  } catch (error) {
    await store.change(group.code, building, stageFields("lobby", group.round));
    throw error;
  }
}

async function vote(store: GroupStore, group: Group, you: Member, round: number, votes: Record<number, boolean | null>): Promise<void> {
  if (round !== group.round) return;
  const set: Record<string, string> = {};
  const remove: string[] = [];
  for (const [index, answer] of Object.entries(votes)) {
    if (Number(index) >= group.deckSize) continue;
    const field = voteField(round, you.id, Number(index));
    if (answer === null) remove.push(field);
    else set[field] = answer ? "1" : "0";
  }
  await store.change(group.code, `swiping:${round}`, set, remove);
}

async function removeMember(store: GroupStore, group: Group, you: Member, memberId: string): Promise<void> {
  // While people are joining, only the host decides who's in. Later anyone can carry on without someone who has gone.
  if (memberId !== you.id && you.id !== group.hostId && group.stage === "lobby") {
    throw new GroupError(403, "Only the person who made the group can remove someone.");
  }
  const heir = group.members.find(({ id }) => id !== memberId);
  const set: Record<string, string> = memberId === group.hostId && heir ? { host: heir.id } : {};
  await store.change(group.code, group.rawStage, set, [memberField(memberId)]);
}

async function bridge(store: GroupStore, group: Group): Promise<void> {
  if (!isFinished(group) || matchedIndexes(group).length > 0 || group.history.matches.length > 0) return;
  const canPick = group.stage === "swiping" || (group.stage === "picking" && isAbandoned(group));
  // Every phone asks for this at once; only the first one does the work.
  if (!canPick || !(await store.change(group.code, group.rawStage, stageFields("picking", group.round)))) return;

  const deck = await readDeck(store, group);
  const answered = (memberId: string, answer: boolean) => deck.filter((_, index) => group.votes.get(memberId)?.[index] === answer);
  const pick = await findBridgePick(
    group.members.map(({ id, name, taste }) => ({ id, name, taste, saidYes: answered(id, true), saidNo: answered(id, false) })),
    [...group.history.shown, ...deck],
    group.filters,
  ).catch((error: unknown) => {
    console.error("[group] bridge pick failed:", error);
    return null;
  });
  await store.change(group.code, `picking:${group.round}`, {
    ...stageFields("done", group.round),
    ...(pick && { pick: JSON.stringify(pick) }),
  });
}

/** Back to the lobby with the same link, keeping matches so far and never repeating a title. */
async function restart(store: GroupStore, group: Group): Promise<void> {
  if (!hasDeck(group) || group.stage === "picking") return;
  if (!isFinished(group) && group.members.length >= MIN_MEMBERS) return;
  const { history } = group;
  const deck = await readDeck(store, group);
  const matched = new Set(matchedIndexes(group));
  const likedBySomeone = (index: number) => group.members.some(({ id }) => group.votes.get(id)?.[index]);
  const next: History = {
    shown: [...history.shown, ...deck, ...(group.pick ? [group.pick.item] : [])].map(toRef),
    matches: [...history.matches, ...deck.filter((_, index) => matched.has(index))],
    saved: [...history.saved, ...deck.filter((_, index) => likedBySomeone(index)).map(toRef)],
    passed: [...history.passed, ...deck.filter((_, index) => !likedBySomeone(index)).map(toRef)],
  };
  await store.change(
    group.code,
    group.rawStage,
    { ...stageFields("lobby", group.round + 1), history: JSON.stringify(next), size: "0" },
    ["pick", ...group.voteFields],
  );
}

export async function actOnGroup(code: string, credentials: GroupCredentials | null, action: GroupAction): Promise<GroupView> {
  const store = requireStore();
  const group = await loadGroup(store, code);
  const you = requireMember(group, credentials);
  if (action.action === "start") await start(store, group, you);
  if (action.action === "vote") await vote(store, group, you, action.round, action.votes);
  if (action.action === "remove") await removeMember(store, group, you, action.memberId);
  if (action.action === "bridge") await bridge(store, group);
  if (action.action === "restart") await restart(store, group);
  return viewGroup(code, credentials);
}
