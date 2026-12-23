import "server-only";

/** Groups delete themselves this long after the last change. */
const LIFETIME_SECONDS = 24 * 60 * 60;

type Fields = Record<string, string>;

/**
 * A group is one Redis hash. Each member and each vote has its own field, so people
 * writing at the same moment never overwrite each other.
 */
export interface GroupStore {
  read(code: string): Promise<Fields | null>;
  /**
   * Writes only if the group's `stage` field is still `stage`, and says whether it did.
   * An empty stage means the group must not exist yet.
   */
  change(code: string, stage: string, set: Fields, remove?: readonly string[]): Promise<boolean>;
  readDeck(code: string, round: number): Promise<string | null>;
  writeDeck(code: string, round: number, deck: string): Promise<void>;
}

const CHANGE_SCRIPT = `
if (redis.call('HGET', KEYS[1], 'stage') or '') ~= ARGV[1] then return 0 end
local last = 3 + tonumber(ARGV[3]) * 2
for i = 4, last, 2 do redis.call('HSET', KEYS[1], ARGV[i], ARGV[i + 1]) end
for i = last + 1, #ARGV do redis.call('HDEL', KEYS[1], ARGV[i]) end
redis.call('EXPIRE', KEYS[1], ARGV[2])
return 1`;

const groupKey = (code: string) => `group:${code}`;
const deckKey = (code: string, round: number) => `group:${code}:deck:${round}`;

function redisStore(url: string, token: string): GroupStore {
  async function command<T>(...parts: (string | number)[]): Promise<T> {
    const response = await fetch(url, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify(parts),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    const body = (await response.json().catch(() => ({}))) as { result?: T; error?: string };
    if (!response.ok || body.error) throw new Error(`Redis responded ${response.status}: ${body.error ?? "no details"}`);
    return body.result as T;
  }

  return {
    async read(code) {
      const flat = await command<string[]>("HGETALL", groupKey(code));
      if (flat.length === 0) return null;
      const fields: Fields = {};
      for (let index = 0; index < flat.length; index += 2) fields[flat[index] ?? ""] = flat[index + 1] ?? "";
      return fields;
    },
    async change(code, stage, set, remove = []) {
      const entries = Object.entries(set);
      const args = [stage, LIFETIME_SECONDS, entries.length, ...entries.flat(), ...remove];
      return (await command<number>("EVAL", CHANGE_SCRIPT, 1, groupKey(code), ...args)) === 1;
    },
    readDeck: (code, round) => command<string | null>("GET", deckKey(code, round)),
    async writeDeck(code, round, deck) {
      await command("SET", deckKey(code, round), deck, "EX", LIFETIME_SECONDS);
    },
  };
}

/** Good enough for one local server. Deployed functions don't share memory, so they need Redis. */
export function memoryStore(): GroupStore {
  const groups = new Map<string, Fields>();
  const decks = new Map<string, string>();
  return {
    read: async (code) => structuredClone(groups.get(code) ?? null),
    async change(code, stage, set, remove = []) {
      const current = groups.get(code);
      if ((current?.stage ?? "") !== stage) return false;
      const next = { ...current, ...set };
      for (const field of remove) delete next[field];
      groups.set(code, next);
      return true;
    },
    readDeck: async (code, round) => decks.get(deckKey(code, round)) ?? null,
    async writeDeck(code, round, deck) {
      decks.set(deckKey(code, round), deck);
    },
  };
}

function redisSettings(): { url: string; token: string } | null {
  // Vercel's Upstash integration uses the KV_ names; Upstash itself uses the others.
  const url = process.env.KV_REST_API_URL?.trim() || process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.KV_REST_API_TOKEN?.trim() || process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  return url && token ? { url, token } : null;
}

// Kept on globalThis so it survives the dev server reloading this module.
const shared = globalThis as { streamcueGroups?: GroupStore };

export function getGroupStore(): GroupStore | null {
  const settings = redisSettings();
  if (settings) return redisStore(settings.url, settings.token);
  if (process.env.NODE_ENV === "production") return null;
  return (shared.streamcueGroups ??= memoryStore());
}

/** Whether to offer swiping with friends at all. */
export function groupsEnabled(): boolean {
  return getGroupStore() !== null;
}
