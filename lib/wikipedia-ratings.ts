import "server-only";

import type { MediaType } from "@/types";
import { readTomatometer, type Tomatometer } from "@/lib/tomatometer";

const WEEK = 7 * 24 * 60 * 60;
/** Wikimedia turns requests away when they come too fast, so wait and try again. */
const RETRY_DELAYS_MS = [600, 1800];

interface Entity {
  sitelinks?: { enwiki?: { title: string } };
  claims?: { P1258?: { mainsnak: { datavalue?: { value: string } } }[] };
}

async function query<T>(host: "en.wikipedia.org" | "www.wikidata.org", params: Record<string, string>): Promise<T> {
  const url = `https://${host}/w/api.php?${new URLSearchParams({ format: "json", formatversion: "2", ...params })}`;
  const request = () =>
    fetch(url, {
      headers: { "user-agent": "StreamCue/1.0 (film and TV ratings)" },
      next: { revalidate: WEEK },
      signal: AbortSignal.timeout(6000),
    });
  let response = await request();
  for (const delay of RETRY_DELAYS_MS) {
    if (response.status !== 429 && response.status < 500) break;
    await new Promise((resolve) => setTimeout(resolve, delay));
    response = await request();
  }
  if (!response.ok) throw new Error(`${host} responded ${response.status}`);
  return (await response.json()) as T;
}

async function findEntityId(imdbId: string): Promise<string | null> {
  const body = await query<{ query?: { search?: { title: string }[] } }>("www.wikidata.org", {
    action: "query",
    list: "search",
    srsearch: `haswbstatement:P345=${imdbId}`,
    srlimit: "1",
  });
  return body.query?.search?.[0]?.title ?? null;
}

/**
 * OMDb has no Rotten Tomatoes scores for series, but Wikipedia quotes them for most. Wikidata ties the
 * IMDb id to the exact article, so titles that share a name can't be mixed up.
 */
export async function getWikipediaTomatometer(
  imdbId: string,
  wikidataId: string | null,
  type: MediaType,
): Promise<{ tomatometer: Tomatometer | null; url: string | null }> {
  const id = wikidataId ?? (await findEntityId(imdbId));
  if (!id) return { tomatometer: null, url: null };

  const { entities } = await query<{ entities?: Record<string, Entity> }>("www.wikidata.org", {
    action: "wbgetentities",
    ids: id,
    props: "sitelinks|claims",
    sitefilter: "enwiki",
  });
  const entity = entities?.[id];
  const page = entity?.claims?.P1258?.[0]?.mainsnak.datavalue?.value;
  const url = page ? `https://www.rottentomatoes.com/${page}` : null;
  const article = entity?.sitelinks?.enwiki?.title;
  if (!article) return { tomatometer: null, url };

  const body = await query<{ query?: { pages?: { revisions?: { slots: { main: { content: string } } }[] }[] } }>(
    "en.wikipedia.org",
    { action: "query", prop: "revisions", rvprop: "content", rvslots: "main", redirects: "1", titles: article },
  );
  const source = body.query?.pages?.[0]?.revisions?.[0]?.slots.main.content;
  return { tomatometer: source ? readTomatometer(source, type) : null, url };
}
