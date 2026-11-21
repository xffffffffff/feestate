import { longDate, money, whenCharged } from './format';
import type { ApplicabilityOutcome, FeeInput, FeeResult, Ruleset } from './types';

// A small block model shared by the on-screen preview, the print view and the Word export.
// Pure data: no React, no docx. Everything a document says is decided here and tested here.

export type Align = 'l' | 'r';

export type Block =
  | { t: 'title'; text: string; kicker?: string }
  | { t: 'h'; text: string }
  | { t: 'p'; text: string; bold?: boolean; small?: boolean }
  | { t: 'list'; items: string[] }
  | { t: 'fields'; rows: [string, string][] }
  /** `foot` is a totals row; `align` is per column (amounts are right-aligned). */
  | { t: 'table'; head: string[]; rows: string[][]; align?: Align[]; foot?: string[] }
  /** Headline figures shown as a row of boxes. */
  | { t: 'summary'; items: [string, string][] }
  /** A labelled statement set apart from the body (utilities). */
  | { t: 'callout'; label: string; text: string }
  | { t: 'sign'; lines: string[] }
  /** Small print at the foot of the page. */
  | { t: 'footer'; text: string }
  | { t: 'space' };

export interface DocModel {
  id: string;
  title: string;
  filename: string;
  /** Shown as a ribbon on screen and in print; empty when the document has no open issue. */
  watermark: string | null;
  blocks: Block[];
  /** For the landlord, not part of the page: shown with the download and print buttons, kept in the Word file's description. */
  deliveryNote?: string;
}

export interface PartyInfo {
  landlord: string;
  tenants: string;
  address: string;
  unit: string;
  leaseStart: string;
  leaseEnd: string;
  monthlyRent: number | null;
}

export interface UtilitiesInfo {
  mode: 'all' | 'some' | 'none' | null;
  included: string;
  tenantPays: string;
}

/** 'lease_first' (fee page before the Safer Homes summary) was dropped on 2026-11-16 after IDHR's reply. */
export type PageOrder = 'summary_first' | 'undecided';

export interface FirstPageOptions {
  pageOrder: PageOrder;
  includeOptional: boolean;
  includeAck: boolean;
  /**
   * The landlord confirmed the lease has no non-optional fees. Only used while the fee list has
   * none: the page then says so instead of leaving a placeholder. An empty list alone is never
   * read as "no fees".
   */
  noNonOptionalFees: boolean;
}

export function emptyParty(): PartyInfo {
  return { landlord: '', tenants: '', address: '', unit: '', leaseStart: '', leaseEnd: '', monthlyRent: null };
}
/**
 * Optional fees are listed by default: §35(b)'s second sentence says "a fee", so whether an optional
 * fee left off the first page can be collected is not assured (Illinois attorney, 2026-11-21).
 */
export function emptyFirstPageOptions(): FirstPageOptions {
  return { pageOrder: 'undecided', includeOptional: true, includeAck: true, noNonOptionalFees: false };
}

/**
 * What the document itself says about where it sits relative to the Summary of Rights for Safer
 * Homes. Nothing (Illinois attorney's advice, 2026-11-19): the page no longer calls itself "page 1";
 * the order and what is unresolved go in the delivery note, shown before download or print.
 */
export const PAGE_ORDER_LINE: Record<PageOrder, string | null> = {
  summary_first: null,
  undecided: null,
};

/** A fee kept out of every document until the landlord settles it in the fee check. */
export interface HeldFee {
  fee: FeeInput;
  /** Why, in a few words: the check's headline, or the fact that is missing. */
  reason: string;
}

/** What the fee check says about the application fee, for section 5 of the addendum. */
export type ApplicationFacts =
  | { kind: 'none' }
  | { kind: 'within'; total: number }
  | { kind: 'exception'; total: number }
  /** unresolved: the check has not cleared it; several: more than one charge, confirmed as separate; prohibited: left out. */
  | { kind: 'open'; why: 'unresolved' | 'several' | 'prohibited' };

export interface FeeGroups {
  /** Non-optional, settled by the check (amount, frequency, optional = no): these go on the first page. */
  nonOptional: FeeInput[];
  /**
   * Refundable security deposits, settled like a non-optional fee: on a line of their own, never in a
   * fee total (Illinois attorney, 2026-11-21: classify a payment by how it operates).
   */
  deposits: FeeInput[];
  /** Not a fee for any list: repair of tenant-caused damage at actual cost, described in the lease instead. */
  leaseTerms: FeeInput[];
  /** Optional = yes, with amount and frequency. */
  optional: FeeInput[];
  /** Marked prohibited by the check: never disclosed, never charged, in no document. */
  prohibited: FeeInput[];
  /** Not in any fee table, total or wording until settled: not yet classified, over a limit, facts missing. */
  held: HeldFee[];
  /** Charged before a lease exists; handled by the (c)(1) cap, not by the first page. Not prohibited. */
  application: FeeInput[];
  /** Section 5 of the addendum, read from the check's results (never recomputed here). */
  applicationFacts: ApplicationFacts;
}

