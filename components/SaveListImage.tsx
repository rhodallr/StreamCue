import type { Recommendation } from "@/types";
import { SaveImage } from "@/components/SaveImage";

/** More than this and the posters are too small to read on a phone. */
const MAX_TITLES = 24;

/** Buttons to keep or send the saved list as a picture. */
export function SaveListImage({ saved }: { saved: readonly Recommendation[] }) {
  const shown = saved.slice(0, MAX_TITLES);
  const count = shown.length < saved.length ? `${shown.length} of ${saved.length} titles` : `${shown.length} ${shown.length === 1 ? "title" : "titles"}`;
  return <SaveImage headline="My watchlist" summary={`${count} to watch next`} items={shown} fileName="streamcue-watchlist.png" secondary />;
}
