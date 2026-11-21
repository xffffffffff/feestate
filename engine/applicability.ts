import { longDate, ruleById } from './format';
import type { Applicability, Intake, LeaseTiming, Ruleset } from './types';

const LEASE_TIMINGS: readonly LeaseTiming[] = ['after', 'on_effective_date', 'before', 'unsure'];

/**
 * A saved answer, or null if it is not a current one. The old "on or after" answer cannot be
 * split into "after" and "on the date", so it comes back as null and the question is asked again.
 */
export function normalizeLeaseTiming(value: unknown): LeaseTiming | null {
  return LEASE_TIMINGS.includes(value as LeaseTiming) ? (value as LeaseTiming) : null;
}

/**
 * Lease signing date -> timing bucket.
 * The statute says "entered into after the effective date"; Legal Aid and others
 * write "on or after". A lease signed on the effective date itself is checked as if
 * covered (the cautious course) and reported as a boundary case, not as covered.
 */
export function leaseTimingFromDate(
  isoDate: string,
  rs: Ruleset,
): { timing: LeaseTiming; boundary: boolean } {
  const eff = rs.meta.statute.effectiveDate;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return { timing: 'unsure', boundary: false };
  if (isoDate === eff) return { timing: 'on_effective_date', boundary: true };
  return { timing: isoDate > eff ? 'after' : 'before', boundary: false };
}

export function assessApplicability(intake: Intake, rs: Ruleset): Applicability {
  const eff = longDate(rs.meta.statute.effectiveDate);
  const cite = rs.meta.statute.citation;
  const exemption = ruleById(rs, 'il-705-35-exemption');
  const applicability = ruleById(rs, 'il-705-35-e-applicability');

  const exempt = intake.ownerOccupied === true && intake.sixOrFewerUnits === true;
  const exemptionRuledOut = intake.ownerOccupied === false || intake.sixOrFewerUnits === false;

  if (exempt) {
    return {
      outcome: 'exempt',
      headline: 'This property appears to be exempt',
      body: [
        `You told us the owner lives in the building and it has six or fewer units. Both conditions together take a property outside ${cite}.`,
        'The exemption needs both conditions. An owner-occupied building with seven or more units is covered, and so is a small building the owner does not live in.',
      ],
      notes: [
        'Even where the section does not apply, tenants can still ask about fees and utilities and ask for a written lease.',
        'Other laws can still apply. A §35 exemption does not determine whether local rental rules apply; Chicago and Cook County have separate exclusions, and some provisions reach otherwise excluded units.',
        // Illinois attorney, 2026-11-19: an LLC's member living there is not by itself owner occupancy.
        'If an LLC alone owns the property, a member living there does not by itself make it owner-occupied: an LLC is a legal entity distinct from its members, and members have no interest in its property (805 ILCS 180/5-1(c), 180/30-1(a)).',
        // Cook County's separate duty for an excluded residence (Illinois attorney, 2026-11-19).
        ...(intake.location === 'cook'
          ? [
              'In suburban Cook County, a residence excluded from the county ordinance still has a duty: the owner must disclose the exclusion to prospective tenants in marketing materials and state it prominently on any application materials before accepting an application fee, a credit-check fee, or a holding fee (Cook County Code § 42-102(b)).',
            ]
          : []),
      ],
      ruleIds: [exemption.id],
      citations: [exemption.source],
    };
  }

  if (intake.leaseTiming === 'before') {
    return {
      outcome: 'not_yet_covered',
      headline: 'This lease is not covered — a new agreement later would be',
      body: [
        `${cite} applies to residential leases entered into after its effective date, ${eff}. It does not reach back to a lease signed before then.`,
        `A new lease agreement entered into after ${eff}, including one entered into at renewal, is covered unless the §35(e) exemption applies. Section 35 does not separately address automatic continuation of an existing lease.`,
        'If a new agreement is entered into at renewal, its fee list has to meet the new rules.',
      ],
      notes: [
        'You can run the check now to see what would have to change at the next renewal.',
        // Illinois attorney, 2026-11-21 (Q20): what counts as a new agreement is general lease law.
        'Whether a new agreement is entered into depends on what the parties actually agree. A replacement lease or materially renegotiated terms point toward one; an automatic renewal or an option exercised under the old lease may carry the old agreement forward; an established month-to-month tenancy does not become a new agreement each month.',
      ],
      ruleIds: [applicability.id],
      citations: [applicability.source],
    };
  }

  const onEffectiveDate = intake.leaseTiming === 'on_effective_date';
  const notes: string[] = [];
  if (onEffectiveDate) {
    notes.push(
      `§35(e) says “after the effective date” and does not expressly include ${eff}: read literally, coverage starts the next day, and no court or official interpretation has addressed ${eff} itself. Checking a lease entered into on that day as if the section applies is this tool’s cautious screening choice. Record the date the agreement was entered into; the move-in date alone does not decide coverage.`,
    );
  }

  if (exemptionRuledOut && onEffectiveDate) {
    return {
      outcome: 'boundary',
      headline: `Lease entered into on ${eff}: checked as if ${cite} applies`,
      body: [
        `The property is not exempt. §35(e) applies to leases entered into after ${eff} and does not expressly address a lease entered into on that day. As a cautious step, this tool checks this lease as if the fee disclosure rules and the fee limits in (c) apply.`,
      ],
      notes,
      ruleIds: [applicability.id, exemption.id],
      citations: [applicability.source],
    };
  }

  if (exemptionRuledOut && intake.leaseTiming === 'after') {
    return {
      outcome: 'covered',
      headline: `${cite} applies to this lease`,
      body: [
        `The property is not exempt and the lease is entered into after ${eff}, so the fee disclosure rules and the fee limits in (c) apply.`,
      ],
      notes,
      ruleIds: [applicability.id, exemption.id],
      citations: [applicability.source],
    };
  }

  const missing: string[] = [];
  if (!exemptionRuledOut) missing.push('whether the owner lives in the building and how many units it has');
  if (intake.leaseTiming !== 'after' && !onEffectiveDate) missing.push('when the lease is or will be signed');

  return {
    outcome: 'unsure',
    headline: 'We cannot tell yet whether the section applies',
    body: [
      `We are missing ${missing.join(', and ')}. The results below assume the section applies.`,
    ],
    notes,
    ruleIds: [applicability.id, exemption.id],
    citations: [applicability.source],
  };
}