/**
 * Sorts the fee list for the documents from the check's own results. A document never states a
 * fee the check has not settled: anything not yet classified, over a limit, or missing the amount,
 * how often it is charged or whether it is optional is held back and listed on screen instead.
 */
export function groupFees(fees: FeeInput[], results: FeeResult[]): FeeGroups {
  const byId = new Map(results.map((r) => [r.feeId, r]));
  const g: FeeGroups = { nonOptional: [], deposits: [], leaseTerms: [], optional: [], prohibited: [], held: [], application: [], applicationFacts: { kind: 'none' } };
  for (const fee of fees) {
    if (!fee.name.trim()) continue;
    const r = byId.get(fee.id);
    if (!r) {
      g.held.push({ fee, reason: 'not checked yet' });
      continue;
    }
    if (r.status === 'prohibited') {
      g.prohibited.push(fee);
      continue;
    }
    if (fee.purpose === 'application') {
      g.application.push(fee);
      continue;
    }
    if (r.flags.includes('lease_term_only')) {
      g.leaseTerms.push(fee);
      continue;
    }
    if (r.status === 'unknown' || r.status === 'conditional') {
      g.held.push({ fee, reason: r.headline });
      continue;
    }
    const missing = [fee.amount === null ? 'amount' : '', fee.frequency === null ? 'how often it is charged' : ''].filter(Boolean);
    if (missing.length) g.held.push({ fee, reason: `${missing.join(' and ')} missing` });
    else if (fee.optional === true) g.optional.push(fee);
    else if (fee.optional === false) (isDeposit(fee) ? g.deposits : g.nonOptional).push(fee);
    else g.held.push({ fee, reason: 'not yet said whether the tenant can decline it (optional)' });
  }
  g.applicationFacts = applicationFactsFrom(g, byId);
  return g;
}

export function isDeposit(fee: FeeInput): boolean {
  return fee.purpose === 'deposit_movein_late' && fee.subPurpose === 'deposit';
}

function applicationFactsFrom(g: FeeGroups, byId: Map<string, FeeResult>): ApplicationFacts {
  const apps = g.application;
  if (apps.length === 0) {
    return g.prohibited.some((f) => f.purpose === 'application') ? { kind: 'open', why: 'prohibited' } : { kind: 'none' };
  }
  const statuses = apps.map((f) => byId.get(f.id)?.status);
  if (statuses.some((s) => s !== 'clear' && s !== 'disclose')) return { kind: 'open', why: 'unresolved' };
  if (apps.length > 1) return { kind: 'open', why: 'several' };
  // One charge the check has settled: within the cap (clear), or the exception reported met with
  // the bill not above the receipt (disclose).
  const only = apps[0]!;
  return statuses[0] === 'clear' ? { kind: 'within', total: only.amount ?? 0 } : { kind: 'exception', total: only.amount ?? 0 };
}

export function utilitiesSentence(u: UtilitiesInfo): string | null {
  if (u.mode === 'all') return 'All utilities are included in the rent.';
  if (u.mode === 'none') {
    return `No utilities are included in the rent.${u.tenantPays.trim() ? ` Tenant pays: ${u.tenantPays.trim()}.` : ''}`;
  }
  if (u.mode === 'some') {
    const inc = u.included.trim() || '[list the utilities included]';
    const pays = u.tenantPays.trim() || '[list the utilities the tenant pays]';
    return `Rent includes: ${inc}. Tenant pays: ${pays}.`;
  }
  return null;
}

function sum(fees: FeeInput[]): number {
  return fees.reduce((n, f) => n + (f.amount ?? 0), 0);
}
function feeRows(fees: FeeInput[]): string[][] {
  return fees.map((f) => [f.name.trim(), money(f.amount), whenCharged(f)]);
}
/** For a fee charged only when something happens: the trigger itself. */
function triggerRows(fees: FeeInput[]): string[][] {
  return fees.map((f) => [f.name.trim(), money(f.amount), (f.trigger ?? '').trim() || '[State when it applies]']);
}
const DEPOSIT_TERMS = 'Refundable, less deductions the lease and applicable law allow';
function premises(p: PartyInfo): string {
  const parts = [p.address.trim(), p.unit.trim() ? `Unit ${p.unit.trim()}` : ''].filter(Boolean);
  return parts.join(', ');
}
function term(p: PartyInfo): string {
  if (p.leaseStart.trim() && p.leaseEnd.trim()) return `${p.leaseStart.trim()} to ${p.leaseEnd.trim()}`;
  return p.leaseStart.trim() || p.leaseEnd.trim();
}
function partyFields(p: PartyInfo, withRent: boolean): [string, string][] {
  const rows: [string, string][] = [
    ['Landlord', p.landlord.trim() || '______________________________'],
    ['Tenant(s)', p.tenants.trim() || '______________________________'],
    ['Premises', premises(p) || '______________________________'],
    ['Lease term', term(p) || '______________ to ______________'],
  ];
  if (withRent && p.monthlyRent !== null) rows.push(['Monthly rent', money(p.monthlyRent)]);
  return rows;
}

