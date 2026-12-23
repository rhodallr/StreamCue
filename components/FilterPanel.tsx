import type { ReactNode } from "react";
import type { Filters, Genre, PlatformId } from "@/types";
import { Chip } from "@/components/Chip";
import { PriceRange } from "@/components/PriceRange";
import { GENRES, REGION_PLATFORMS } from "@/lib/constants";

interface FilterPanelProps {
  filters: Filters;
  onChange: (filters: Filters) => void;
  /** What the current results contain, so options that match nothing can be dimmed. */
  presentPlatforms: ReadonlySet<PlatformId>;
  presentGenres: ReadonlySet<Genre>;
}

interface Option<T extends string> {
  value: T;
  label: string;
}

const AVAILABILITY: readonly Option<Filters["availability"]>[] = [
  { value: "all", label: "All" },
  { value: "included", label: "Included with subscription" },
  { value: "paid", label: "Rent or buy" },
];

const FORMATS: readonly Option<Filters["format"]>[] = [
  { value: "all", label: "All" },
  { value: "movie", label: "Movies" },
  { value: "tv", label: "TV series" },
];

function toggle<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-2.5 text-sm font-semibold">{label}</legend>
      {children}
    </fieldset>
  );
}

function RadioList<T extends string>({
  name,
  options,
  value,
  onChange,
}: {
  name: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex flex-col gap-0.5 rounded-xl border border-line bg-surface p-1">
      {options.map((option) => (
        <label
          key={option.value}
          className="cursor-pointer rounded-lg px-3 py-2 text-sm font-medium text-muted transition-colors hover:text-ink has-checked:bg-line has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:outline-cue"
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
            className="sr-only"
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}

export function FilterPanel({ filters, onChange, presentPlatforms, presentGenres }: FilterPanelProps) {
  return (
    <div className="space-y-7">
      <Group label="Streaming platforms">
        <div className="flex flex-wrap gap-2">
          {REGION_PLATFORMS.map((platform) => (
            <Chip
              key={platform.id}
              size="sm"
              selected={filters.platforms.includes(platform.id)}
              dimmed={!presentPlatforms.has(platform.id)}
              onToggle={() => onChange({ ...filters, platforms: toggle(filters.platforms, platform.id) })}
            >
              <span className="size-2 rounded-full" style={{ backgroundColor: platform.color }} aria-hidden="true" />
              {platform.label}
            </Chip>
          ))}
        </div>
      </Group>

      <Group label="Availability">
        <RadioList
          name="availability"
          options={AVAILABILITY}
          value={filters.availability}
          onChange={(availability) => onChange({ ...filters, availability })}
        />
        {filters.availability === "paid" && (
          <div className="mt-4">
            <PriceRange
              min={filters.minPrice}
              max={filters.maxPrice}
              onChange={(minPrice, maxPrice) => onChange({ ...filters, minPrice, maxPrice })}
            />
          </div>
        )}
      </Group>

      <Group label="Format">
        <RadioList
          name="format"
          options={FORMATS}
          value={filters.format}
          onChange={(format) => onChange({ ...filters, format })}
        />
      </Group>

      <Group label="Genre">
        <div className="flex flex-wrap gap-2">
          {GENRES.map((genre) => (
            <Chip
              key={genre}
              size="sm"
              selected={filters.genres.includes(genre)}
              dimmed={!presentGenres.has(genre)}
              onToggle={() => onChange({ ...filters, genres: toggle(filters.genres, genre) })}
            >
              {genre}
            </Chip>
          ))}
        </div>
      </Group>
    </div>
  );
}
