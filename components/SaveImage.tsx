"use client";

import { Download, LoaderCircle, Share2 } from "lucide-react";
import { useState } from "react";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/styles";
import { drawListImage, type ListImageOptions } from "@/lib/list-image";

function canShareImages(): boolean {
  return Boolean(navigator.canShare?.({ files: [new File([], "list.png", { type: "image/png" })] }));
}

function download(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // Some browsers read the file after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

interface SaveImageProps extends ListImageOptions {
  fileName: string;
  /** For places where something else is the main action. */
  secondary?: boolean;
}

export function SaveImage({ fileName, secondary = false, ...image }: SaveImageProps) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function save(deliver: (blob: Blob) => void | Promise<void>) {
    setBusy(true);
    setFailed(false);
    try {
      await deliver(await drawListImage(image));
    } catch (error) {
      // Closing the share sheet is not a failure.
      setFailed(!(error instanceof DOMException && error.name === "AbortError"));
    }
    setBusy(false);
  }

  return (
    <>
      <button type="button" onClick={() => save((blob) => download(blob, fileName))} disabled={busy} className={secondary ? SECONDARY_BUTTON : PRIMARY_BUTTON}>
        {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Download className="size-4" aria-hidden="true" />}
        Download as image
      </button>
      {canShareImages() && (
        <button
          type="button"
          onClick={() => save((blob) => navigator.share({ files: [new File([blob], fileName, { type: "image/png" })] }))}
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
