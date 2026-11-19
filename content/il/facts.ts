import { longDate } from '@/engine/format';
import { ilRuleset as rs } from '@/rules/il';

const eff = longDate(rs.meta.statute.effectiveDate);
const cite = rs.meta.statute.citation;

/** Short statements that keep their conditions when quoted alone. Used on the home page and in llms.txt. */
export const IL_KEY_FACTS: string[] = [
  `${cite} applies to residential leases entered into after ${eff}. Units in owner-occupied premises with six or fewer units are exempt.`,
  `Application fees, background checks included, are capped at $${rs.meta.applicationFeeCap}, with one exception for third-party background checks.`,
  'Ten specified fees are prohibited, each within the terms of its own subsection.',
  'Non-optional fees must be stated on the first page of the lease and disclosed in the listing or an accompanying web link.',
  'Section 35 sets no statewide late fee cap, no ban or cap on move-in fees, and no security deposit cap. Local ordinances can have their own limits.',
];
