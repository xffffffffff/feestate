import type { LocalLimit } from './types';

// The arithmetic of the local fee limits in rules/<state>/local.json, in one place: the checker
// (evaluate.ts), the local card (documents.ts), the guides' tables and figures, and the calculators
// on the late fee and Cook County deposit pages all use these, so a page cannot drift from a result.

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** The highest late fee per month under a `late_formula` limit: base, plus rate × the rent above the threshold. */
export function lateFeeLimit(limit: Pick<LocalLimit, 'base' | 'threshold' | 'rate'>, rent: number): number {
  return round2((limit.base ?? 0) + (limit.rate ?? 0) * Math.max(0, rent - (limit.threshold ?? 0)));
}

/** The highest deposit under a `months_cap` limit: that many months of rent. */
export function depositLimit(limit: Pick<LocalLimit, 'months'>, rent: number): number {
  return round2((limit.months ?? 0) * rent);
}

/** The formula of a `late_formula` limit in words: "$10 per month for the first $500 of monthly rent, plus 5% per month of the rent above $500". */
export function lateFormulaText(limit: Pick<LocalLimit, 'base' | 'threshold' | 'rate'>, money: (n: number) => string): string {
  const threshold = money(limit.threshold ?? 0);
  return `${money(limit.base ?? 0)} per month for the first ${threshold} of monthly rent, plus ${round2((limit.rate ?? 0) * 100)}% per month of the rent above ${threshold}`;
}

/**
 * The late charges on one month's rent, added up: a flat fee, a percentage of the rent and a daily
 * charge for a number of days. The local limits are for all of them together (local pages, "Late fees").
 */
export interface LateCharges {
  flat: number | null;
  /** Percent of the monthly rent, e.g. 5 for 5%. */
  percent: number | null;
  daily: number | null;
  days: number | null;
}

export function lateChargesTotal(c: LateCharges, rent: number): number {
  return round2((c.flat ?? 0) + ((c.percent ?? 0) / 100) * rent + (c.daily ?? 0) * (c.days ?? 0));
}

/**
 * With a daily charge, the most days of it that keep the total within the limit: 0 when even one day
 * goes over (or the flat and percentage parts alone already do), null without a daily charge.
 */
export function lastDayWithin(c: LateCharges, rent: number, limit: number): number | null {
  if (!c.daily || c.daily <= 0) return null;
  const fixed = lateChargesTotal({ ...c, daily: 0, days: 0 }, rent);
  if (fixed > limit) return 0;
  // Cents, to keep $0.10 × 3 from landing a hair above $0.30.
  return Math.floor(Math.round((limit - fixed) * 100) / Math.round(c.daily * 100));
}

/**
 * Suburban Cook County lets the part of a deposit above one month's rent be paid in up to six equal
 * installments (§ 42-111(b), in local.json's confirm text; tests/local-pages.test.ts ties the numbers
 * to it). The split for a deposit within the cap; null when nothing is above one month's rent.
 */
export function depositInstallments(deposit: number, rent: number, count: number): { above: number; each: number; exact: boolean } | null {
  const above = round2(deposit - rent);
  if (above <= 0 || count < 1) return null;
  const each = round2(above / count);
  return { above, each, exact: round2(each * count) === above };
}