/** Open items about the fee list itself, shared by every document built from it. */
export function feeListIssues(args: { groups: FeeGroups; utilities: UtilitiesInfo }): string[] {
  const { groups, utilities } = args;
  const issues: string[] = [];
  for (const h of groups.held) {
    issues.push(`Left out of this document until you settle it in the fee check — ${h.fee.name.trim()}: ${h.reason}.`);
  }
  if (groups.held.length) {
    issues.push(
      'Before you hand over the lease, list each fee above that you will still charge as non-optional, or stop charging it. Under §35(b), a tenant is not liable for a non-optional fee left off the first page of a covered lease.',
    );
  }
  for (const f of groups.leaseTerms) {
    issues.push(
      `Not on the fee list — ${f.name.trim()}: repair of damage the tenant caused is charged at the actual, documented cost. Describe the tenant's liability for damage in the lease itself.`,
    );
  }
  if (utilitiesSentence(utilities) === null) issues.push('No statement yet on whether rent includes utilities.');
  if (utilities.mode === 'some' && (!utilities.included.trim() || !utilities.tenantPays.trim())) {
    issues.push('List which utilities are included and which the tenant pays.');
  }
  return issues;
}

/** Everything that should stop a landlord from treating the first page as final. */
export function firstPageIssues(args: {
  groups: FeeGroups;
  utilities: UtilitiesInfo;
  options: FirstPageOptions;
}): string[] {
  const { groups, utilities, options } = args;
  const issues: string[] = [];
  if (groups.nonOptional.length === 0 && groups.held.length === 0 && !options.noNonOptionalFees) {
    issues.push('No non-optional fees are listed. If the lease has none, confirm that on the first-page generator; otherwise add them in the fee checker.');
  }
  issues.push(...feeListIssues({ groups, utilities }));
  const app = groups.applicationFacts;
  if (app.kind === 'open' && app.why !== 'prohibited') {
    issues.push(
      app.why === 'several'
        ? 'Application fee line: your list has more than one application charge. State what this tenant paid before signing.'
        : 'Application fee line: the fee check has not cleared the application fee in your list. Settle it there first.',
    );
  }
  if (options.pageOrder === 'undecided') {
    issues.push('Page order not chosen: decide how this page sits with the Summary of Rights for Safer Homes.');
  }
  return issues;
}

/**
 * Whether the section covers the lease a document is for: the checker's applicability outcome,
 * or null when it has not been answered. Said only in what the landlord reads (the wording pack,
 * the report), never on a document handed to the tenant (Illinois attorney's advice, 2026-11-19:
 * §35(b) asks for the fees, not a coverage statement; a landlord's answers alone do not establish
 * an exemption).
 */
export type DocScope = ApplicabilityOutcome | null;

/** One sentence on the section's reach, for the landlord: the wording pack's introduction. */
export function scopeSentence(scope: DocScope, rs: Ruleset, part = '(b)'): string {
  const cite = `${rs.meta.statute.citation}${part}`;
  const eff = longDate(rs.meta.statute.effectiveDate);
  switch (scope) {
    case 'covered':
      return `Required on the first page of the lease by ${cite}.`;
    case 'boundary':
      return `Prepared under ${cite}. The lease is entered into on ${eff}, the section's effective date; the page is prepared as if the section applies.`;
    case 'not_yet_covered':
      return `Prepared voluntarily in the form of ${cite}. The section applies to leases entered into after ${eff}.`;
    case 'exempt':
      return `Prepared voluntarily in the form of ${cite}. The landlord reports the property as owner-occupied with six or fewer units, which the section exempts.`;
    default:
      return `Prepared in the form of ${cite}. Whether the section applies to this lease has not been confirmed.`;
  }
}

/** The first page's title: neutral, the same whether or not the section covers the lease. */
export const FIRST_PAGE_TITLE = 'Schedule of Non-Optional Rental Fees';

