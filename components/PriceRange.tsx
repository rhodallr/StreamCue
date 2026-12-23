import { PRICE_CEILING } from "@/lib/constants";
import { formatPrice } from "@/lib/region";

interface PriceRangeProps {
  min: number;
  max: number;
  onChange: (min: number, max: number) => void;
}

export function PriceRange({ min, max, onChange }: PriceRangeProps) {
  const percent = (price: number) => `${(price / PRICE_CEILING) * 100}%`;
  const upper = `${formatPrice(max)}${max === PRICE_CEILING ? "+" : ""}`;

  return (
    <div role="group" aria-label="Price range">
      <div className="flex justify-between text-sm">
        <span className="text-muted">Price</span>
        <span className="font-medium tabular-nums">
          {formatPrice(min)} to {upper}
        </span>
      </div>
      <div className="relative mt-2 h-6">
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-line" />
        <div
          className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-cue"
          style={{ left: percent(min), right: `calc(100% - ${percent(max)})` }}
        />
        <input
          type="range"
          aria-label="Minimum price"
          aria-valuetext={formatPrice(min)}
          min={0}
          max={PRICE_CEILING}
          value={min}
          onChange={(event) => onChange(Math.min(Number(event.target.value), max), max)}
          // Lifted when both thumbs sit at the top, so the lower one can still be dragged back.
          className={`range-thumb ${min > PRICE_CEILING / 2 ? "z-10" : ""}`}
        />
        <input
          type="range"
          aria-label="Maximum price"
          aria-valuetext={upper}
          min={0}
          max={PRICE_CEILING}
          value={max}
          onChange={(event) => onChange(min, Math.max(Number(event.target.value), min))}
          className="range-thumb"
        />
      </div>
      <p className="mt-1 text-xs text-muted">Prices are typical estimates, not live quotes.</p>
    </div>
  );
}
