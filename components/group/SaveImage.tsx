"use client";

import { Download, LoaderCircle, Share2 } from "lucide-react";
import { useState } from "react";
import type { Recommendation } from "@/types";
import type { BridgePick } from "@/types/group";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/group/styles";
import { drawMatchImage } from "@/lib/group/image";

const FILE_NAME = "streamcue-matches.png";

function canShareImages(): boolean {
  return Boolean(navigator.canShare?.({ files: [new File([], FILE_NAME, { type: "image/png" })] }));
}

function download(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = FILE_NAME;
  link.click();
  // Some browsers read the file after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

interface SaveImageProps {
  names: readonly string[];
  matches: readonly Recommendation[];
  pick: BridgePick | null;
}

export function SaveImage(props: SaveImageProps) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function save(deliver: (blob: Blob) => void | Promise<void>) {
    setBusy(true);
    setFailed(false);
    try {
      await deliver(await drawMatchImage(props));
    } catch (error) {
      // Closing the share sheet is not a failure.
      setFailed(!(error instanceof DOMException && error.name === "AbortError"));
    }
    setBusy(false);
  }

  return (
    <>
      <button type="button" onClick={() => save(download)} disabled={busy} className={PRIMARY_BUTTON}>
        {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Download className="size-4" aria-hidden="true" />}
        Download as image
      </button>
      {canShareImages() && (
        <button
          type="button"
          onClick={() => save((blob) => navigator.share({ files: [new File([blob], FILE_NAME, { type: "image/png" })] }))}
          disabled={busy}
          className={SECONDARY_BUTTON}
        >
          <Share2 className="size-4" aria-hidden="true" />
          Share image
        </button>
      )}
      {failed && (
        <p role="alert" className="w-full text-sm font-medium text-cue">
          The image couldn’t be made. Try again in a moment.
        </p>
      )}
    </>
  );
}
