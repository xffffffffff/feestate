import { emptyFee, groupFees, type FeeGroups, type FeeInput, type PartyInfo, type UtilitiesInfo } from '@/engine';

// Made-up data for example documents: the first-page generator shows it while the visitor has no
// fee list, and the Landlord Pack shows a complete example of every document before purchase.
// Every document built from it carries the EXAMPLE mark.

export const EXAMPLE_FEES: FeeInput[] = [
  { ...emptyFee('ex1'), name: 'Move-in fee', amount: 350, frequency: 'one_time', optional: false },
  { ...emptyFee('ex2'), name: 'Key and fob fee', amount: 75, frequency: 'one_time', optional: false },
  { ...emptyFee('ex3'), name: 'Pet fee', amount: 35, frequency: 'monthly', optional: false },
  { ...emptyFee('ex4'), name: 'Trash and recycling', amount: 20, frequency: 'monthly', optional: false },
  { ...emptyFee('ex5'), name: 'Late fee', amount: 50, frequency: 'per_occurrence', optional: false },
  { ...emptyFee('ex6'), name: 'Garage parking', amount: 150, frequency: 'monthly', optional: true },
  { ...emptyFee('ex7'), name: 'Application fee', amount: 45, frequency: 'one_time', purpose: 'application', subPurpose: 'app_fee' },
];
export const EXAMPLE_GROUPS: FeeGroups = groupFees(EXAMPLE_FEES, []);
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
