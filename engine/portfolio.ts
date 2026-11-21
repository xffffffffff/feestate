import { assessApplicability } from './applicability';
import { evaluateFees } from './evaluate';
import { frequencyLabel, STATUS_LABEL } from './format';
import { contextOf, emptyFee, emptyIntake, STATUS_ORDER } from './types';
import type { Applicability, ApplicabilityOutcome, FeeInput, FeeResult, Intake, Ruleset, Status } from './types';

// Portfolio (multi-property) data. Lives in the browser only; "sync" is an exported
// project file the user moves between devices themselves.

export type TodoState = 'open' | 'done';

export interface PropertyRecord {
  id: string;
  name: string;
  address: string;
  units: string;
  intake: Intake;
  fees: FeeInput[];
  /** feeId -> state. A fee with no entry is "open" when its result needs action. */
  todos: Record<string, TodoState>;
  notes: string;
  updatedAt: string; // ISO date-time
}

export interface ProjectFile {
  format: 'feestate-portfolio';
  version: 1;
  state: string;
  rulesVersion: string;
  exportedAt: string;
  properties: PropertyRecord[];
}

export function emptyProperty(id: string, now: string): PropertyRecord {
  return { id, name: '', address: '', units: '', intake: emptyIntake(), fees: [], todos: {}, notes: '', updatedAt: now };
}

const NEEDS_ACTION: Status[] = ['prohibited', 'conditional', 'disclose', 'unknown'];

/** Short label for whether §35 reaches the property's lease, for tables and the CSV. */
export const APPLICABILITY_LABEL: Record<ApplicabilityOutcome, string> = {
  covered: 'Applies',
  boundary: 'Checked as if it applies: entered into on the effective date',
  unsure: 'Not determined (results assume it applies)',
  exempt: 'Does not apply: owner-occupied premises with six or fewer units',
  not_yet_covered: 'Not this lease: entered into before the effective date; a new agreement entered into later is covered',
};

export interface PropertySummary {
  id: string;
  name: string;
  applicability: Applicability;
  /**
   * false when §35 does not reach this lease (exempt, or signed before the effective date).
   * Its fees are still checked and shown, but are not counted as open items or repeated problems.
   */
  inScope: boolean;
  counts: Record<Status, number>;
  total: number;
  /** Results that need action and are not marked done. */
  open: number;
  done: number;
  results: FeeResult[];
}

export function summarizeProperty(p: PropertyRecord, rs: Ruleset): PropertySummary {
  const results = evaluateFees(p.fees, contextOf(p.intake), rs);
  const applicability = assessApplicability(p.intake, rs);
  const inScope = ['covered', 'boundary', 'unsure'].includes(applicability.outcome);
  const counts: Record<Status, number> = { prohibited: 0, conditional: 0, disclose: 0, unknown: 0, clear: 0 };
  let open = 0;
  let done = 0;
  for (const r of results) {
    counts[r.status] += 1;
    if (inScope && NEEDS_ACTION.includes(r.status)) {
      if (p.todos[r.feeId] === 'done') done += 1;
      else open += 1;
    }
  }
  return { id: p.id, name: p.name.trim() || 'Unnamed property', applicability, inScope, counts, total: results.length, open, done, results };
}

export interface FeeIssueGroup {
  /** Normalised fee name. */
  key: string;
  name: string;
  status: Status;
  headline: string;
  citations: string[];
  properties: string[];
  open: number;
}

export interface PortfolioSummary {
  properties: PropertySummary[];
  counts: Record<Status, number>;
  totalFees: number;
  open: number;
  done: number;
  /** Properties §35 does not reach; left out of counts, open items and repeated problems. */
  outOfScope: number;
  /** The same problem across properties, worst first: fix once, apply everywhere. */
  issues: FeeIssueGroup[];
}