export function buildFirstPage(args: {
  party: PartyInfo;
  groups: FeeGroups;
  utilities: UtilitiesInfo;
  options: FirstPageOptions;
  rs: Ruleset;
  /** Overrides the DRAFT mark (used for the example page). */
  watermark?: string;
  /** Set by the state's first-page policy. false: never marked DRAFT, open items or not. Default true. */
  markDraft?: boolean;
  /** From the state's first-page policy. */
  deliveryNote?: string;
}): DocModel {
  const { party, groups, utilities, options, rs } = args;
  const issues = firstPageIssues({ groups, utilities, options });

  const oneTime = groups.nonOptional.filter((f) => f.frequency === 'one_time');
  const monthly = groups.nonOptional.filter((f) => f.frequency === 'monthly');
  const annual = groups.nonOptional.filter((f) => f.frequency === 'annual');
  const perUse = groups.nonOptional.filter((f) => f.frequency === 'per_occurrence');
  const head = ['Fee', 'Amount', 'When charged'];
  const align: Align[] = ['l', 'r', 'l'];
  // A total is stated only for a settled list: with fees still held back it would not be the total.
  const complete = groups.held.length === 0;
  const known = (list: FeeInput[]) => complete && list.length > 0 && list.every((f) => f.amount !== null);
  const noneConfirmed = options.noNonOptionalFees && complete;

  const blocks: Block[] = [
    // A neutral title, and no statement on whether the section applies (Illinois attorney, 2026-11-19).
    { t: 'title', text: FIRST_PAGE_TITLE, kicker: `${rs.meta.stateName} residential lease` },
    { t: 'fields', rows: partyFields(party, true) },
  ];

  const summary: [string, string][] = [];
  if (known(oneTime)) summary.push(['One-time fees, total', money(sum(oneTime))]);
  if (known(monthly)) summary.push(['Recurring fees, per month', money(sum(monthly))]);
  if (perUse.length) summary.push(['Charged only when they apply', `${perUse.length} ${perUse.length === 1 ? 'fee' : 'fees'}`]);
  if (groups.deposits.length) summary.push(['Refundable security deposit', money(sum(groups.deposits))]);
  if (summary.length) blocks.push({ t: 'summary', items: summary });

  if (groups.nonOptional.length === 0) {
    blocks.push({ t: 'h', text: 'Non-optional fees' });
    blocks.push({
      t: 'p',
      text: noneConfirmed
        ? 'There are no non-optional fees under this lease.'
        : '[List every non-optional fee here, or state that there are none.]',
    });
  }
  if (oneTime.length) {
    blocks.push({ t: 'h', text: 'One-time non-optional fees' });
    blocks.push({
      t: 'table', head, align, rows: feeRows(oneTime),
      foot: oneTime.length > 1 && known(oneTime) ? ['Total one-time non-optional fees', money(sum(oneTime)), ''] : undefined,
    });
  }
  if (monthly.length || annual.length) {
    blocks.push({ t: 'h', text: 'Recurring non-optional fees' });
    blocks.push({
      t: 'table', head, align, rows: feeRows([...monthly, ...annual]),
      foot: monthly.length > 1 && known(monthly) ? ['Total recurring non-optional fees per month', money(sum(monthly)), ''] : undefined,
    });
  }
  if (perUse.length) {
    // Each with its trigger and amount, and outside every total (Illinois attorney, 2026-11-21).
    blocks.push({ t: 'h', text: 'Non-optional fees charged only when they apply' });
    blocks.push({ t: 'table', head: ['Fee', 'Amount', 'When it applies'], align, rows: triggerRows(perUse) });
    blocks.push({ t: 'p', small: true, text: 'Charged only if the stated event happens. Not included in any total above.' });
  }

  if (groups.deposits.length) {
    blocks.push({ t: 'h', text: 'Refundable security deposit' });
    blocks.push({
      t: 'table', head: ['Deposit', 'Amount', 'Terms'], align,
      rows: groups.deposits.map((f) => [f.name.trim(), money(f.amount), DEPOSIT_TERMS]),
    });
    blocks.push({ t: 'p', small: true, text: 'Shown on its own line. Not included in any fee total.' });
  }

  const paid = paidBeforeSigning(groups.applicationFacts);
  if (paid) {
    blocks.push({ t: 'h', text: 'Paid before signing' });
    blocks.push({ t: 'p', text: paid });
  }

  blocks.push({
    t: 'callout',
    label: 'Utilities',
    text: utilitiesSentence(utilities) ?? '[State whether utilities are included in the rent.]',
  });

  if (options.includeOptional && groups.optional.length) {
    blocks.push({ t: 'h', text: 'Optional fees — not required to rent the unit' });
    blocks.push({ t: 'table', head, align, rows: feeRows(groups.optional) });
  }

  if (options.includeAck) {
    blocks.push({ t: 'p', text: 'Tenant acknowledges receiving this disclosure before signing the lease.' });
    blocks.push({ t: 'sign', lines: ['Tenant', 'Tenant', 'Landlord or agent'] });
  }

  const placement = PAGE_ORDER_LINE[options.pageOrder];
  if (placement) blocks.push({ t: 'footer', text: placement });

  return {
    id: 'first-page',
    title: FIRST_PAGE_TITLE,
    filename: 'fee-disclosure-first-page',
    watermark: args.watermark ?? ((args.markDraft ?? true) && issues.length ? 'DRAFT' : null),
    blocks,
    ...(args.deliveryNote ? { deliveryNote: args.deliveryNote } : {}),
  };
}

