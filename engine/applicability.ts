import { longDate, ruleById } from './format';
import type { Applicability, Intake, LeaseTiming, Ruleset } from './types';

/**
 * Lease signing date -> timing bucket.
 * The statute says "entered into after the effective date"; Legal Aid and others
 * write "on or after". A lease signed on the effective date itself is treated as
 * covered (the conservative reading) and flagged as a boundary case.
 */
export function leaseTimingFromDate(
  isoDate: string,
  rs: Ruleset,
): { timing: LeaseTiming; boundary: boolean } {
  const eff = rs.meta.statute.effectiveDate;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return { timing: 'unsure', boundary: false };
  if (isoDate === eff) return { timing: 'on_or_after', boundary: true };
  return { timing: isoDate > eff ? 'on_or_after' : 'before', boundary: false };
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
      notes: ['You can run the check now to see what would have to change at the next renewal.'],
      ruleIds: [applicability.id],
      citations: [applicability.source],
    };
  }

  const notes: string[] = [];
  if (intake.leaseTiming === 'on_or_after') {
    notes.push(
      `For screening, this tool flags agreements entered into on ${eff} as potentially covered; §35(e) says “after the effective date” and does not expressly include that day.`,
    );
  }

  if (exemptionRuledOut && intake.leaseTiming === 'on_or_after') {
    return {
      outcome: 'covered',
      headline: `${cite} applies to this lease`,
      body: [
        `The property is not exempt and the lease is entered into after ${eff} (or on that day, which this tool treats as potentially covered), so the fee disclosure rules and the fee limits in (c) apply.`,
      ],
      notes,
      ruleIds: [applicability.id, exemption.id],
      citations: [applicability.source],
    };
  }

  const missing: string[] = [];
  if (!exemptionRuledOut) missing.push('whether the owner lives in the building and how many units it has');
  if (intake.leaseTiming !== 'on_or_after') missing.push('when the lease is or will be signed');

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
