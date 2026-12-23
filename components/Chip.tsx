import type { ReactNode } from "react";

interface ChipProps {
  selected: boolean;
  onToggle: () => void;
  children: ReactNode;
  /** Quieter styling for options that match nothing right now. */
  dimmed?: boolean;
  size?: "sm" | "md";
}

export function Chip({ selected, onToggle, children, dimmed = false, size = "md" }: ChipProps) {
  const tone = selected
    ? "border-cue bg-cue/15 text-ink"
    : `border-line bg-surface hover:border-muted/60 hover:bg-raised hover:text-ink ${dimmed ? "text-muted/70" : "text-ink/90"}`;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onToggle}
      className={`inline-flex items-center gap-2 rounded-full border font-medium transition-colors ${
        size === "sm" ? "px-3 py-1.5 text-sm" : "px-4 py-2"
      } ${tone}`}
    >
      {children}
    </button>
  );
}
