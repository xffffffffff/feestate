import { emptyFee, evaluateFees, groupFees, type FeeGroups, type FeeInput, type PartyInfo, type UtilitiesInfo } from '@/engine';
import { ilRuleset } from '@/rules/il';

// Made-up data for example documents: the first-page generator shows it while the visitor has no
// fee list, and the Landlord Pack shows a complete example of every document before purchase.
// Every document built from it carries the EXAMPLE mark.
// The example goes through the fee check like a real list, so it shows only what a settled list
// would show: every fee has a purpose, an amount, how often it is charged and whether it is optional.

const settled = { onFirstPage: true, inListing: true } as const;

export const EXAMPLE_FEES: FeeInput[] = [
  { ...emptyFee('ex1'), ...settled, name: 'Move-in fee', amount: 350, frequency: 'one_time', optional: false, purpose: 'deposit_movein_late', subPurpose: 'move_in' },
  { ...emptyFee('ex2'), ...settled, name: 'Key and fob fee', amount: 75, frequency: 'one_time', optional: false, purpose: 'amenities' },
  { ...emptyFee('ex3'), ...settled, name: 'Pet fee', amount: 35, frequency: 'monthly', optional: false, purpose: 'amenities' },
  { ...emptyFee('ex4'), ...settled, name: 'Trash and recycling', amount: 20, frequency: 'monthly', optional: false, purpose: 'utilities' },
  { ...emptyFee('ex5'), ...settled, name: 'Late fee', amount: 50, frequency: 'per_occurrence', trigger: 'rent still unpaid after the 5th of the month', optional: false, purpose: 'deposit_movein_late', subPurpose: 'late' },
  { ...emptyFee('ex6'), ...settled, name: 'Garage parking', amount: 150, frequency: 'monthly', optional: true, purpose: 'amenities' },
  { ...emptyFee('ex7'), name: 'Application fee', amount: 45, frequency: 'one_time', purpose: 'application', subPurpose: 'app_fee', reportPolicy: 'exempt' },
  { ...emptyFee('ex8'), ...settled, name: 'Security deposit', amount: 1450, frequency: 'one_time', optional: false, purpose: 'deposit_movein_late', subPurpose: 'deposit' },
];
/** The example property is outside Chicago and Cook County (Springfield). */
export const EXAMPLE_GROUPS: FeeGroups = groupFees(EXAMPLE_FEES, evaluateFees(EXAMPLE_FEES, { location: 'other_il' }, ilRuleset));
export const EXAMPLE_PARTY: PartyInfo = {
  landlord: 'Example Property Management LLC',
  tenants: 'Jordan Lee and Sam Rivera',
  address: '100 Example Avenue, Springfield, IL',
  unit: '3A',
  leaseStart: 'February 1, 2027',
  leaseEnd: 'January 31, 2028',
  monthlyRent: 1450,
};
export const EXAMPLE_UTILITIES: UtilitiesInfo = { mode: 'some', included: 'water, sewer', tenantPays: 'electric, gas, internet' };
