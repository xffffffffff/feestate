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

/** $39, $19.90 */
export function formatUsd(cents: number): string {
  return `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
}

/**
 * "Jan 1, 2027, 12:00 AM CST", for when a promotion ends. Built from parts: Node and browsers
 * separate "12:00 AM" differently, which would break hydration.
 */
export function chicagoDateTime(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/Chicago',
    timeZoneName: 'short',
  }).formatToParts(new Date(iso));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((x) => x.type === type)?.value ?? '';
  return `${part('month')} ${part('day')}, ${part('year')}, ${part('hour')}:${part('minute')} ${part('dayPeriod')} ${part('timeZoneName')}`;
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
