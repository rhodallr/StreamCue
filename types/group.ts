import type { Filters, Recommendation, TasteSelection } from "@/types";

/**
 * lobby: people are joining. building: the deck is being chosen. swiping: everyone is deciding.
 * picking: nobody matched, so a bridge pick is being chosen. done: the bridge pick is ready.
 */
export type GroupStage = "lobby" | "building" | "swiping" | "picking" | "done";

export interface GroupMember {
  id: string;
  name: string;
  isHost: boolean;
  /** How many cards of this round they have decided on. */
  answered: number;
}

/** One title for a group that agreed on nothing, with a reason for each person. */
export interface BridgePick {
  item: Recommendation;
  reasons: { memberId: string; name: string; reason: string }[];
}

/** Everything a member needs, apart from the deck, which is fetched once per round. */
export interface GroupState {
  stage: GroupStage;
  round: number;
  youId: string;
  members: GroupMember[];
  filters: Filters;
  deckSize: number;
  /** Your own answers by position in the deck. Other people's are never sent. */
  votes: Record<number, boolean>;
  /** Positions in the deck that everyone said yes to. */
  matches: number[];
  /** Everyone has been through the whole deck. */
  finished: boolean;
  /** Matches from earlier rounds. */
  earlierMatches: Recommendation[];
  pick: BridgePick | null;
}

/** What someone with the link sees before joining. */
export interface GroupInvite {
  hostName: string;
  names: string[];
  canJoin: boolean;
  isFull: boolean;
}

export type GroupView = { member: GroupState } | { invite: GroupInvite };

export interface GroupCredentials {
  memberId: string;
  token: string;
}

export interface CreatedGroup extends GroupCredentials {
  code: string;
}

export type GroupAction =
  | { action: "start" }
  /** null clears an answer. */
  | { action: "vote"; round: number; votes: Record<number, boolean | null> }
  | { action: "remove"; memberId: string }
  | { action: "bridge" }
  | { action: "restart" };

export interface GroupPerson {
  name: string;
  taste: TasteSelection;
}
