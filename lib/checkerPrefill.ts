import type { FeeInput } from '@/engine';

/**
 * The fee a page's "Check your … fee" link adds to the checker (`/<state>/?fee=<page slug>#checker`).
 * Only what the page itself settles is pre-selected: the purpose group (what kind of charge it is),
 * never the follow-up answer that decides the result, so the landlord still says what the fee pays
 * for (CLAUDE.md: the name decides nothing; a name pointing at a prohibited item is not a verdict).
 * Ambiguous names get no purpose at all, like the checker's own presets (Checker.tsx PRESETS).
 * Not a client module: server pages read it for their links, the checker reads it on load.
 */
export interface CheckerPrefill {
  /** The fee's name, as the button and the checker's note say it. */
  label: string;
  patch: Partial<FeeInput>;
}

const IL: Record<string, CheckerPrefill> = {
  // §35(c)(1) and (c)(2): the application group asks whether it is the fee itself or an add-on.
  'application-fee': { label: 'Application fee', patch: { name: 'Application fee', frequency: 'one_time', purpose: 'application' } },
  'application-add-on-fee': {
    label: 'Application add-on fee',
    patch: { name: 'Application add-on fee', frequency: 'one_time', purpose: 'application' },
  },
  // §35(c)(3)–(11): the group only; the checker asks which service the fee pays for.
  'lease-renewal-fee': { label: 'Lease renewal fee', patch: { name: 'Lease renewal fee', purpose: 'renewal' } },
  'eviction-notice-fee': { label: 'Eviction notice fee', patch: { name: 'Eviction notice fee', purpose: 'management' } },
  'after-hours-maintenance-fee': {
    label: 'After-hours maintenance fee',
    patch: { name: 'After-hours maintenance fee', purpose: 'maintenance' },
  },
  'landlord-contact-fee': { label: 'Landlord contact fee', patch: { name: 'Landlord contact fee', purpose: 'management' } },
  'maintenance-trip-fee': { label: 'Maintenance trip fee', patch: { name: 'Maintenance trip fee', purpose: 'maintenance' } },
  'maintenance-hotline-fee': { label: 'Maintenance hotline fee', patch: { name: 'Maintenance hotline fee', purpose: 'maintenance' } },
  'routine-maintenance-fee': { label: 'Routine maintenance fee', patch: { name: 'Routine maintenance fee', purpose: 'maintenance' } },
  'pest-control-fee': { label: 'Pest control fee', patch: { name: 'Pest control fee', purpose: 'maintenance' } },
  'move-in-move-out-inspection-fee': {
    label: 'Move-in or move-out inspection fee',
    patch: { name: 'Move-in or move-out inspection fee', purpose: 'maintenance' },
  },
  // Fee guides: the same values as the checker's presets.
  'late-fee': {
    label: 'Late fee',
    patch: { name: 'Late fee', frequency: 'per_occurrence', purpose: 'deposit_movein_late', subPurpose: 'late' },
  },
  'security-deposit': {
    label: 'Security deposit',
    patch: { name: 'Security deposit', frequency: 'one_time', purpose: 'deposit_movein_late', subPurpose: 'deposit' },
  },
  // An administrative fee can pay for anything: no purpose, as in the checker's preset.
  'admin-fee': { label: 'Administrative fee', patch: { name: 'Administrative fee' } },
  'amenity-fee': { label: 'Amenity fee', patch: { name: 'Amenity fee', purpose: 'amenities' } },
};

export const CHECKER_PREFILL: Record<string, Record<string, CheckerPrefill>> = { il: IL };

/**
 * Fees almost every lease has, added with the page's fee when the visitor's list is still empty
 * (user 2026-11-24): amounts blank, purposes as in the checker's presets. The visitor removes the
 * ones they do not charge. Slugs of CHECKER_PREFILL entries.
 */
export const COMMON_FEES: Record<string, string[]> = { il: ['application-fee', 'security-deposit', 'late-fee'] };

/**
 * What a fee page's link adds: the page's fee, unless an unfinished fee of that name is already in the
 * list (then `reuse` names it), and, for an empty list, the common fees other than the page's own.
 */
export function prefillPlan(
  state: string,
  slug: string,
  existing: { id: string; name: string; amount: number | null }[],
): { pageFee: CheckerPrefill; reuse: string | null; add: CheckerPrefill[]; common: CheckerPrefill[] } | null {
  const pageFee = CHECKER_PREFILL[state]?.[slug];
  if (!pageFee) return null;
  const key = (name: string | undefined) => (name ?? '').trim().toLowerCase();
  const reuse = existing.find((f) => key(f.name) === key(pageFee.patch.name) && f.amount === null)?.id ?? null;
  const common =
    existing.length === 0
      ? (COMMON_FEES[state] ?? [])
          .filter((s) => s !== slug)
          .map((s) => CHECKER_PREFILL[state]![s]!)
          .filter((p) => key(p.patch.name) !== key(pageFee.patch.name))
      : [];
  return { pageFee, reuse, add: [...(reuse ? [] : [pageFee]), ...common], common };
}

/** The checker link for a page: with the page's fee when it has one. */
export function checkerHref(state: string, slug?: string): string {
  return slug && CHECKER_PREFILL[state]?.[slug] ? `/${state}/?fee=${encodeURIComponent(slug)}#checker` : `/${state}/#checker`;
}

/** The fee a checker URL asks for (`?fee=<slug>`), or null. Unknown slugs are ignored. */
export function prefillFromSearch(state: string, search: string): { slug: string; prefill: CheckerPrefill } | null {
  const slug = new URLSearchParams(search).get('fee');
  const prefill = slug ? CHECKER_PREFILL[state]?.[slug] : undefined;
  return slug && prefill ? { slug, prefill } : null;
}
