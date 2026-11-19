import { longDate } from '@/engine/format';
import type { LocalLayer } from '@/engine/types';
import { ilRuleset as rs } from '@/rules/il';

const eff = longDate(rs.meta.statute.effectiveDate);
const cite = rs.meta.statute.citation;

/** Short statements that keep their conditions when quoted alone. Used on the home page and in llms.txt. */
export const IL_KEY_FACTS: string[] = [
  `${cite} applies to residential leases entered into after ${eff}. Units in owner-occupied premises with six or fewer units are exempt.`,
  `For covered leases, application fees, background checks included, are capped at $${rs.meta.applicationFeeCap}. A third-party background check can cost more only under the conditions in §35(c)(1): it actually costs more than $${rs.meta.applicationFeeCap}, the landlord pays it up front, and the landlord bills the applicant with the provider’s receipt within ${rs.meta.billingWindowDays} days.`,
  'For covered leases, ten specified fees are prohibited, each within the terms of its own subsection.',
  'For covered leases, non-optional fees must be stated on the first page of the lease, and disclosed clearly and conspicuously in the listing, or on a web page it links to, when the unit is listed.',
  'Section 35 sets no statewide late fee cap, no ban or cap on move-in fees, and no security deposit cap. Local ordinances can have their own limits.',
];

/** Chicago and Cook County limits at one monthly rent, computed from rules/il/local.json. */
export function localLimitsAt(rent: number) {
  const layer = (id: 'chicago' | 'cook') => rs.local?.layers[id] as LocalLayer;
  const lateCap = (id: 'chicago' | 'cook') => {
    const late = layer(id).limits.late!;
    return Math.round(((late.base ?? 0) + (late.rate ?? 0) * Math.max(0, rent - (late.threshold ?? 0))) * 100) / 100;
  };
  const cookDepositMonths = layer('cook').limits.deposit?.months ?? null;
  return {
    rent,
    chicagoLateFee: lateCap('chicago'),
    cookLateFee: lateCap('cook'),
    cookDepositMonths,
    cookDepositCap: cookDepositMonths === null ? null : Math.round(rent * cookDepositMonths * 100) / 100,
  };
}