/**
 * The application fee on the fee page: listed as already paid, outside the amount due at signing
 * (Illinois attorney, 2026-11-21). Null when there is none, or it was left out as not allowed.
 */
export function paidBeforeSigning(facts: ApplicationFacts): string | null {
  switch (facts.kind) {
    case 'within':
      return `Application fee previously paid: ${money(facts.total)}. Balance due: $0.`;
    case 'exception':
      return `Third-party background check, billed before signing with the provider's receipt: ${money(facts.total)}. Not part of the amount due at signing.`;
    case 'open':
      return facts.why === 'prohibited' ? null : 'Application fee previously paid: $[amount]. Balance due: $[amount].';
    default:
      return null;
  }
}

export function applicationSentence(facts: ApplicationFacts, rs: Ruleset): string {
  const cap = rs.meta.applicationFeeCap;
  const days = rs.meta.billingWindowDays;
  switch (facts.kind) {
    case 'within':
      return `The rental application fee, including background checks, was ${money(facts.total)}. It was paid before this lease was signed and is not charged again under it.`;
    case 'exception':
      return `The ${money(facts.total)} charge was for a third-party background check. Its actual cost exceeded $${cap}, the landlord paid it upfront, and the applicant was billed within ${days} days of the service with the provider's receipts. It is not charged again under this lease.`;
    default:
      return `[State the rental application fee charged. If it exceeded $${cap}, state whether it was for a third-party background check and how each condition in §35(c)(1)(A)–(C) was met.]`;
  }
}

/** Open items for the fee addendum. */
export function addendumIssues(args: { groups: FeeGroups; utilities: UtilitiesInfo; rs: Ruleset; noNonOptionalFees?: boolean }): string[] {
  const { groups } = args;
  const issues: string[] = [];
  if (groups.nonOptional.length === 0 && groups.held.length === 0 && !args.noNonOptionalFees) {
    issues.push('Section 1 lists no non-optional fees. If the lease has none, confirm that on the first-page generator; otherwise add them in the fee checker.');
  }
  issues.push(...feeListIssues(args));
  const facts = groups.applicationFacts;
  if (facts.kind === 'none') {
    issues.push('Section 5 (application fee) is left for you to complete: there is no application fee in your fee list. If none was charged, say so there.');
  } else if (facts.kind === 'open') {
    issues.push(
      facts.why === 'unresolved'
        ? 'Section 5 (application fee) is left for you to complete: the fee check has not cleared the application fee in your list. Settle it there first.'
        : facts.why === 'several'
          ? 'Section 5 (application fee) is left for you to complete: your list has more than one application charge. State what this tenant was charged.'
          : 'Section 5 (application fee) is left for you to complete: the application fee in your list is not allowed as entered, so it is left out.',
    );
  }
  return issues;
}

/** Open items for the wording pack. */
export function wordingPackIssues(args: { groups: FeeGroups; utilities: UtilitiesInfo }): string[] {
  const issues = feeListIssues(args);
  if (args.groups.application.length) issues.push(APPLICATION_LISTING_NOTE);
  return issues;
}

/** The listing rule has no exception for application fees; the tool does not check them there. */
export const APPLICATION_LISTING_NOTE =
  'Application fee: not in the listing wording and not checked. Section 35(b)(1) has no application-fee exception. If the fee is non-optional, disclose it clearly and conspicuously in the listing or an accompanying weblink when the unit is listed.';

