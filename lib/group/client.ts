import type { Filters, Recommendation, TasteSelection } from "@/types";
import type { CreatedGroup, GroupAction, GroupCredentials, GroupInvite, GroupState, GroupView } from "@/types/group";

const NAME_KEY = "streamcue:name";
const POLL_MS = 2500;
/** Once a round is over, the only news left is somebody starting another. */
const SLOW_POLL_MS = 8000;

/** What this browser remembers about a group, so a refresh doesn't lose your place. */
interface Membership extends GroupCredentials {
  /** Matches already celebrated, as `<round>:<position>`. */
  celebrated: string[];
}

export class RequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage can be full or blocked; the group then lasts until the page closes.
  }
}

export const readName = () => readStorage(NAME_KEY) ?? "";

const membershipKey = (code: string) => `streamcue:group:${code}`;

function readMembership(code: string): Membership | null {
  try {
    return JSON.parse(readStorage(membershipKey(code)) ?? "null") as Membership | null;
  } catch {
    return null;
  }
}

function writeMembership(code: string, membership: Membership | null): void {
  writeStorage(membershipKey(code), membership && JSON.stringify(membership));
}

async function request<T>(path: string, credentials: GroupCredentials | null, body?: unknown): Promise<T> {
  const response = await fetch(`/api/groups${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      ...(body !== undefined && { "content-type": "application/json" }),
      ...(credentials && { authorization: `Bearer ${credentials.memberId}.${credentials.token}` }),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new RequestError(response.status, data.error ?? "Something went wrong. Please try again.");
  return data;
}

/** Makes a group and returns its code. */
export async function createGroup(name: string, taste: TasteSelection, filters: Filters): Promise<string> {
  const { code, memberId, token } = await request<CreatedGroup>("", null, { name, taste, filters });
  writeStorage(NAME_KEY, name);
  writeMembership(code, { memberId, token, celebrated: [] });
  return code;
}

export interface GroupSnapshot {
  status: "loading" | "invited" | "member" | "removed" | "ended";
  invite: GroupInvite | null;
  state: GroupState | null;
  deck: { round: number; items: Recommendation[] } | null;
  /** Your answers, including any still on their way to the server. */
  votes: Record<number, boolean>;
  /** Positions of matches still to be celebrated. */
  fresh: number[];
  offline: boolean;
}

const LOADING: GroupSnapshot = {
  status: "loading",
  invite: null,
  state: null,
  deck: null,
  votes: {},
  fresh: [],
  offline: false,
};

/**
 * Keeps one group in step with the server by asking every few seconds while the page is visible.
 * Answers show at once and are sent in the background, so swiping never waits for the network.
 */
export class GroupClient {
  private snapshot = LOADING;
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private membership: Membership | null = null;
  private round = 0;
  private sending = false;
  private bridging = false;
  /** Order requests were made in, so a slow old reply can't undo a newer one. */
  private lastRequest = 0;
  private lastApplied = 0;

  constructor(private readonly code: string) {}

  getSnapshot = (): GroupSnapshot => this.snapshot;
  getServerSnapshot = (): GroupSnapshot => LOADING;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    if (this.listeners.size === 1) {
      this.membership = readMembership(this.code);
      document.addEventListener("visibilitychange", this.onVisibilityChange);
      void this.poll();
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size > 0) return;
      clearTimeout(this.timer);
      document.removeEventListener("visibilitychange", this.onVisibilityChange);
    };
  };

  private update(change: Partial<GroupSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...change };
    this.listeners.forEach((listener) => listener());
  }

  private onVisibilityChange = () => {
    if (document.visibilityState === "visible") void this.poll();
    else clearTimeout(this.timer);
  };

  private async poll(): Promise<void> {
    clearTimeout(this.timer);
    await this.refresh();
    clearTimeout(this.timer);
    const { status, state } = this.snapshot;
    if (this.listeners.size === 0 || document.visibilityState === "hidden") return;
    if (status === "ended" || status === "removed") return;
    const isOver = state?.finished && (state.stage === "done" || state.matches.length + state.earlierMatches.length > 0);
    this.timer = setTimeout(() => void this.poll(), isOver ? SLOW_POLL_MS : POLL_MS);
  }

  private async refresh(): Promise<void> {
    try {
      await this.exchange(() => request<GroupView>(`/${this.code}`, this.membership));
      await this.sendVotes();
    } catch {
      // Already shown as being offline, or the group is over.
    }
  }

  /** Runs a request that answers with the latest view, and applies it unless a newer one got there first. */
  private async exchange(send: () => Promise<GroupView>): Promise<void> {
    const order = ++this.lastRequest;
    try {
      const view = await send();
      if (order < this.lastApplied) return;
      this.lastApplied = order;
      await this.apply(view);
      this.update({ offline: false });
    } catch (error) {
      if (error instanceof RequestError && error.status === 404) this.update({ status: "ended" });
      else if (error instanceof RequestError && error.status === 403 && !this.snapshot.state) this.leaveBehind();
      else if (!(error instanceof RequestError) || error.status >= 500) this.update({ offline: true });
      throw error;
    }
  }

  private leaveBehind(): void {
    this.membership = null;
    writeMembership(this.code, null);
    this.update({ status: "removed", state: null });
  }

  private async apply(view: GroupView): Promise<void> {
    if ("invite" in view) {
      if (this.membership) this.leaveBehind();
      else this.update({ status: "invited", invite: view.invite });
      return;
    }
    const state = view.member;
    if (state.round !== this.round) {
      this.round = state.round;
      this.update({ votes: state.votes, fresh: [] });
    }
    const needsDeck = state.deckSize > 0 && this.snapshot.deck?.round !== state.round;
    if (needsDeck) {
      const deck = await request<NonNullable<GroupSnapshot["deck"]>>(`/${this.code}/deck`, this.membership);
      this.update({ deck });
    }
    const celebrated = new Set(this.membership?.celebrated);
    this.update({
      status: "member",
      state,
      fresh: state.matches.filter((index) => !celebrated.has(`${state.round}:${index}`)),
    });
    void this.bridgeIfNeeded(state);
  }

  private async bridgeIfNeeded(state: GroupState): Promise<void> {
    const matched = state.matches.length + state.earlierMatches.length > 0;
    if (this.bridging || !state.finished || matched || state.stage === "done") return;
    this.bridging = true;
    await this.act({ action: "bridge" }).catch(() => undefined);
    this.bridging = false;
  }

  /** Answers the server doesn't have yet. */
  private unsentVotes(): Record<number, boolean | null> {
    const { state, votes } = this.snapshot;
    const unsent: Record<number, boolean | null> = {};
    if (!state || state.stage !== "swiping") return unsent;
    for (const [index, answer] of Object.entries(votes)) {
      if (state.votes[Number(index)] !== answer) unsent[Number(index)] = answer;
    }
    for (const index of Object.keys(state.votes)) {
      if (!(index in votes)) unsent[Number(index)] = null;
    }
    return unsent;
  }

  /** Sends one bundle at a time, so quick changes of mind arrive in order. Polling retries failures. */
  private async sendVotes(): Promise<void> {
    if (this.sending) return;
    this.sending = true;
    try {
      let votes = this.unsentVotes();
      while (Object.keys(votes).length > 0) {
        await this.act({ action: "vote", round: this.round, votes });
        const remaining = this.unsentVotes();
        // Nothing got through, so leave it for the next poll instead of asking again straight away.
        if (JSON.stringify(remaining) === JSON.stringify(votes)) break;
        votes = remaining;
      }
    } finally {
      this.sending = false;
    }
  }

  act(action: GroupAction): Promise<void> {
    return this.exchange(() => request<GroupView>(`/${this.code}`, this.membership, action));
  }

  async join(name: string, taste: TasteSelection): Promise<void> {
    const credentials = await request<GroupCredentials>(`/${this.code}`, null, { action: "join", name, taste });
    this.membership = { ...credentials, celebrated: [] };
    writeStorage(NAME_KEY, name);
    writeMembership(this.code, this.membership);
    // A poll from before joining would look like being removed.
    this.lastApplied = ++this.lastRequest;
    await this.poll();
  }

  answer(index: number, answer: boolean | null): void {
    const votes = { ...this.snapshot.votes };
    if (answer === null) delete votes[index];
    else votes[index] = answer;
    this.update({ votes });
    this.sendVotes().catch(() => undefined);
  }

  /** Remembers that these matches have been seen. */
  dismissMatches(): void {
    const { fresh, state } = this.snapshot;
    if (this.membership && state) {
      const celebrated = [...this.membership.celebrated, ...fresh.map((index) => `${state.round}:${index}`)];
      this.membership = { ...this.membership, celebrated };
      writeMembership(this.code, this.membership);
    }
    this.update({ fresh: [] });
  }
}
