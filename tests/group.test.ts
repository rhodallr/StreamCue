import { beforeEach, expect, test, vi } from "vitest";
import type { Filters, TasteSelection } from "@/types";
import type { GroupCredentials, GroupState, GroupView } from "@/types/group";
import { CODE_PATTERN, createCode, MAX_MEMBERS } from "@/lib/group/constants";
import { actOnGroup, createGroup, getDeck, joinGroup, viewGroup } from "@/lib/group/service";
import { mergeTastes } from "@/lib/group/taste";
import { DEFAULT_FILTERS } from "@/lib/query";

const SHERLOCK = { title: "Sherlock", year: 2010, type: "tv" } as const;
const PARASITE = { title: "Parasite", year: 2019, type: "movie" } as const;
const taste = (titles: TasteSelection["titles"] = []): TasteSelection => ({ titles, moods: [], vibe: "" });

beforeEach(() => {
  // No keys: built-in titles, held in memory.
  for (const name of ["GROQ_API_KEY", "OPENROUTER_API_KEY", "OPENAI_API_KEY", "TMDB_API_KEY", "KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"]) vi.stubEnv(name, "");
});

function stateOf(view: GroupView): GroupState {
  if (!("member" in view)) throw new Error("Expected a member's view");
  return view.member;
}

async function startedGroup(filters: Filters = DEFAULT_FILTERS) {
  const { code, ...host } = await createGroup("Rhoda", taste([SHERLOCK]), filters);
  const friend = await joinGroup(code, "Sam", taste([PARASITE]));
  const state = stateOf(await actOnGroup(code, host, { action: "start" }));
  return { code, host, friend, state };
}

async function voteAll(code: string, who: GroupCredentials, { deckSize, round }: GroupState, yes: readonly number[]) {
  const votes = Object.fromEntries(Array.from({ length: deckSize }, (_, index) => [index, yes.includes(index)]));
  return stateOf(await actOnGroup(code, who, { action: "vote", round, votes }));
}

test("codes are readable and fit the address", () => {
  expect(createCode()).toMatch(CODE_PATTERN);
});

test("each person's titles get a fair share of the merged taste", () => {
  const many = Array.from({ length: 12 }, (_, index) => ({ title: `Film ${index}`, year: 2000, type: "movie" as const }));
  const merged = mergeTastes([taste(many), taste([SHERLOCK])]);
  expect(merged.titles).toHaveLength(12);
  expect(merged.titles[1]).toEqual(SHERLOCK);
});

test("a title everyone says yes to is a match, and others' answers stay private", async () => {
  const { code, host, friend, state } = await startedGroup();
  expect(state).toMatchObject({ stage: "swiping", deckSize: 20, matches: [], finished: false });

  await voteAll(code, host, state, [0, 3, 5]);
  const seenByFriend = stateOf(await viewGroup(code, friend));
  expect(seenByFriend).toMatchObject({ votes: {}, matches: [] });
  expect(seenByFriend.members[0]?.answered).toBe(20);

  expect(await voteAll(code, friend, state, [3, 5, 7])).toMatchObject({ matches: [3, 5], finished: true });
});

test("nobody's favourites are in the deck, and only members can see it", async () => {
  const { code, host } = await startedGroup();
  const titles = (await getDeck(code, host)).items.map(({ title }) => title);
  expect(titles).not.toContain("Sherlock");
  expect(titles).not.toContain("Parasite");
  await expect(getDeck(code, { ...host, token: "0".repeat(48) })).rejects.toMatchObject({ status: 403 });
  expect(await viewGroup(code, null)).toEqual({
    invite: { hostName: "Rhoda", names: ["Rhoda", "Sam"], canJoin: false, isFull: false },
  });
});

test("an answer can be taken back", async () => {
  const { code, host } = await startedGroup();
  await actOnGroup(code, host, { action: "vote", round: 1, votes: { 0: true, 1: false } });
  const view = await actOnGroup(code, host, { action: "vote", round: 1, votes: { 1: null } });
  expect(stateOf(view).votes).toEqual({ 0: true });
});

test("no match ends in one new title with a reason for each person", async () => {
  const { code, host, friend, state } = await startedGroup({ ...DEFAULT_FILTERS, format: "movie" });
  await voteAll(code, host, state, [0]);
  await voteAll(code, friend, state, [1]);
  // Both phones ask at once; only one of them should do the work.
  await Promise.all([actOnGroup(code, host, { action: "bridge" }), actOnGroup(code, friend, { action: "bridge" })]);

  const { stage, pick } = stateOf(await viewGroup(code, friend));
  const deck = (await getDeck(code, host)).items;
  expect(stage).toBe("done");
  expect(pick?.reasons.map(({ name }) => name)).toEqual(["Rhoda", "Sam"]);
  expect(deck.map(({ id }) => id)).not.toContain(pick?.item.id);
});

test("another round keeps earlier matches and shows new titles", async () => {
  const { code, host, friend, state } = await startedGroup();
  const first = (await getDeck(code, host)).items;
  await voteAll(code, host, state, [2]);
  await voteAll(code, friend, state, [2]);

  const lobby = stateOf(await actOnGroup(code, friend, { action: "restart" }));
  expect(lobby).toMatchObject({ stage: "lobby", round: 2, votes: {}, matches: [] });
  expect(lobby.earlierMatches.map(({ id }) => id)).toEqual([first[2]?.id]);

  // The same link works again between rounds.
  await joinGroup(code, "Jo", taste());
  await actOnGroup(code, host, { action: "start" });
  const second = (await getDeck(code, host)).items.map(({ id }) => id);
  expect(first.filter(({ id }) => second.includes(id))).toEqual([]);
});

test("the group can carry on without someone who has gone", async () => {
  const { code, ...host } = await createGroup("Rhoda", taste(), DEFAULT_FILTERS);
  const sam = await joinGroup(code, "Sam", taste());
  const jo = await joinGroup(code, "Jo", taste());
  await expect(actOnGroup(code, sam, { action: "remove", memberId: jo.memberId })).rejects.toMatchObject({ status: 403 });
  await expect(actOnGroup(code, sam, { action: "start" })).rejects.toMatchObject({ status: 403 });

  const state = stateOf(await actOnGroup(code, host, { action: "start" }));
  await voteAll(code, sam, state, [4]);
  await voteAll(code, jo, state, [4]);
  const after = stateOf(await actOnGroup(code, sam, { action: "remove", memberId: host.memberId }));
  expect(after).toMatchObject({ finished: true, matches: [4] });
  expect(after.members.find(({ isHost }) => isHost)?.name).toBe("Sam");
});

test("groups have a size limit and close once swiping starts", async () => {
  const { code, ...host } = await createGroup("Rhoda", taste(), DEFAULT_FILTERS);
  await expect(actOnGroup(code, host, { action: "start" })).rejects.toMatchObject({ status: 409 });
  for (let count = 1; count < MAX_MEMBERS; count++) await joinGroup(code, `Friend ${count}`, taste());
  await expect(joinGroup(code, "One more", taste())).rejects.toMatchObject({ status: 409 });

  const started = await startedGroup();
  await expect(joinGroup(started.code, "Late", taste())).rejects.toMatchObject({ status: 409 });
});
