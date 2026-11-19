// Prices read from /api/config. The build reads them once so the static HTML shows the same price
// and promotion as the live site; in the browser the answer at page load still wins.
// No imports and no 'use client': next.config.ts loads this file too.

export interface ProductPrice {
  cents: number;
  regularCents: number;
  promo: { label: string; endsAt: string } | null;
}

export type PriceList = Record<string, ProductPrice>;

const isCents = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;

/** The usable prices in a /api/config answer. Anything malformed is left out. */
export function pricesFromConfig(config: unknown): PriceList {
  const products = (config as { products?: unknown } | null)?.products;
  if (!Array.isArray(products)) return {};
  const prices: PriceList = {};
  for (const raw of products) {
    const p = raw as { id?: unknown; amount?: unknown; regularAmount?: unknown; promo?: { label?: unknown; endsAt?: unknown } | null };
    if (typeof p?.id !== 'string' || !isCents(p.amount)) continue;
    const regularCents = isCents(p.regularAmount) ? p.regularAmount : p.amount;
    const label = p.promo?.label;
    const endsAt = p.promo?.endsAt;
    const validPromo =
      p.amount < regularCents && typeof label === 'string' && typeof endsAt === 'string' && !Number.isNaN(Date.parse(endsAt));
    prices[p.id] = { cents: p.amount, regularCents, promo: validPromo ? { label, endsAt } : null };
  }
  return prices;
}

/** A promotion that has ended goes back to the regular price. */
export function withoutExpiredPromos(prices: PriceList, now: number): PriceList {
  return Object.fromEntries(
    Object.entries(prices).map(([id, p]) => [
      id,
      p.promo && Date.parse(p.promo.endsAt) <= now ? { cents: p.regularCents, regularCents: p.regularCents, promo: null } : p,
    ]),
  );
}

/** Reads the value next.config.ts put into NEXT_PUBLIC_BUILD_PRICES. */
export function parseBuildPrices(raw: string | undefined): PriceList {
  if (!raw) return {};
  try {
    return JSON.parse(raw) as PriceList;
  } catch {
    return {};
  }
}