export function summarizePortfolio(properties: PropertyRecord[], rs: Ruleset): PortfolioSummary {
  const summaries = properties.map((p) => summarizeProperty(p, rs));
  const counts: Record<Status, number> = { prohibited: 0, conditional: 0, disclose: 0, unknown: 0, clear: 0 };
  const groups = new Map<string, FeeIssueGroup>();
  let totalFees = 0;
  let open = 0;
  let done = 0;
  let outOfScope = 0;

  summaries.forEach((s, i) => {
    const p = properties[i]!;
    if (!s.inScope) {
      outOfScope += 1;
      return;
    }
    totalFees += s.total;
    open += s.open;
    done += s.done;
    for (const status of STATUS_ORDER) counts[status] += s.counts[status];
    s.results.forEach((r) => {
      if (!NEEDS_ACTION.includes(r.status)) return;
      const fee = p.fees.find((f) => f.id === r.feeId);
      const name = fee?.name.trim() || 'Unnamed fee';
      const key = `${name.toLowerCase().replace(/\s+/g, ' ')}|${r.status}`;
      let g = groups.get(key);
      if (!g) {
        g = { key, name, status: r.status, headline: r.headline, citations: r.citations, properties: [], open: 0 };
        groups.set(key, g);
      }
      g.properties.push(s.name);
      if (p.todos[r.feeId] !== 'done') g.open += 1;
    });
  });

  const issues = [...groups.values()].sort(
    (a, b) =>
      STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) ||
      b.properties.length - a.properties.length ||
      a.name.localeCompare(b.name),
  );
  return { properties: summaries, counts, totalFees, open, done, outOfScope, issues };
}

/**
 * Answers that are facts about one property's paperwork or one applicant, not about the fee
 * itself: whether this lease and this listing show the fee, and the application-fee receipt trail.
 * A copied fee keeps its definition (name, amount, purpose, confirmation of what it covers)
 * and has these asked again.
 */
const PER_PROPERTY_ANSWERS = {
  onFirstPage: null,
  inListing: null,
  thirdPartyActualCost: null,
  landlordPaidUpfront: null,
  billedWithin14DaysWithReceipt: null,
} satisfies Partial<FeeInput>;

/** A fee copied to another property: new id, per-property answers cleared. */
export function copyFeeDefinition(fee: FeeInput, id: string): FeeInput {
  return { ...fee, ...PER_PROPERTY_ANSWERS, id };
}

/** Copy one property's fee list onto others (new ids, per-property answers cleared, to-dos reset). */
export function applyFeeTemplate(
  properties: PropertyRecord[],
  sourceId: string,
  targetIds: string[],
  newId: () => string,
  now: string,
): PropertyRecord[] {
  const source = properties.find((p) => p.id === sourceId);
  if (!source) return properties;
  return properties.map((p) => {
    if (p.id === sourceId || !targetIds.includes(p.id)) return p;
    return { ...p, fees: source.fees.map((f) => copyFeeDefinition(f, newId())), todos: {}, updatedAt: now };
  });
}

/** A to-do marked done was done for the fee as it was then: changing the fee reopens it. */
export function updatePropertyFee(p: PropertyRecord, feeId: string, patch: Partial<FeeInput>, now: string): PropertyRecord {
  const todos = { ...p.todos };
  delete todos[feeId];
  return { ...p, fees: p.fees.map((f) => (f.id === feeId ? { ...f, ...patch } : f)), todos, updatedAt: now };
}

/** Location, rent and lease answers change every result of the property: all its to-dos reopen. */
export function updatePropertyIntake(p: PropertyRecord, patch: Partial<Intake>, now: string): PropertyRecord {
  return { ...p, intake: { ...p.intake, ...patch }, todos: {}, updatedAt: now };
}

