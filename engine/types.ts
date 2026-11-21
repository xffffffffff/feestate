// Pure TypeScript — no UI imports. Everything here must run in Node (tests) and in the browser.

/** Five-state result. There is deliberately no "compliant" state. */
export type Status = 'prohibited' | 'conditional' | 'disclose' | 'unknown' | 'clear';

export const STATUS_ORDER: Status[] = ['prohibited', 'conditional', 'disclose', 'unknown', 'clear'];

export type Location = 'chicago' | 'cook' | 'other_il';

/** yes / no / not answered */
export type Tri = boolean | null;

export type LeaseTiming = 'after' | 'on_effective_date' | 'before' | 'unsure';

export type Frequency = 'one_time' | 'monthly' | 'annual' | 'per_occurrence';

export interface Intake {
  location: Location | null;
  ownerOccupied: Tri;
  sixOrFewerUnits: Tri;
  leaseTiming: LeaseTiming | null;
  /** Monthly rent. Only used for local late-fee and deposit limits (Chicago, Cook County). */
  monthlyRent: number | null;
  /**
   * Charges the landlord confirmed are never charged together, per group (see ChargeGroup). The
   * value is the group's signature when it was confirmed: adding, removing or re-pricing a fee
   * in the group withdraws the confirmation.
   */
  separateCharges?: Partial<Record<ChargeGroup, string>>;
  /**
   * Chicago or Cook County only: whether the local ordinance covers this unit. null (not sure) is
   * checked as if it does, the cautious course. 'excluded': an excluded unit, or a town with its
   * own ordinance; the local fee limits are then not applied (the state law is unaffected).
   */
  localCoverage?: LocalCoverage | null;
}

export type LocalCoverage = 'covered' | 'excluded' | 'own_ordinance';

/**
 * Charges that are added up before they are compared with a limit: the application charges of one
 * application ((c)(1) cap), and, where a local ordinance sets one, the late fees of one month and
 * the deposits held under one lease.
 */
export type ChargeGroup = 'application' | 'late' | 'deposit';

export interface ChargeGroupCheck {
  kind: ChargeGroup;
  feeIds: string[];
  total: number;
  cap: number;
  /** Changes whenever a member is added, removed or re-priced. */
  signature: string;
  /** The landlord confirmed these are never charged together (for this exact signature). */
  separate: boolean;
}

export interface FeeInput {
  id: string;
  name: string;
  amount: number | null;
  frequency: Frequency | null;
  /** id from purposes.json */
  purpose: string | null;
  /** id of the follow-up option under that purpose */
  subPurpose: string | null;
  optional: Tri;
  onFirstPage: Tri;
  inListing: Tri;
  // Application fee exception evidence — (c)(1)(A)-(C)
  thirdPartyActualCost: number | null;
  landlordPaidUpfront: Tri;
  billedWithin14DaysWithReceipt: Tri;
  /**
   * Applicants who provide a reusable screening report under 765 ILCS 705/30: exempt = not charged
   * this fee; charged = charged it anyway; unsure = whether a report qualifies is not settled.
   */
  reportPolicy: ReportPolicy | null;
  /** For a fee charged each time it applies: the event that triggers it, in the landlord's words. */
  trigger: string;
  /** User confirmed the fee does not cover what its name suggests. */
  confirmedNotWhatNameSuggests: boolean;
}

export type ReportPolicy = 'exempt' | 'charged' | 'unsure';

export interface EvalContext {
  location: Location | null;
  monthlyRent?: number | null;
  separateCharges?: Partial<Record<ChargeGroup, string>>;
  localCoverage?: LocalCoverage | null;
}

/** The evaluation context of a checker intake. Use this rather than building it by hand. */
export function contextOf(
  intake: Pick<Intake, 'location' | 'monthlyRent'> & Partial<Pick<Intake, 'separateCharges' | 'localCoverage'>>,
): EvalContext {
  return {
    location: intake.location,
    monthlyRent: intake.monthlyRent,
    separateCharges: intake.separateCharges ?? {},
    localCoverage: intake.localCoverage ?? null,
  };
}

export interface FeeResult {
  feeId: string;
  status: Status;
  headline: string;
  explanation: string;
  /** Statute citations backing this result, e.g. "765 ILCS 705/35(c)(3)". */
  citations: string[];
  ruleIds: string[];
  /** What to do. */
  actions: string[];
  /** Conditions a person has to confirm — the tool cannot verify them. */
  confirm: string[];
  notes: string[];
  /** Copy-ready disclosure line, when the fee needs to be disclosed. */
  disclosureText: string | null;
  flags: ResultFlag[];
  ruleVersion: string;
  /**
   * Shown beside a favourable (clear) result: what the result rests on, the rules date and the local
   * coverage (Illinois attorney, 2026-11-21). Absent for every other status.
   */
  qualifier?: string;
}

export type ResultFlag =
  | 'name_suggests_other_purpose'
  | 'local_rules_not_checked'
  | 'local_limit_exceeded'
  | 'local_rent_needed'
  | 'optional_assumed_non_optional'
  | 'amount_missing'
  | 'frequency_missing'
  /** Within a limit on its own, but over it together with other charges of the same group. */
  | 'group_total_over'
  /** Not a fee for the schedule: described in the lease instead (repair of tenant-caused damage at actual cost). */
  | 'lease_term_only'
  /** Application fee: whether applicants with a reusable screening report (§30) are charged is not answered. */
  | 'report_policy_missing'
  /** Charged each time it applies, but the event that triggers it is not given. */
  | 'trigger_missing';

