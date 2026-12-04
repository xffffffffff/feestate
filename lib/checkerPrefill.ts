import type { FeeInput, Location } from '@/engine';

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
  // Calculators (2026-12-04): the same fee as their guide; the Cook County deposit page also chooses
  // the place (LOCAL_PREFILL). The late fee calculator's own button adds the place the visitor picked.
  'late-fee-calculator': {
    label: 'Late fee',
    patch: { name: 'Late fee', frequency: 'per_occurrence', purpose: 'deposit_movein_late', subPurpose: 'late' },
  },
  'cook-county-security-deposit': {
    label: 'Security deposit',
    patch: { name: 'Security deposit', frequency: 'one_time', purpose: 'deposit_movein_late', subPurpose: 'deposit' },
  },
  'move-in-fee': {
    label: 'Move-in fee',
    patch: { name: 'Move-in fee', frequency: 'one_time', purpose: 'deposit_movein_late', subPurpose: 'move_in' },
  },
  // An administrative fee can pay for anything: no purpose, as in the checker's preset.
  'admin-fee': { label: 'Administrative fee', patch: { name: 'Administrative fee' } },
  'amenity-fee': { label: 'Amenity fee', patch: { name: 'Amenity fee', purpose: 'amenities' } },
  // Added 2026-11-26. Utility charges have no checker preset; the group is all the page settles.
  'utility-fee': { label: 'Utility charge', patch: { name: 'Utility charge', frequency: 'monthly', purpose: 'utilities' } },
  'pet-fee': { label: 'Pet fee', patch: { name: 'Pet fee', frequency: 'monthly', purpose: 'amenities' } },
  // Added 2026-11-28. The rules have no insurance group (user's choice: page only), so no purpose:
  // the charge stays unchecked, as the page says.
  'renters-insurance': { label: 'Renters insurance charge', patch: { name: 'Renters insurance charge' } },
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

/**
 * Local pages (user 2026-11-24): their checker link answers "Where is the property?" with the place
 * the page is about (`?loc=<location>`). The checker sets it only when that question is unanswered;
 * otherwise it offers to switch.
 */
export interface LocalPrefill {
  location: Location;
  /** As a sentence names it: "Chicago", "suburban Cook County". */
  label: string;
}
export const LOCAL_PREFILL: Record<string, Record<string, LocalPrefill>> = {
  il: {
    'chicago-rlto': { location: 'chicago', label: 'Chicago' },
    'cook-county-rtlo': { location: 'cook', label: 'suburban Cook County' },
    'cook-county-security-deposit': { location: 'cook', label: 'suburban Cook County' },
  },
};

/**
 * A checker link with a fee (a CHECKER_PREFILL slug) and/or a place (a location a local page links
 * to). The checker reads both (components/checker/Checker.tsx); unknown values are ignored there.
 */
export function checkerLink(state: string, { fee, loc }: { fee?: string; loc?: Location }): string {
  const q = new URLSearchParams();
  if (fee) q.set('fee', fee);
  if (loc) q.set('loc', loc);
  const search = q.toString();
  return `/${state}/${search ? `?${search}` : ''}#checker`;
}

/**
 * The checker link for a page: with the page's fee, the page's place, or both (a local page about one
 * fee, such as the Cook County security deposit page).
 */
export function checkerHref(state: string, slug?: string): string {
  const fee = slug && CHECKER_PREFILL[state]?.[slug] ? slug : undefined;
  const place = slug ? LOCAL_PREFILL[state]?.[slug] : undefined;
  return checkerLink(state, { fee, loc: place?.location });
}

/** The place a checker URL asks for (`?loc=<location>`), or null. Only places a local page links to. */
export function locationFromSearch(state: string, search: string): LocalPrefill | null {
  const loc = new URLSearchParams(search).get('loc');
  return Object.values(LOCAL_PREFILL[state] ?? {}).find((p) => p.location === loc) ?? null;
}

/** The fee a checker URL asks for (`?fee=<slug>`), or null. Unknown slugs are ignored. */
export function prefillFromSearch(state: string, search: string): { slug: string; prefill: CheckerPrefill } | null {
  const slug = new URLSearchParams(search).get('fee');
  const prefill = slug ? CHECKER_PREFILL[state]?.[slug] : undefined;
  return slug && prefill ? { slug, prefill } : null;
}