export function buildAddendum(args: {
  party: PartyInfo;
  groups: FeeGroups;
  utilities: UtilitiesInfo;
  rs: Ruleset;
  /** The landlord confirmed the lease has no non-optional fees (first-page generator). */
  noNonOptionalFees?: boolean;
}): DocModel {
  const { party, groups, utilities, rs } = args;
  const cite = rs.meta.statute.citation;
  const head = ['Fee', 'Amount', 'When charged'];
  const notCharged = rs.rules
    .filter((r) => r.kind === 'prohibited')
    .map((r) => `${r.title} (${r.source.replace(`${cite}`, '§35')})`);

  const blocks: Block[] = [
    { t: 'title', text: 'Fee Addendum to Residential Lease' },
    { t: 'fields', rows: partyFields(party, false) },
    {
      t: 'p',
      text: 'This addendum is part of the lease for the premises above. It lists every fee the tenant may be charged under the lease.',
    },
    { t: 'h', text: '1. Non-optional fees' },
  ];
  if (groups.nonOptional.length) {
    blocks.push({ t: 'table', head, align: ['l', 'r', 'l'], rows: feeRows(groups.nonOptional) });
    blocks.push({ t: 'p', text: 'These are the same non-optional fees stated on the first page of the lease.' });
  } else if (args.noNonOptionalFees && groups.held.length === 0) {
    blocks.push({ t: 'p', text: 'There are no non-optional fees under this lease.' });
  } else {
    // An empty list is never read as "no fees": the landlord has to say so.
    blocks.push({ t: 'p', text: '[List every non-optional fee here, or state that there are none.]' });
  }
  if (groups.deposits.length) {
    const list = groups.deposits.map((f) => `${f.name.trim()} ${money(f.amount)}`).join('; ');
    blocks.push({
      t: 'p',
      text: `Refundable security deposit: ${list}. It is shown on its own line and is not included in any fee total. It is refundable, less deductions the lease and applicable law allow.`,
    });
  }

  blocks.push({ t: 'h', text: '2. Optional fees the tenant has chosen' });
  if (groups.optional.length) {
    blocks.push({
      t: 'table',
      head: [...head, 'Tenant initials'],
      align: ['l', 'r', 'l', 'l'],
      rows: groupsOptionalRows(groups.optional),
    });
    blocks.push({ t: 'p', text: 'The tenant may decline any optional fee and still rent the unit on the same terms.' });
  } else {
    blocks.push({ t: 'p', text: 'None.' });
  }

  blocks.push({ t: 'h', text: '3. Utilities' });
  blocks.push({ t: 'callout', label: 'Utilities', text: utilitiesSentence(utilities) ?? '[State whether utilities are included in the rent.]' });

  blocks.push({ t: 'h', text: '4. Fees that are not charged' });
  blocks.push({ t: 'p', text: `The landlord does not charge a fee or fine for any of the following (${cite}(c)):` });
  blocks.push({ t: 'list', items: notCharged });

  blocks.push({ t: 'h', text: '5. Application and screening' });
  // Stated from the fee list, never assumed: a placeholder when the facts are not there.
  blocks.push({ t: 'p', text: applicationSentence(groups.applicationFacts, rs) });

  blocks.push({ t: 'sign', lines: ['Tenant', 'Tenant', 'Landlord or agent'] });
  // The signed copy keeps to the parties' terms: only an unobtrusive template name, version and date.
  // Guidance for the landlord goes before download (Illinois attorney, 2026-11-21).
  blocks.push({ t: 'footer', text: `FeeState fee addendum template · rules version ${rs.meta.version} · ${longDate(rs.meta.lastVerified)}` });

  return {
    id: 'addendum',
    title: 'Fee Addendum to Residential Lease',
    filename: 'lease-fee-addendum',
    watermark: null,
    blocks,
    deliveryNote: ADDENDUM_DELIVERY_NOTE,
  };
}

/** For the landlord, before download or print: not on the page the tenant signs. */
export const ADDENDUM_DELIVERY_NOTE =
  'Before you use it: this addendum is filled in from your fee list and your answers. It is general information, not legal advice, and local ordinances may add requirements. Have an Illinois attorney review it before the tenant signs.';

function groupsOptionalRows(fees: FeeInput[]): string[][] {
  return fees.map((f) => [f.name.trim(), money(f.amount), whenCharged(f), '']);
}

function feeLine(f: FeeInput): string {
  return `${f.name.trim()} ${money(f.amount)} (${whenCharged(f)})`;
}
function depositLine(fees: FeeInput[]): string {
  return fees.length ? ` Refundable security deposit: ${fees.map((f) => money(f.amount)).join(' and ')}.` : '';
}