/** boundary: entered into on the effective date itself; checked as if covered, but not stated as covered. */
export type ApplicabilityOutcome = 'exempt' | 'not_yet_covered' | 'covered' | 'boundary' | 'unsure';

export interface Applicability {
  outcome: ApplicabilityOutcome;
  headline: string;
  body: string[];
  notes: string[];
  ruleIds: string[];
  citations: string[];
}

// ---------- Ruleset (shape of rules/<state>/*.json) ----------

export interface RuleMeta {
  state: string;
  slug: string;
  stateName: string;
  version: string;
  lastVerified: string;
  statute: {
    citation: string;
    shortCitation: string;
    title: string;
    act: string;
    bill: string;
    publicAct: string;
    effectiveDate: string;
    effectiveDateNote: string;
  };
  applicationFeeCap: number;
  billingWindowDays: number;
  sources: { id: string; label: string; url: string }[];
  notCoveredLayers: { id: string; label: string }[];
}

export type RuleKind =
  | 'disclosure'
  | 'cap_with_exception'
  | 'prohibited'
  | 'local_floor'
  | 'anti_evasion'
  | 'applicability'
  | 'exemption'
  | 'remedies'
  | 'not_prohibited';

export interface Rule {
  id: string;
  version: string;
  source: string;
  kind: RuleKind;
  title: string;
  summary: string;
  appliesWhen: { state: string; leaseSignedOnOrAfter?: string; exempt?: boolean };
  inputs: string[];
  notCovered: string[];
  lastVerified: string;
  tests: string[];
}

export type Outcome =
  | { type: 'prohibited'; rule: string }
  | { type: 'application_fee_cap'; rule: string }
  | {
      type: 'disclosure';
      relatedRule?: string;
      note?: string;
      localSensitive?: boolean;
      /**
       * A local rule outside the ordinance layers that bears on this charge (e.g. Chicago's pest-control
       * duties for a pest treatment fee). Only ever turns a pass into "confirm this".
       */
      localNotes?: Partial<Record<Location, { label: string; text: string; source: string }>>;
    }
  /** `actions` replaces the generic "work out what it pays for" steps when the purpose is known. */
  | { type: 'unknown'; reason: string; actions?: string[] }
  /** Not a fee for the first page or the listing: a liability the lease describes (actual, documented cost). */
  | { type: 'lease_term'; relatedRules?: string[]; note: string };

export interface PurposeOption {
  id: string;
  label: string;
  outcome: Outcome;
}

export interface Purpose {
  id: string;
  label: string;
  question: string | null;
  options: PurposeOption[];
  /** Used when the purpose has no follow-up options. */
  outcome?: Outcome;
}

export interface Synonym {
  id: string;
  pattern: string;
  suggestPurpose: string;
  ruleHints: string[];
  prompt: string;
}

/** One local fee rule, keyed by the sub-purpose it applies to (late, deposit, move_in). */
export interface LocalLimit {
  kind: 'late_formula' | 'months_cap' | 'actions' | 'note';
  source: string | null;
  /** late_formula: base + rate x (rent above threshold), per month */
  base?: number;
  threshold?: number;
  rate?: number;
  /** months_cap: at most this many months of rent */
  months?: number;
  actions?: string[];
  confirm?: string[];
  note?: string;
}

export interface LocalLayer {
  id: string;
  name: string;
  shortName: string;
  citation: string;
  exclusion: string;
  coverageNote: string;
  /**
   * Said when the landlord answers that this residence is excluded from the ordinance: which local
   * limits are then not checked, and which duties still apply (Illinois attorney's advice, 2026-11-19).
   */
  excludedNote?: string;
  /** Cook County: said when the unit is in a town with its own qualifying ordinance (§ 42-101(d)). */
  ownOrdinanceNote?: string;
  /** What a tenant can recover when a lease term breaks the ordinance (explained apart from the limits). */
  remedies?: string[];
  limits: Record<string, LocalLimit>;
  sources: { label: string; url: string }[];
}

export interface LocalRules {
  version: string;
  lastVerified: string;
  layers: Partial<Record<Location, LocalLayer>>;
}

export interface Ruleset {
  meta: RuleMeta;
  rules: Rule[];
  purposes: Purpose[];
  synonyms: Synonym[];
  local?: LocalRules;
}

export function emptyFee(id: string): FeeInput {
  return {
    id,
    name: '',
    amount: null,
    frequency: null,
    purpose: null,
    subPurpose: null,
    optional: null,
    onFirstPage: null,
    inListing: null,
    thirdPartyActualCost: null,
    landlordPaidUpfront: null,
    billedWithin14DaysWithReceipt: null,
    reportPolicy: null,
    trigger: '',
    confirmedNotWhatNameSuggests: false,
  };
}

const normName = (n: string) => n.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Patch for renaming a fee. The "does not cover what its name suggests" confirmation was
 * given for the old name, so a real change of name withdraws it (case and spacing do not count).
 */
export function renamePatch(fee: FeeInput, name: string): Partial<FeeInput> {
  return normName(name) === normName(fee.name) ? { name } : { name, confirmedNotWhatNameSuggests: false };
}

export function emptyIntake(): Intake {
  return { location: null, ownerOccupied: null, sixOrFewerUnits: null, leaseTiming: null, monthlyRent: null, separateCharges: {} };
}
