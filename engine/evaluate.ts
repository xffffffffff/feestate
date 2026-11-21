import { longDate, money, ruleById, whenCharged } from './format';
import { matchName } from './names';
import type {
  ChargeGroup,
  ChargeGroupCheck,
  EvalContext,
  FeeInput,
  FeeResult,
  LocalLayer,
  Outcome,
  Purpose,
  ResultFlag,
  Rule,
  Ruleset,
  Status,
} from './types';

const SUBSTANCE_RULE = 'il-705-35-e-substance';
const FIRST_PAGE_RULE = 'il-705-35-b-first-page';
const LISTING_RULE = 'il-705-35-b-listing';
const LOCAL_RULE = 'il-705-35-d-local';

export const HEADLINE: Record<Status, string> = {
  prohibited: 'Prohibited — remove this fee',
  conditional: 'Above the $50 cap — allowed only if all three conditions are met',
  disclose: 'Not prohibited by this law — disclosure needed',
  unknown: 'Not enough information to check this fee',
  clear: 'No issue found in this check',
};

interface Draft {
  status: Status;
  headline?: string;
  explanation: string;
  ruleIds: string[];
  actions?: string[];
  confirm?: string[];
  notes?: string[];
  disclosureText?: string | null;
  flags?: ResultFlag[];
  localSensitive?: boolean;
  /** Citations beyond the rules' own sources (e.g. 765 ILCS 705/30 for application fees). */
  citations?: string[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Local fee limits for deposits, move-in fees and late fees (Chicago RLTO, Cook County RTLO).
 * Only ever makes a result stricter: it can turn a pass into "needs action", "over a limit"
 * or "not enough information", never the other way round.
 */
function applyLocal(
  fee: FeeInput,
  layer: LocalLayer,
  rent: number | null,
  current: Status,
): {
  status: Status;
  headline?: string;
  explanation?: string;
  actions: string[];
  confirm: string[];
  notes: string[];
  citations: string[];
  flags: ResultFlag[];
} {
  const out = { status: current, actions: [] as string[], confirm: [] as string[], notes: [] as string[], citations: [] as string[], flags: [] as ResultFlag[] } as ReturnType<typeof applyLocal>;
  const limit = fee.subPurpose ? layer.limits[fee.subPurpose] : undefined;
  if (!limit) return out;
  if (limit.source) out.citations.push(limit.source);
  if (limit.note) out.notes.push(limit.note);

  const needRent = (what: string, rule: string) => {
    out.status = 'unknown';
    out.headline = `Enter the monthly rent to check the ${layer.shortName} ${what}`;
    out.explanation = `${rule} We need the monthly rent to work out the limit for this property.`;
    out.actions.push('Add the monthly rent in the property and lease step, then look at this fee again.');
    out.flags.push('local_rent_needed');
  };

  if (limit.kind === 'late_formula') {
    const base = limit.base ?? 0;
    const threshold = limit.threshold ?? 0;
    const rate = limit.rate ?? 0;
    const rule = `Under ${layer.name}, a late fee may not be more than ${money(base)} per month for the first ${money(threshold)} of monthly rent, plus ${rate * 100}% per month of the rent above ${money(threshold)}.`;
    if (rent === null) needRent('late fee limit', rule);
    else if (fee.amount === null) {
      out.status = 'unknown';
      out.headline = `Enter the late fee amount to check the ${layer.shortName} limit`;
      out.explanation = rule;
      out.flags.push('amount_missing');
    } else {
      const cap = round2(base + rate * Math.max(0, rent - threshold));
      if (fee.amount > cap) {
        out.status = 'conditional';
        out.headline = `Above the ${layer.shortName} late fee limit`;
        out.explanation = `${rule} At ${money(rent)} monthly rent that is ${money(cap)} per month. You charge ${money(fee.amount)}.`;
        out.actions.push(`Reduce the late fee to ${money(cap)} per month or less.`);
        out.flags.push('local_limit_exceeded');
      } else {
        out.notes.push(`Within the ${layer.shortName} late fee limit of ${money(cap)} per month at ${money(rent)} rent, as long as this is the total of all late charges on one month's rent.`);
      }
      out.confirm.push("If the late fee accrues daily or is a percentage, the total charged on one month's rent still has to stay within the local limit.");
    }
  } else if (limit.kind === 'months_cap') {
    const months = limit.months ?? 0;
    const rule = `Under ${layer.name}, a security deposit may not be more than ${months} times the monthly rent, whatever it is called.`;
    if (rent === null) needRent('deposit limit', rule);
    else if (fee.amount === null) {
      out.status = 'unknown';
      out.headline = `Enter the deposit amount to check the ${layer.shortName} limit`;
      out.explanation = rule;
      out.flags.push('amount_missing');
    } else {
      const cap = round2(months * rent);
      if (fee.amount > cap) {
        out.status = 'conditional';
        out.headline = `Above the ${layer.shortName} deposit limit`;
        out.explanation = `${rule} At ${money(rent)} monthly rent that is ${money(cap)}. You charge ${money(fee.amount)}.`;
        out.actions.push(`Reduce the deposit to ${money(cap)} or less.`);
        out.flags.push('local_limit_exceeded');
      } else {
        out.notes.push(`Within the ${layer.shortName} deposit limit of ${money(cap)} at ${money(rent)} rent.`);
      }
    }
    out.confirm.push(...(limit.confirm ?? []));
  } else if (limit.kind === 'actions') {
    if (current === 'clear') {
      out.status = 'disclose';
      out.headline = `Not prohibited — ${layer.shortName} steps to confirm`;
    }
    out.actions.push(...(limit.actions ?? []));
    out.confirm.push(...(limit.confirm ?? []));
  }
  return out;
}

export function resolveOutcome(
  fee: FeeInput,
  rs: Ruleset,
): { purpose: Purpose | null; outcome: Outcome | null; missing: 'purpose' | 'sub' | null } {
  if (!fee.purpose) return { purpose: null, outcome: null, missing: 'purpose' };
  const purpose = rs.purposes.find((p) => p.id === fee.purpose) ?? null;
  if (!purpose) return { purpose: null, outcome: null, missing: 'purpose' };
  if (purpose.options.length === 0) {
    return { purpose, outcome: purpose.outcome ?? null, missing: purpose.outcome ? null : 'purpose' };
  }
  const option = purpose.options.find((o) => o.id === fee.subPurpose);
  if (!option) return { purpose, outcome: null, missing: 'sub' };
  return { purpose, outcome: option.outcome, missing: null };
}

function prohibited(rule: Rule, rs: Ruleset): Draft {
  const eff = longDate(rs.meta.statute.effectiveDate);
  const actions = [
    `Remove this fee from lease agreements entered into after ${eff}, and from your listings.`,
    'Do not replace it with a differently named charge that pays for the same thing. Under (e), what a fee covers is what counts, not its name.',
  ];
  if (rule.id === 'il-705-35-c-4') {
    actions.push('You can still recover court costs and filing fees through the eviction case.');
  }
  if (rule.id === 'il-705-35-c-2') {
    actions.push(
      `An application fee that covers the cost of screening is still allowed, subject to the $${rs.meta.applicationFeeCap} cap in (c)(1).`,
    );
  }
  return {
    status: 'prohibited',
    explanation: rule.summary,
    ruleIds: [rule.id, SUBSTANCE_RULE],
    actions,
    confirm: [
      'The purpose you selected matches what the fee actually pays for. A different purpose can give a different result.',
    ],
  };
}

const REPORT_CITATION = '765 ILCS 705/30';
const REPORT_QUESTION_ACTION = 'Answer whether an applicant who provides a reusable screening report that meets 765 ILCS 705/30 is charged this fee.';

/**
 * Application fee: 765 ILCS 705/30 first, then the (c)(1) cap. Section 30 bars a fee to access a
 * qualifying reusable screening report and an application screening fee for the applicant who
 * provides one, so a favourable result needs that question answered (Illinois attorney, 2026-11-21:
 * a qualifying report, no report and eligibility not yet confirmed are three different cases).
 */
function applicationFee(fee: FeeInput, rule: Rule, rs: Ruleset): Draft {
  const cap = rs.meta.applicationFeeCap;
  const ruleIds = [rule.id];
  const citations = [REPORT_CITATION];
  const addOnConfirm =
    'This is the only charge at application. Extra charges that duplicate the screening cost or are unrelated to screening are prohibited by (c)(2).';
  const sec30 = `For an applicant who provides a reusable tenant screening report that meets ${REPORT_CITATION}, section 30 bars a fee to access the report and an application screening fee, whatever the amount. The $${cap} cap in (c)(1) gives no right to charge one.`;

  if (fee.amount !== null && fee.reportPolicy === 'charged') {
    return {
      status: 'prohibited',
      headline: 'Prohibited as charged — not for an applicant who provides a reusable screening report',
      explanation: `You charge this fee to every applicant, including one who provides a qualifying reusable screening report. ${sec30}`,
      ruleIds,
      citations,
      actions: [`Do not charge this fee to an applicant who provides a report that meets ${REPORT_CITATION}, then change your answer above.`],
      confirm: [addOnConfirm],
    };
  }
  if (fee.amount !== null && fee.reportPolicy === 'unsure') {
    return {
      status: 'unknown',
      headline: 'Not enough information — whether a screening report qualifies is not settled',
      explanation: `${sec30} Until it is settled whether an applicant's report qualifies, this fee cannot be checked for that applicant.`,
      ruleIds,
      citations,
      actions: [
        `Check each report an applicant provides against ${REPORT_CITATION} before you charge that applicant.`,
        'Do not charge this fee to an applicant whose report qualifies. Then change your answer above.',
      ],
      flags: ['report_policy_missing'],
    };
  }

  const d = applicationFeeAmount(fee, rule, rs);
  d.citations = citations;
  if (fee.amount === null || fee.reportPolicy === 'exempt') return d;
  // Not answered: no favourable result until it is (a missing material fact).
  if (d.status === 'clear' || d.status === 'disclose') {
    return {
      ...d,
      status: 'unknown',
      headline: 'Say whether an applicant with a reusable screening report pays this fee',
      explanation: `${d.explanation} Separately: ${sec30.charAt(0).toLowerCase()}${sec30.slice(1)}`,
      actions: [REPORT_QUESTION_ACTION, ...(d.actions ?? [])],
      flags: [...(d.flags ?? []), 'report_policy_missing'],
    };
  }
  if (d.status === 'conditional') {
    d.actions = [REPORT_QUESTION_ACTION, ...(d.actions ?? [])];
    d.flags = [...(d.flags ?? []), 'report_policy_missing'];
  }
  return d;
}

function applicationFeeAmount(fee: FeeInput, rule: Rule, rs: Ruleset): Draft {
  const cap = rs.meta.applicationFeeCap;
  const days = rs.meta.billingWindowDays;
  const ruleIds = [rule.id];
  const addOnConfirm =
    'This is the only charge at application. Extra charges that duplicate the screening cost or are unrelated to screening are prohibited by (c)(2).';
  const listingConfirm =
    'Listing: (b)(1) makes no exception for application fees. If this fee is non-optional for applicants, disclose it in the listing too — this tool does not check that.';
  const reportConfirm =
    // Listed first in every application fee result: §30 applies before the $50 cap (Illinois attorney, 2026-11-19).
    'First, reusable screening reports: if an applicant provides a reusable tenant screening report that meets 765 ILCS 705/30, you may not charge that applicant a fee to access the report or an application screening fee, whatever its amount. This tool does not check whether a report qualifies.';

  if (fee.amount === null) {
    return {
      status: 'unknown',
      explanation: `Enter the amount. The application fee rule in (c)(1) turns on whether the fee is more than $${cap}.`,
      ruleIds,
      actions: ['Add the amount you charge per application, including any background check.'],
      flags: ['amount_missing'],
    };
  }

  if (fee.amount <= cap) {
    return {
      status: 'clear',
      explanation: `At ${money(fee.amount)}, this is within the $${cap} application fee cap in (c)(1). The cap includes background checks.`,
      ruleIds,
      confirm: [
        reportConfirm,
        addOnConfirm,
        `The total an applicant pays to apply, background check included, is not more than $${cap}.`,
        listingConfirm,
      ],
    };
  }

  // Above the cap: only the third-party background check exception can save it.
  const cost = fee.thirdPartyActualCost;
  const conditions = [
    `(A) the third-party screening service actually cost more than $${cap}`,
    '(B) you paid the provider up front',
    `(C) you billed the applicant within ${days} days of the service and included the provider's receipt`,
  ];
  const waiverNote = `If the bill and receipt are not provided within ${days} days of the service, this background check fee is waived.`;
  const evictionNote =
    'Under no circumstances can this third-party background check fee be a basis for eviction during the first year of the lease — that holds even when it is billed on time.';

  if (cost !== null && cost <= cap) {
    return {
      status: 'prohibited',
      headline: `Prohibited — over the $${cap} cap and the exception does not apply`,
      explanation: `You charge ${money(fee.amount)}, but the third-party service cost ${money(cost)}. The exception in (c)(1) is available only when the actual cost of the third-party service is more than $${cap}.`,
      ruleIds,
      actions: [`Reduce the application fee to $${cap} or less.`],
      confirm: [reportConfirm, addOnConfirm],
    };
  }
  if (fee.landlordPaidUpfront === false) {
    return {
      status: 'prohibited',
      headline: `Prohibited — over the $${cap} cap and the exception does not apply`,
      explanation: `The exception for third-party background checks requires the landlord to pay the provider up front. You told us you do not, so the $${cap} cap applies.`,
      ruleIds,
      actions: [
        `Reduce the application fee to $${cap} or less, or change your process so that you pay the screening provider first and then bill the applicant with the receipt within ${days} days.`,
      ],
      confirm: [reportConfirm, addOnConfirm],
    };
  }
  if (fee.billedWithin14DaysWithReceipt === false) {
    return {
      status: 'prohibited',
      headline: 'Waived — the bill and receipt were not provided in time',
      explanation: `The exception requires billing the applicant within ${days} days of the service with the provider's receipt. ${waiverNote} ${evictionNote}`,
      ruleIds,
      actions: [
        'Do not collect this background check fee, and do not use non-payment of it as a ground for eviction in the first year of the lease.',
        `For future applicants, send the bill and the provider's receipt within ${days} days.`,
      ],
      confirm: [reportConfirm, addOnConfirm],
    };
  }

  const allMet =
    cost !== null && cost > cap && fee.landlordPaidUpfront === true && fee.billedWithin14DaysWithReceipt === true;

  // Above the cap, (c)(1) allows only the third-party background check, billed with the provider's
  // receipt: the part of a bill above the receipt has no support; the receipt amount itself can be
  // charged only with all three conditions met (Illinois attorney, 2026-11-19 and 2026-11-21).
  if (allMet && cost !== null && fee.amount > cost) {
    const extra = round2(fee.amount - cost);
    return {
      status: 'prohibited',
      headline: `Only ${money(cost)} is supported — the extra ${money(extra)} over the receipt is not`,
      explanation: `You charge ${money(fee.amount)}, but the provider's receipt shows ${money(cost)}. Above $${cap}, (c)(1) allows a fee only for a third-party background check whose actual cost is more than $${cap}, billed with the provider's receipt. The extra ${money(extra)} has no receipt behind it. The ${money(cost)} itself can be charged only with all three conditions met.`,
      ruleIds,
      actions: [`Bill the applicant no more than the amount on the provider's receipt (${money(cost)}), or charge $${cap} or less.`],
      confirm: [reportConfirm, addOnConfirm, waiverNote, evictionNote, listingConfirm],
    };
  }

  if (allMet) {
    return {
      status: 'disclose',
      headline: 'Over $50, and you report all three exception conditions as met — keep the records',
      explanation: `An application fee above $${cap} is allowed only for a third-party background check when ${conditions.join(', ')}. You answered yes to all three.`,
      ruleIds,
      actions: [
        `Keep the provider's receipt and a dated copy of the bill you sent the applicant for every application.`,
        'Bill each applicant no more than the amount shown on that receipt.',
      ],
      confirm: [reportConfirm, addOnConfirm, waiverNote, evictionNote, listingConfirm],
    };
  }

  const unanswered: string[] = [];
  if (cost === null) unanswered.push(conditions[0]!);
  if (fee.landlordPaidUpfront === null) unanswered.push(conditions[1]!);
  if (fee.billedWithin14DaysWithReceipt === null) unanswered.push(conditions[2]!);

  return {
    status: 'conditional',
    explanation: `At ${money(fee.amount)}, this is over the $${cap} application fee cap in (c)(1). It is allowed only for a third-party background check when ${conditions.join(', ')}.`,
    ruleIds,
    actions: [
      `Either reduce the fee to $${cap} or less, or make sure all three conditions are met for every applicant.`,
    ],
    confirm: [
      reportConfirm,
      ...unanswered.map((c) => `Not yet confirmed: ${c}.`),
      waiverNote,
      evictionNote,
      addOnConfirm,
      listingConfirm,
    ],
  };
}

function disclosure(fee: FeeInput, outcome: Extract<Outcome, { type: 'disclosure' }>): Draft {
  const ruleIds = [FIRST_PAGE_RULE, LISTING_RULE];
  if (outcome.relatedRule) ruleIds.push(outcome.relatedRule);
  const notes = outcome.note ? [outcome.note] : [];
  const flags: ResultFlag[] = [];

  if (fee.optional === true) {
    return {
      status: 'clear',
      explanation:
        'You marked this fee as optional, and what it covers is not on the prohibited list in (c). The first-page and listing rules in (b) apply to non-optional fees.',
      ruleIds,
      confirm: [
        'The fee is truly optional: a tenant can decline it and still rent the unit on the same terms.',
      ],
      notes,
      localSensitive: outcome.localSensitive,
    };
  }

  if (fee.optional === null) {
    flags.push('optional_assumed_non_optional');
    notes.push('You did not say whether this fee is optional, so we treated it as non-optional.');
  }

  const actions: string[] = [];
  if (fee.onFirstPage === false) {
    actions.push(
      'State this fee explicitly on the first page of the lease. A tenant is not liable for a non-optional fee that is not stated there.',
    );
  } else if (fee.onFirstPage === null) {
    actions.push(
      'Check whether this fee is stated on the first page of the lease, and add it if not. A tenant is not liable for a non-optional fee that is not stated there.',
    );
  }
  if (fee.inListing === false) {
    actions.push(
      'Add this fee to the listing, or to a web page the listing links to, clearly and conspicuously, from the time the unit is listed.',
    );
  } else if (fee.inListing === null) {
    actions.push(
      'Check whether this fee is disclosed in the listing, or on a web page the listing links to, and add it if not.',
    );
  }

  const disclosureText = `${fee.name.trim() || '[Fee name]'}: ${money(fee.amount)}, ${whenCharged(fee)}. Non-optional.`;
  const firstPageCaveat =
    'Placement: the complete Summary of Rights for Safer Homes goes first in the lease, and the page that lists this fee immediately after it. Whether that page counts as the first page under (b) is not confirmed by any published decision or official interpretation.';

  if (actions.length === 0) {
    return {
      status: 'clear',
      explanation:
        'What this fee covers is not on the prohibited list in (c), and you confirmed it is disclosed on the first page of the lease and in the listing.',
      ruleIds,
      confirm: [
        'The amount on the first page of the lease and in the listing matches what you actually charge.',
        firstPageCaveat,
      ],
      notes,
      flags,
      disclosureText,
      localSensitive: outcome.localSensitive,
    };
  }

  return {
    status: 'disclose',
    explanation:
      'What this fee covers is not on the prohibited list in (c). As a non-optional fee it must be disclosed on the first page of the lease and in the listing under (b).',
    ruleIds,
    actions,
    confirm: [firstPageCaveat],
    notes,
    flags,
    disclosureText,
    localSensitive: outcome.localSensitive,
  };
}

/** Chicago or Cook County, and not answered as an excluded residence or a town with its own ordinance. */
function localApplies(ctx: EvalContext): ctx is EvalContext & { location: 'chicago' | 'cook' } {
  return (ctx.location === 'chicago' || ctx.location === 'cook') && ctx.localCoverage !== 'excluded' && ctx.localCoverage !== 'own_ordinance';
}

function localNote(ctx: EvalContext, rs: Ruleset): string {
  const layer = ctx.location ? rs.local?.layers[ctx.location] : undefined;
  // Two different answers (Illinois attorney, 2026-11-19): an excluded residence still owes some
  // duties under the ordinance; a town with its own ordinance has rules this tool does not check.
  if (layer && ctx.localCoverage === 'excluded') {
    return layer.excludedNote ?? `You said this residence is excluded from ${layer.name}, so its fee limits are not applied here. ${layer.exclusion}`;
  }
  if (layer && ctx.localCoverage === 'own_ordinance') {
    return layer.ownOrdinanceNote ?? `You said this unit is under a town's own ordinance instead of ${layer.name}. This tool has not checked that town's fee limits or disclosure rules.`;
  }
  if (layer && ctx.localCoverage !== 'covered') {
    return `${layer.coverageNote} Where a local limit is checked, it is checked as if the ordinance covers this unit; you have not confirmed that it does.`;
  }
  if (layer) return layer.coverageNote;
  return 'Your city or county may have stricter rules: (d) lets local governments regulate rental fees as long as they do not go below this section. This tool does not check local ordinances.';
}

export function evaluateFee(fee: FeeInput, ctx: EvalContext, rs: Ruleset): FeeResult {
  const hints = matchName(fee.name, rs);
  const { purpose, outcome, missing } = resolveOutcome(fee, rs);

  let draft: Draft;

  if (missing === 'purpose' || !outcome) {
    if (missing === 'sub' && purpose) {
      draft = {
        status: 'unknown',
        explanation: `Answer the follow-up question for "${purpose.label}". Charges in this group can be prohibited or allowed depending on exactly what they cover.`,
        ruleIds: [SUBSTANCE_RULE],
        actions: ['Pick what the fee actually pays for.'],
      };
    } else {
      draft = {
        status: 'unknown',
        explanation:
          'Choose what this fee pays for. The law looks at what a fee actually covers, not at its name, so a name alone is never enough to say a fee is fine or prohibited.',
        ruleIds: [SUBSTANCE_RULE],
        actions: ['Pick the purpose that matches what the fee actually pays for.'],
        notes: hints.slice(0, 2).map((h) => h.prompt),
      };
    }
  } else {
    switch (outcome.type) {
      case 'prohibited':
        draft = prohibited(ruleById(rs, outcome.rule), rs);
        break;
      case 'application_fee_cap':
        draft = applicationFee(fee, ruleById(rs, outcome.rule), rs);
        break;
      case 'disclosure':
        draft = disclosure(fee, outcome);
        break;
      case 'unknown':
        draft = {
          status: 'unknown',
          explanation: outcome.reason,
          ruleIds: [SUBSTANCE_RULE],
          actions: outcome.actions ?? [
            'Work out exactly what the fee pays for, split it into parts if it covers several things, and check each part.',
          ],
          confirm: outcome.actions
            ? []
            : ['If the purpose stays unclear, have an Illinois landlord-tenant attorney look at this fee before you keep charging it.'],
        };
        break;
      case 'lease_term':
        // Not a set fee: a claim for actual, documented loss, described in the lease (Illinois
        // attorney, 2026-11-21). Kept out of the fee page, the addendum's fee lists and the listing.
        draft = {
          status: 'clear',
          headline: 'Not a fee for the fee page — set out damage liability in the lease',
          explanation: outcome.note,
          ruleIds: [...(outcome.relatedRules ?? []), SUBSTANCE_RULE],
          actions: [
            "Describe the tenant's liability for damage in the body of the lease, not as a fee.",
            'When you charge for a repair, keep evidence of the damage, of what caused it and of what the repair cost.',
          ],
          confirm: [
            'The charge is the actual cost of repairing damage beyond ordinary wear and tear. A set amount charged whatever the repair costs is a fee: enter it with what it pays for.',
            'No part of it pays for routine maintenance and upkeep ((c)(9)) or for travel to the repair ((c)(7)).',
          ],
          flags: ['lease_term_only'],
        };
        break;
    }
  }

  const flags: ResultFlag[] = [...(draft.flags ?? [])];
  const notes: string[] = [...(draft.notes ?? [])];
  const confirm: string[] = [...(draft.confirm ?? [])];
  let status = draft.status;
  let headline = draft.headline ?? HEADLINE[status];
  let explanation = draft.explanation;

  // Name vs. purpose: the name points at a prohibited category, the chosen purpose does not.
  // The name never decides the status on its own, but it does block a pass until confirmed.
  if (status === 'clear' || status === 'disclose') {
    const hinted = [...new Set(hints.flatMap((h) => h.ruleHints))];
    const covered = hinted.some((id) => draft.ruleIds.includes(id));
    if (hinted.length > 0 && !covered) {
      const titles = hinted.map((id) => ruleById(rs, id).title.toLowerCase());
      const shown = titles.slice(0, 3).join('; ');
      if (fee.confirmedNotWhatNameSuggests) {
        notes.push(
          `The name suggests a prohibited category (${shown}). You confirmed the fee does not cover that. Consider renaming it so the name matches what it pays for.`,
        );
      } else {
        flags.push('name_suggests_other_purpose');
        status = 'unknown';
        headline = 'The name and the purpose you chose do not match — confirm what it covers';
        explanation = `The name "${fee.name.trim()}" suggests a category on the prohibited list (${shown}), but the purpose you chose is different. Under (e), what a fee actually covers decides the result, not its name. Confirm that it does not cover that, or change the purpose.`;
        draft.actions = [
          'Confirm below that the fee does not pay for what its name suggests, or pick the purpose that matches.',
        ];
        draft.disclosureText = null;
      }
    }
  }

  // Local layer: the main fee limits of the Chicago RLTO and the Cook County RTLO.
  // A unit the landlord says the ordinance does not cover is checked under the state law only.
  const local = localApplies(ctx);
  const layer = ctx.location ? rs.local?.layers[ctx.location] : undefined;
  const ruleIds = [...draft.ruleIds];
  const localCitations: string[] = [];
  const actions: string[] = [...(draft.actions ?? [])];
  if (status === 'clear' || status === 'disclose' || status === 'conditional') {
    if (local) flags.push('local_rules_not_checked');
    if (local && draft.localSensitive && status !== 'conditional') {
      if (layer) {
        const l = applyLocal(fee, layer, ctx.monthlyRent ?? null, status);
        status = l.status;
        if (l.headline) headline = l.headline;
        if (l.explanation) explanation = l.explanation;
        actions.unshift(...l.actions);
        confirm.unshift(...l.confirm);
        notes.push(...l.notes);
        flags.push(...l.flags);
        localCitations.push(...l.citations);
      } else if (status === 'clear') {
        status = 'unknown';
        headline = 'No issue found under the state law — local rules not checked';
        explanation = `${explanation} Deposits, move-in fees and late fees are the charges local ordinances regulate most, so we cannot give this one a pass here.`;
      }
    }
    notes.push(localNote(ctx, rs));
    if (local && !ruleIds.includes(LOCAL_RULE)) ruleIds.push(LOCAL_RULE);
  }
  // A local duty outside the ordinance layers (it applies whatever the RLTO or RTLO coverage).
  const localExtra = outcome?.type === 'disclosure' && ctx.location ? outcome.localNotes?.[ctx.location] : undefined;
  if (localExtra && (status === 'clear' || status === 'disclose')) {
    if (status === 'clear') {
      status = 'disclose';
      headline = `Not prohibited — ${localExtra.label} to confirm`;
    }
    confirm.unshift(localExtra.text);
    localCitations.push(localExtra.source);
  }
  // A non-optional fee needs its amount and how often it is charged before it can be written down.
  // Missing either, it is not a pass; a fee already over a limit stays over it, with the gap added.
  if (outcome?.type === 'disclosure' && fee.optional !== true) {
    const missing: string[] = [];
    if (fee.amount === null) {
      missing.push('amount');
      flags.push('amount_missing');
    }
    if (fee.frequency === null) {
      missing.push('how often it is charged');
      flags.push('frequency_missing');
    }
    // A fee charged only when something happens is listed with its trigger (Illinois attorney, 2026-11-21).
    const noTrigger = fee.frequency === 'per_occurrence' && !(fee.trigger ?? '').trim();
    if (noTrigger) flags.push('trigger_missing');
    if (missing.length || noTrigger) {
      const what = missing.join(' and ');
      const need = [what ? `the ${what}` : '', noTrigger ? 'when it applies' : ''].filter(Boolean).join(' and ');
      if (status === 'clear' || status === 'disclose') {
        status = 'unknown';
        headline = noTrigger ? `Say when this fee applies${what ? ` and enter the ${what}` : ''} to finish it` : `Enter the ${what} to finish this fee`;
        explanation = `What this fee covers is not on the prohibited list in (c). As a non-optional fee it has to be disclosed under (b), and we need ${need} to write a disclosure line for it and to check it against any limit.`;
      }
      if (noTrigger) actions.unshift('Say when this fee applies: the event that triggers it, such as rent still unpaid after a set day. It is listed with that trigger on the fee page.');
      if (what) actions.unshift(`Add the ${what} for this fee.`);
      draft.disclosureText = null;
    }
  }

  // No copy-ready disclosure line for a fee that is over a local limit or could not be checked.
  if (status === 'unknown' || flags.includes('local_limit_exceeded')) draft.disclosureText = null;

  const uniqueRuleIds = [...new Set(ruleIds)];
  return {
    feeId: fee.id,
    status,
    headline,
    explanation,
    ruleIds: uniqueRuleIds,
    citations: [...new Set([...uniqueRuleIds.map((id) => ruleById(rs, id).source), ...(draft.citations ?? []), ...localCitations])],
    actions,
    confirm,
    notes,
    disclosureText: draft.disclosureText ?? null,
    flags: [...new Set(flags)],
    ruleVersion: rs.meta.version,
    ...(status === 'clear' ? { qualifier: clearQualifier(ctx, rs, local ? layer : undefined, localCitations.length > 0) } : {}),
  };
}

/**
 * Beside every favourable result (Illinois attorney, 2026-11-21): the sentence the attorney gave,
 * then the date of the rules and what was checked locally. The provisions are the result's citations.
 */
function clearQualifier(ctx: EvalContext, rs: Ruleset, layer: LocalLayer | undefined, localChecked: boolean): string {
  const local = layer
    ? localChecked
      ? `Of the ${layer.shortName}, only the provisions listed below were checked.`
      : `The ${layer.shortName} was not checked for this fee.`
    : ctx.localCoverage === 'excluded' || ctx.localCoverage === 'own_ordinance'
      ? 'Local ordinances were not checked; see the notes.'
      : 'Local ordinances were not checked.';
  return `Based on your answers, this check found no issue under the provisions listed below. Rules last checked against the statute on ${longDate(rs.meta.lastVerified)}. ${local} The result depends on your answers being accurate and complete, and it does not mean the lease as a whole complies with the law.`;
}

/**
 * Charges that are compared with a limit as a total: every application charge of one application
 * against the (c)(1) cap, and, where the local ordinance sets a limit, the late fees of one month and
 * the deposits under one lease. A single-property check cannot tell two applications or two months
 * apart, so it adds them up (the cautious course) unless the landlord confirms they are never
 * charged together. Only groups with two or more priced members over the limit are returned.
 */
export function chargeGroups(fees: FeeInput[], ctx: EvalContext, rs: Ruleset): ChargeGroupCheck[] {
  const out: ChargeGroupCheck[] = [];
  const add = (kind: ChargeGroup, members: FeeInput[], cap: number) => {
    if (members.length < 2) return;
    const total = round2(members.reduce((n, f) => n + (f.amount ?? 0), 0));
    if (total <= cap) return;
    const signature = members.map((f) => `${f.id}:${f.amount}`).sort().join('|');
    out.push({ kind, feeIds: members.map((f) => f.id), total, cap, signature, separate: ctx.separateCharges?.[kind] === signature });
  };
  const priced = fees.filter((f) => f.amount !== null && f.optional !== true);

  add('application', priced.filter((f) => f.purpose === 'application' && f.subPurpose === 'app_fee'), rs.meta.applicationFeeCap);

  const layer =
    localApplies(ctx) ? rs.local?.layers[ctx.location] : undefined;
  const rent = ctx.monthlyRent ?? null;
  if (layer && rent !== null) {
    const late = layer.limits.late;
    if (late?.kind === 'late_formula') {
      const cap = round2((late.base ?? 0) + (late.rate ?? 0) * Math.max(0, rent - (late.threshold ?? 0)));
      add('late', priced.filter((f) => f.purpose === 'deposit_movein_late' && f.subPurpose === 'late'), cap);
    }
    const deposit = layer.limits.deposit;
    if (deposit?.kind === 'months_cap') {
      add('deposit', priced.filter((f) => f.purpose === 'deposit_movein_late' && f.subPurpose === 'deposit'), round2((deposit.months ?? 0) * rent));
    }
  }
  return out;
}

/** What the result says about a group that is over its limit. Shared by the results and the checker. */
export function groupWording(g: ChargeGroupCheck, fees: FeeInput[], ctx: EvalContext, rs: Ruleset) {
  const names = g.feeIds.map((id) => fees.find((f) => f.id === id)?.name.trim() || 'unnamed fee').join(', ');
  const layer = ctx.location ? rs.local?.layers[ctx.location] : undefined;
  const rent = money(ctx.monthlyRent ?? null);
  switch (g.kind) {
    case 'application':
      return {
        headline: `Together over the $${g.cap} application fee cap`,
        explanation: `Your application charges add up to ${money(g.total)} (${names}). The $${g.cap} cap in (c)(1) covers what an applicant pays to apply, background checks included, so we add up charges made for the same application. A charge above $${g.cap} is allowed only for a third-party background check that meets all three conditions in (c)(1).`,
        action: `Keep the total for one application at $${g.cap} or less. If these charges are never made for the same application, confirm that under the fee list.`,
        confirmLabel: 'These charges are never made for the same application.',
        citations: [] as string[],
      };
    case 'late':
      return {
        headline: `Together over the ${layer?.shortName ?? 'local'} late fee limit`,
        explanation: `Your late fees add up to ${money(g.total)} (${names}). Under ${layer?.name ?? 'the local ordinance'}, the late fee limit at ${rent} monthly rent is ${money(g.cap)} per month, and it applies to all late charges on the same month's rent together.`,
        action: `Keep all late charges on one month's rent at ${money(g.cap)} or less together. If these late fees can never apply to the same month's rent, confirm that under the fee list.`,
        confirmLabel: "These late fees can never apply to the same month's rent.",
        citations: layer?.limits.late?.source ? [layer.limits.late.source] : [],
      };
    case 'deposit':
      return {
        headline: `Together over the ${layer?.shortName ?? 'local'} deposit limit`,
        explanation: `Your deposits add up to ${money(g.total)} (${names}). Under ${layer?.name ?? 'the local ordinance'}, a security deposit may not be more than ${layer?.limits.deposit?.months ?? ''} times the monthly rent, whatever it is called: ${money(g.cap)} at ${rent} rent.`,
        action: `Keep the total held as security deposit at ${money(g.cap)} or less. If these are never both held under the same lease, confirm that under the fee list.`,
        confirmLabel: 'These are never both held under the same lease.',
        citations: layer?.limits.deposit?.source ? [layer.limits.deposit.source] : [],
      };
  }
}

/** Every fee checked on its own, then the groups in chargeGroups() checked as totals. Same order as `fees`. */
export function evaluateFees(fees: FeeInput[], ctx: EvalContext, rs: Ruleset): FeeResult[] {
  const results = fees.map((f) => evaluateFee(f, ctx, rs));
  for (const g of chargeGroups(fees, ctx, rs)) {
    const w = groupWording(g, fees, ctx, rs);
    for (const id of g.feeIds) {
      const i = fees.findIndex((f) => f.id === id);
      const r = results[i];
      if (!r) continue;
      if (g.separate) {
        results[i] = { ...r, notes: [...r.notes, 'You confirmed this charge is never made together with the others in its group, so it is checked on its own.'] };
        continue;
      }
      if (r.status === 'clear' || r.status === 'disclose') {
        results[i] = {
          ...r,
          status: 'conditional',
          headline: w.headline,
          explanation: w.explanation,
          actions: [w.action, ...r.actions],
          qualifier: undefined,
          citations: [...new Set([...r.citations, ...w.citations])],
          disclosureText: null,
          flags: [...new Set([...r.flags, 'group_total_over' as const])],
        };
      } else {
        // Already prohibited, over a limit or not checkable: that result stands; the total is added.
        results[i] = { ...r, notes: [...r.notes, w.explanation], flags: [...new Set([...r.flags, 'group_total_over' as const])] };
      }
    }
  }
  return results;
}