export function buildWordingPack(args: { groups: FeeGroups; utilities: UtilitiesInfo; rs: Ruleset; scope?: DocScope }): DocModel {
  const { groups, utilities, rs } = args;
  const scope = args.scope === undefined ? 'covered' : args.scope;
  const cite = rs.meta.statute.citation;
  const cap = rs.meta.applicationFeeCap;
  const days = rs.meta.billingWindowDays;
  const fees = groups.nonOptional;
  const list = fees.length ? fees.map(feeLine).join('; ') : '[fee name] $[amount] ([one-time / per month])';
  const deposit = depositLine(groups.deposits);
  // At renewal: only what is charged again in the new term. One-time charges paid at move-in are not
  // repeated without a lawful basis of their own (Illinois attorney, 2026-11-21).
  const renewalFees = fees.filter((f) => f.frequency !== 'one_time');
  const renewalList = renewalFees.length ? renewalFees.map(feeLine).join('; ') : fees.length ? 'none' : list;
  const util = utilitiesSentence(utilities) ?? 'Rent includes [utilities included]; tenant pays [utilities not included].';

  const blocks: Block[] = [
    { t: 'title', text: 'Disclosure Wording Pack' },
    {
      t: 'p',
      small: true,
      text: `Wording for listings, the lease and notices under ${cite}. Filled in from your fee list where possible. Text in [brackets] is for you to complete.${scope === 'covered' ? '' : ` ${scopeSentence(scope, rs, '')}`}`,
    },

    { t: 'h', text: '1. Listing — full fee block' },
    { t: 'p', text: `Non-optional fees: ${list}.${deposit} ${util}` },
    { t: 'p', small: true, text: 'Place it with the rent, not at the bottom of the description. It has to be there from the time the unit is listed.' },

    { t: 'h', text: '2. Listing — short version with a link' },
    { t: 'p', text: `Non-optional fees apply and are listed in full at [link to your fee page]. ${util}` },
    { t: 'p', small: true, text: 'Use this only where the listing site limits your text. The linked page must show every non-optional fee clearly, and the link must work wherever the ad appears.' },

    { t: 'h', text: '3. Utilities statements' },
    {
      t: 'list',
      items: [
        'All utilities are included in the rent.',
        'Rent includes [water, sewer and trash]. Tenant pays [electric, gas and internet].',
        'No utilities are included in the rent. Tenant pays [electric, gas, water, sewer, trash and internet].',
      ],
    },

    { t: 'h', text: '4. Lease — first-page fee section' },
    { t: 'p', bold: true, text: `NON-OPTIONAL FEES (${cite}(b))` },
    { t: 'list', items: fees.length ? fees.map((f) => `${f.name.trim()}: ${money(f.amount)}, ${whenCharged(f)}.`) : ['[Fee name]: $[amount], [one-time / per month].'] },
    ...(deposit ? [{ t: 'p' as const, text: `${deposit.trim()} Not included in any fee total.` }] : []),
    { t: 'p', text: util },

    { t: 'h', text: '5. Lease — optional fees' },
    {
      t: 'p',
      text: 'The following fees are optional. The tenant may decline any of them and still rent the unit on the same terms: [fee name] $[amount] ([per month]).',
    },

    { t: 'h', text: `6. Notice to an applicant — third-party background check over $${cap}` },
    {
      t: 'p',
      text: `Your background check was carried out by [provider]. It cost $[amount], which we paid on [date]. The provider's receipt is attached. The amount due from you is $[amount, as shown on the receipt].`,
    },
    {
      t: 'p',
      small: true,
      text: `Send this within ${days} days of the service, with the receipt. If the bill and receipt are not provided in that time, the background check fee is waived. Under no circumstances can this fee be a basis for eviction during the first year of the lease. An application fee of $${cap} or less needs no such notice, but 765 ILCS 705/30 can still bar it for an applicant who provides a qualifying reusable screening report.`,
    },

    { t: 'h', text: '7. Renewal notice' },
    {
      t: 'p',
      text: `There is no fee to renew or modify your lease. For the renewal term, the non-optional fees are: ${renewalList}. ${util}`,
    },
    {
      t: 'p',
      small: true,
      text: 'One-time charges paid at move-in, such as a move-in fee or a key fob, are not listed again: charge one again at renewal only with a lawful basis of its own. A fee for renewing or modifying the lease itself is prohibited (§35(c)(3)). A new lease agreement entered into at renewal after the effective date is covered by the section, so its first page needs the fee disclosure too.',
    },

    {
      t: 'p',
      small: true,
      text: `Prepared with FeeState, rules version ${rs.meta.version}, checked against ${cite} on ${longDate(rs.meta.lastVerified)}. General information, not legal advice. Local ordinances are not reflected here.`,
    },
  ];

  return { id: 'wording', title: 'Disclosure Wording Pack', filename: 'fee-disclosure-wording-pack', watermark: null, blocks };
}

