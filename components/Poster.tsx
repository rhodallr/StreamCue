"use client";

import Image from "next/image";
import { useState } from "react";

interface PosterProps {
  title: string;
  url: string | null;
  sizes: string;
  /** `thumb` shows initials instead of the full title when there's no artwork. */
  variant?: "full" | "thumb";
}

function hueFor(title: string): number {
  let hash = 0;
  for (const char of title) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 360;
  return hash;
}

function initials(title: string): string {
  const words = title.replace(/^(the|a|an) /i, "").split(/\s+/);
  return words.slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join("");
}

/** Fills its positioned parent. Falls back to a typographic poster when artwork is missing or fails. */
export function Poster({ title, url, sizes, variant = "full" }: PosterProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (url && url !== failedUrl) {
    return (
      <Image
        src={url}
        alt=""
        fill
        sizes={sizes}
        className="object-cover"
        onError={() => setFailedUrl(url)}
      />
    );
  }

  const hue = hueFor(title);
  return (
    <div
      aria-hidden="true"
      className={`absolute inset-0 flex overflow-hidden ${variant === "full" ? "items-end p-2.5 sm:p-4" : "items-center justify-center"}`}
      style={{ background: `linear-gradient(160deg, hsl(${hue} 26% 30%), hsl(${(hue + 30) % 360} 32% 12%))` }}
    >
      {variant === "full" ? (
        <>
          <span className="absolute top-3 right-3 size-2 rounded-full bg-cue sm:top-4 sm:right-4 sm:size-3" />
          <span className="text-2xl leading-none font-extrabold tracking-tight text-balance text-white/90 max-sm:text-sm">
            {title}
          </span>
        </>
      ) : (
        <span className="text-xs font-bold text-white/85">{initials(title)}</span>
      )}
    </div>
  );
}