function csvCell(v: string): string {
  // Leading = + - @ would be run as a formula by spreadsheet apps.
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

const LOCATION_LABEL = { chicago: 'Chicago', cook: 'Cook County (outside Chicago)', other_il: 'Elsewhere in Illinois' } as const;

/** One row per fee per property: a review record that can be filed or handed to counsel. */
export function portfolioCsv(properties: PropertyRecord[], rs: Ruleset, generatedOn: string): string {
  const head = [
    'Property', 'Address', 'Units', 'Location', '§35 applies', 'Fee', 'Amount', 'How often', 'Purpose', 'Optional',
    'On first page', 'In listing', 'Result', 'Summary', 'Basis', 'To do', 'Follow-up', 'Rules version', 'Checked on',
  ];
  const rows: string[][] = [head];
  for (const p of properties) {
    const s = summarizeProperty(p, rs);
    p.fees.forEach((fee, i) => {
      const r = s.results[i]!;
      const purpose = rs.purposes.find((x) => x.id === fee.purpose);
      const sub = purpose?.options.find((o) => o.id === fee.subPurpose);
      const yn = (v: boolean | null) => (v === null ? '' : v ? 'yes' : 'no');
      rows.push([
        s.name,
        p.address,
        p.units,
        p.intake.location ? LOCATION_LABEL[p.intake.location] : '',
        APPLICABILITY_LABEL[s.applicability.outcome],
        fee.name.trim(),
        fee.amount === null ? '' : String(fee.amount),
        fee.frequency ? frequencyLabel(fee.frequency) : '',
        [purpose?.label, sub?.label].filter(Boolean).join(' — '),
        yn(fee.optional),
        yn(fee.onFirstPage),
        yn(fee.inListing),
        STATUS_LABEL[r.status],
        r.headline,
        r.citations.join('; '),
        r.actions.join(' '),
        s.inScope && NEEDS_ACTION.includes(r.status) ? (p.todos[fee.id] === 'done' ? 'done' : 'open') : '',
        r.ruleVersion,
        generatedOn,
      ]);
    });
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function exportProject(properties: PropertyRecord[], rs: Ruleset, now: string): ProjectFile {
  return {
    format: 'feestate-portfolio',
    version: 1,
    state: rs.meta.slug,
    rulesVersion: rs.meta.version,
    exportedAt: now,
    properties,
  };
}

/**
 * Read a project file. It is user-supplied JSON, so every field is rebuilt from
 * known shapes rather than trusted; unknown fields are dropped.
 */
export function parseProject(text: string, state: string, newId: () => string): { ok: true; properties: PropertyRecord[] } | { ok: false; error: string } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This file is not valid JSON.' };
  }
  if (!data || typeof data !== 'object') return { ok: false, error: 'This is not a FeeState project file.' };
  const d = data as Partial<ProjectFile>;
  if (d.format !== 'feestate-portfolio' || !Array.isArray(d.properties)) {
    return { ok: false, error: 'This is not a FeeState project file.' };
  }
  if (d.version !== 1) return { ok: false, error: 'This project file was made by a newer version of FeeState.' };
  if (d.state !== state) return { ok: false, error: `This project file is for another state (${String(d.state)}).` };

  const str = (v: unknown, max = 300) => (typeof v === 'string' ? v.slice(0, max) : '');
  const tri = (v: unknown) => (v === true || v === false ? v : null);
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
  const oneOf = <T extends string>(v: unknown, allowed: readonly T[]): T | null =>
    typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : null;

  const properties: PropertyRecord[] = d.properties.slice(0, 500).map((raw) => {
    const p = (raw ?? {}) as Partial<PropertyRecord>;
    const intake = (p.intake ?? {}) as Partial<Intake>;
    const fees: FeeInput[] = (Array.isArray(p.fees) ? p.fees : []).slice(0, 200).map((rf) => {
      const f = (rf ?? {}) as Partial<FeeInput>;
      return {
        ...emptyFee(str(f.id, 40) || newId()),
        name: str(f.name, 200),
        amount: num(f.amount),
        frequency: oneOf(f.frequency, ['one_time', 'monthly', 'annual', 'per_occurrence'] as const),
        purpose: str(f.purpose, 60) || null,
        subPurpose: str(f.subPurpose, 60) || null,
        optional: tri(f.optional),
        onFirstPage: tri(f.onFirstPage),
        inListing: tri(f.inListing),
        thirdPartyActualCost: num(f.thirdPartyActualCost),
        landlordPaidUpfront: tri(f.landlordPaidUpfront),
        billedWithin14DaysWithReceipt: tri(f.billedWithin14DaysWithReceipt),
        reportPolicy: oneOf(f.reportPolicy, ['exempt', 'charged', 'unsure'] as const),
        trigger: str(f.trigger, 200),
        confirmedNotWhatNameSuggests: f.confirmedNotWhatNameSuggests === true,
      };
    });
    const feeIds = new Set(fees.map((f) => f.id));
    const todos: Record<string, TodoState> = {};
    if (p.todos && typeof p.todos === 'object') {
      for (const [k, v] of Object.entries(p.todos)) {
        if (feeIds.has(k) && (v === 'open' || v === 'done')) todos[k] = v;
      }
    }
    return {
      id: str(p.id, 40) || newId(),
      name: str(p.name, 200),
      address: str(p.address, 300),
      units: str(p.units, 40),
      intake: {
        ...emptyIntake(),
        location: oneOf(intake.location, ['chicago', 'cook', 'other_il'] as const),
        ownerOccupied: tri(intake.ownerOccupied),
        sixOrFewerUnits: tri(intake.sixOrFewerUnits),
        leaseTiming: oneOf(intake.leaseTiming, ['after', 'on_effective_date', 'before', 'unsure'] as const),
        monthlyRent: num((intake as { monthlyRent?: unknown }).monthlyRent),
        localCoverage: oneOf((intake as { localCoverage?: unknown }).localCoverage, ['covered', 'excluded', 'own_ordinance'] as const),
      },
      fees,
      todos,
      notes: str(p.notes, 2000),
      updatedAt: str(p.updatedAt, 40),
    };
  });
  return { ok: true, properties };
}