/** Plain text of a document: used by tests and by "copy as text". */
export function docToText(doc: DocModel): string {
  const out: string[] = [];
  // The printed mark has to survive copy and paste: a draft must not turn into a clean text.
  if (doc.watermark) out.push(`[${doc.watermark}]`, '');
  for (const b of doc.blocks) {
    switch (b.t) {
      case 'title':
        if (b.kicker) out.push(b.kicker);
        out.push(b.text.toUpperCase(), '');
        break;
      case 'summary':
        b.items.forEach(([k, v]) => out.push(`${k}: ${v}`));
        break;
      case 'callout':
        out.push('', b.label, b.text);
        break;
      case 'footer':
        out.push('', b.text);
        break;
      case 'h':
        out.push('', b.text);
        break;
      case 'p':
        out.push(b.text);
        break;
      case 'list':
        b.items.forEach((i) => out.push(`- ${i}`));
        break;
      case 'fields':
        b.rows.forEach(([k, v]) => out.push(`${k}: ${v}`));
        break;
      case 'table':
        out.push(b.head.join(' | '));
        b.rows.forEach((r) => out.push(r.join(' | ')));
        if (b.foot) out.push(`${b.foot[0]}: ${b.foot[1]}`);
        break;
      case 'sign':
        b.lines.forEach((l) => out.push(`______________________________  ${l} signature          ____________  Date`));
        break;
      case 'space':
        out.push('');
        break;
    }
  }
  return out.join('\n');
}

/** One-page card: what the local ordinance adds to the state law for fees. Built from rules/<state>/local.json. */
export function buildLocalCard(args: { rs: Ruleset; location: 'chicago' | 'cook'; monthlyRent: number | null }): DocModel | null {
  const { rs, location, monthlyRent } = args;
  const layer = rs.local?.layers[location];
  if (!layer) return null;
  const blocks: Block[] = [
    { t: 'title', text: `${layer.shortName}: fee key points` },
    { t: 'p', small: true, text: `${layer.citation}. These apply on top of ${rs.meta.statute.citation}; where both apply, follow the stricter rule.` },
  ];

  const rows: string[][] = [];
  const late = layer.limits.late;
  if (late && late.kind === 'late_formula') {
    const base = late.base ?? 0;
    const threshold = late.threshold ?? 0;
    const rate = late.rate ?? 0;
    let rule = `${money(base)} per month for the first ${money(threshold)} of monthly rent, plus ${rate * 100}% per month of the rent above ${money(threshold)}.`;
    if (monthlyRent !== null) {
      const cap = Math.round((base + rate * Math.max(0, monthlyRent - threshold)) * 100) / 100;
      rule += ` At ${money(monthlyRent)} rent: ${money(cap)} per month.`;
    }
    rows.push(['Late fee limit', rule, late.source ?? '']);
  }
  const deposit = layer.limits.deposit;
  if (deposit) {
    let rule = deposit.kind === 'months_cap' ? `Not more than ${deposit.months} times the monthly rent, whatever it is called.` : (deposit.note ?? '');
    if (deposit.kind === 'months_cap' && monthlyRent !== null) rule += ` At ${money(monthlyRent)} rent: ${money((deposit.months ?? 0) * monthlyRent)}.`;
    rows.push(['Security deposit amount', rule, deposit.source ?? '']);
  }
  const moveIn = layer.limits.move_in;
  if (moveIn) {
    rows.push(['Move-in fee', moveIn.kind === 'note' ? (moveIn.note ?? '') : 'Allowed only within the conditions below.', moveIn.source ?? '—']);
  }
  blocks.push({ t: 'table', head: ['Topic', 'Rule', 'Section'], rows });

  for (const [label, limit] of [['Security deposit — handling', deposit], ['Move-in fee — conditions', moveIn]] as const) {
    const items = [...(limit?.actions ?? []), ...(limit?.confirm ?? [])];
    if (items.length) {
      blocks.push({ t: 'h', text: label });
      blocks.push({ t: 'list', items });
    }
  }

  if (layer.remedies?.length) {
    blocks.push({ t: 'h', text: 'If a lease term breaks the ordinance' });
    blocks.push({ t: 'list', items: layer.remedies });
  }
  blocks.push({ t: 'h', text: 'Who is outside the ordinance' });
  blocks.push({ t: 'p', text: layer.exclusion });
  blocks.push({ t: 'h', text: 'What this card does not cover' });
  blocks.push({ t: 'p', text: layer.coverageNote });
  blocks.push({
    t: 'p',
    small: true,
    text: `Prepared with FeeState, local rules version ${rs.local?.version ?? ''}, checked ${longDate(rs.local?.lastVerified ?? rs.meta.lastVerified)}. General information, not legal advice. Ordinances change: read the current text before relying on this card.`,
  });
  return { id: `local-${location}`, title: `${layer.shortName}: fee key points`, filename: `${layer.id}-fee-key-points`, watermark: null, blocks };
}
