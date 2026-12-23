interface RegionConfig {
  code: string;
  locale: string;
  currency: string;
  /** Typical digital rental and purchase prices, used because TMDB doesn't supply prices. */
  typicalPrice: { rent: number; buy: number };
}

const REGIONS: Record<string, Omit<RegionConfig, "code">> = {
  GB: { locale: "en-GB", currency: "GBP", typicalPrice: { rent: 3.49, buy: 7.99 } },
  US: { locale: "en-US", currency: "USD", typicalPrice: { rent: 3.99, buy: 9.99 } },
  IE: { locale: "en-IE", currency: "EUR", typicalPrice: { rent: 3.99, buy: 9.99 } },
  CA: { locale: "en-CA", currency: "CAD", typicalPrice: { rent: 4.99, buy: 14.99 } },
  AU: { locale: "en-AU", currency: "AUD", typicalPrice: { rent: 4.99, buy: 14.99 } },
};

const DEFAULT_REGION = "GB";

function resolveRegion(): RegionConfig {
  const requested = (process.env.NEXT_PUBLIC_REGION ?? "").trim().toUpperCase();
  const code = /^[A-Z]{2}$/.test(requested) ? requested : DEFAULT_REGION;
  const known = REGIONS[code];
  if (known) return { code, ...known };
  // Unlisted countries still get correct availability; prices are shown in US dollars.
  return { code, locale: "en-US", currency: "USD", typicalPrice: { rent: 3.99, buy: 9.99 } };
}

export const REGION = resolveRegion();

export function formatPrice(amount: number): string {
  return new Intl.NumberFormat(REGION.locale, {
    style: "currency",
    currency: REGION.currency,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}
