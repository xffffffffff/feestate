import { describe, expect, it } from 'vitest';
import {
  buildReportText,
  assessApplicability,
  checkListing,
  emptyFee,
  evaluateFees,
  extractFeeCandidates,
  findFeesInText,
  matchName,
  parseFeeLine,
  suggestedPurposes,
  summarize,
  type FeeInput,
} from '@/engine';
import { ilRuleset as rs } from '@/rules/il';

describe('extractFeeCandidates', () => {
  it('pulls name + amount pairs out of lease text', () => {
    const text = `
      4. FEES. Tenant shall pay a non-refundable move-in fee of $400 at signing.
      A pet fee of $35 per month applies to each pet. Lease renewal fee: $100.
      Rent is $1,850 per month, due on the 1st.
      Late fee - $75 if rent is received after the 5th.
    `;
    const found = extractFeeCandidates(text);
    const byName = Object.fromEntries(found.map((f) => [f.name, f]));
    expect(byName['Move-in Fee']?.amount).toBe(400);
    expect(byName['Pet Fee']?.amount).toBe(35);
    expect(byName['Pet Fee']?.frequency).toBe('monthly');
    expect(byName['Lease Renewal Fee']?.amount).toBe(100);
    expect(byName['Late Fee']?.amount).toBe(75);
    // Rent has no fee keyword and must not be picked up.
    expect(found.some((f) => f.amount === 1850)).toBe(false);
  });

  it('returns nothing for text without fees', () => {
    expect(extractFeeCandidates('Sunny two-bedroom near the park. Rent $1,400.')).toEqual([]);
    expect(extractFeeCandidates('')).toEqual([]);
  });

  it('handles thousands separators and cents', () => {
    const found = extractFeeCandidates('Security deposit: $1,500.00');
    expect(found[0]?.amount).toBe(1500);
    expect(found[0]?.name).toBe('Security Deposit');
  });
});

describe('parseFeeLine', () => {
  it('reads one fee typed by hand, in the shapes people type', () => {
    expect(parseFeeLine('Pet fee $35 per month')).toEqual({ name: 'Pet fee', amount: 35, frequency: 'monthly' });
    expect(parseFeeLine('  $400 move-in fee, one-time ')).toEqual({ name: 'Move-in fee', amount: 400, frequency: 'one_time' });
    expect(parseFeeLine('Parking - 150/mo')).toEqual({ name: 'Parking', amount: 150, frequency: 'monthly' });
    expect(parseFeeLine('Security deposit: $1,500.00')).toEqual({ name: 'Security deposit', amount: 1500, frequency: null });
    expect(parseFeeLine('Late fee of $75 each time')).toEqual({ name: 'Late fee', amount: 75, frequency: 'per_occurrence' });
  });
  it('keeps a bare name and never invents an amount or a frequency', () => {
    expect(parseFeeLine('Administrative fee')).toEqual({ name: 'Administrative fee', amount: null, frequency: null });
    expect(parseFeeLine('Unit 4B key fee')).toEqual({ name: 'Unit 4B key fee', amount: null, frequency: null });
  });
  it('returns nothing when there is no name', () => {
    expect(parseFeeLine('')).toBeNull();
    expect(parseFeeLine('   ')).toBeNull();
    expect(parseFeeLine('$50')).toBeNull();
    expect(parseFeeLine('per month')).toBeNull();
  });
});

describe('findFeesInText', () => {
  it('finds fees in prose and in bare list lines, and leaves the rent out', () => {
    const found = findFeesInText(
      ['4. FEES. Tenant shall pay a non-refundable move-in fee of $400 at signing.', 'Lease renewal fee: $100', 'Parking 150/mo', 'Rent is $1,850 per month, due on the 1st.', 'Monthly rent: $1,850'].join('\n'),
    );
    expect(found.map((f) => [f.name, f.amount, f.frequency])).toEqual([
      ['Move-in Fee', 400, 'one_time'],
      ['Lease Renewal Fee', 100, 'one_time'],
      ['Parking', 150, 'monthly'],
    ]);
  });
  it('does not list the same fee twice', () => {
    const found = findFeesInText('Pet fee $35 per month\nPet fee $35 per month');
    expect(found).toHaveLength(1);
  });
  it('returns nothing for text without fees', () => {
    expect(findFeesInText('Sunny two-bedroom near the park.\nAvailable January 15.')).toEqual([]);
  });
});

describe('name matching', () => {
  it('suggests a purpose but is only a prompt', () => {
    expect(suggestedPurposes('Lease Renewal Fee', rs)).toContain('renewal');
    expect(suggestedPurposes('Administrative fee', rs)).toEqual(['management']);
    expect(suggestedPurposes('Resident benefit package', rs)).toEqual([]);
    expect(matchName('', rs)).toEqual([]);
  });
});

describe('checkListing', () => {
  const fees: FeeInput[] = [
    { ...emptyFee('a'), name: 'Pet fee', amount: 35, frequency: 'monthly', purpose: 'amenities', optional: false },
    { ...emptyFee('b'), name: 'Move-in fee', amount: 400, frequency: 'one_time', purpose: 'deposit_movein_late', subPurpose: 'move_in', optional: false },
    { ...emptyFee('c'), name: 'Garage parking', amount: 150, frequency: 'monthly', purpose: 'amenities', optional: true },
    { ...emptyFee('d'), name: 'Lease renewal fee', amount: 100, purpose: 'renewal', subPurpose: 'renewal' },
  ];
  const results = evaluateFees(fees, { location: 'other_il' }, rs);

  it('flags a missing utilities statement and missing fees', () => {
    const report = checkListing('Bright 2BR in Oak Park. $1,850/mo. Pet fee $35 monthly.', fees, results, rs);
    const byId = Object.fromEntries(report.items.map((i) => [i.id, i]));
    expect(byId['utilities']?.status).toBe('disclose');
    expect(byId['fee-a']?.status).toBe('clear');
    expect(byId['fee-b']?.status).toBe('disclose');
    // optional and prohibited fees are not expected in the listing
    expect(byId['fee-c']).toBeUndefined();
    expect(byId['fee-d']).toBeUndefined();
  });

  it('finds a utilities statement', () => {
    const report = checkListing('Rent includes water and trash; tenant pays electric and gas.', [], [], rs);
    expect(report.items.find((i) => i.id === 'utilities')?.status).toBe('clear');
  });

  it('cannot check a linked page and says so', () => {
    const report = checkListing(
      'Great unit. Utilities not included. Full fee schedule: https://example.com/fees',
      fees,
      results,
      rs,
    );
    expect(report.items.find((i) => i.id === 'fee-b')?.status).toBe('unknown');
    expect(report.links).toEqual(['https://example.com/fees']);
  });

  it('flags a fee that is named without its amount', () => {
    const report = checkListing('Utilities included. A move-in fee applies. Pet fee $35.', fees, results, rs);
    expect(report.items.find((i) => i.id === 'fee-b')?.status).toBe('disclose');
  });

  it('never reports a listing as compliant', () => {
    const report = checkListing(
      'Rent includes heat. Pet fee $35 per month. Move-in fee $400.',
      fees,
      results,
      rs,
    );
    const text = report.items.map((i) => `${i.title} ${i.detail}`).join(' ');
    expect(text).not.toMatch(/\bcompl(iant|ies)\b/i);
    expect(report.items.every((i) => i.status === 'clear')).toBe(true);
  });

  it('does not tell a landlord to advertise a fee the check could not classify', () => {
    const vague: FeeInput[] = [{ ...emptyFee('v'), name: 'Administrative fee', amount: 150 }];
    const report = checkListing(
      'Nice unit. Utilities included.',
      vague,
      evaluateFees(vague, { location: 'other_il' }, rs),
      rs,
    );
    const item = report.items.find((i) => i.id === 'fee-v');
    expect(item?.status).toBe('unknown');
    expect(item?.detail).toContain('Finish the fee check');
  });

  it('does not pair a fee name with another fee’s amount', () => {
    const parking: FeeInput[] = [{ ...emptyFee('p'), name: 'Parking', amount: 50, frequency: 'monthly', purpose: 'amenities', optional: false }];
    const r = evaluateFees(parking, { location: 'other_il' }, rs);
    const item = checkListing('Utilities included. Parking $20 per month, Storage $50 per month.', parking, r, rs).items.find(
      (i) => i.id === 'fee-p',
    );
    expect(item?.status).toBe('unknown');
    expect(item?.evidence).toContain('Parking $20');
    // amount before the name, several fees in one sentence
    const two: FeeInput[] = [
      { ...emptyFee('x'), name: 'Pet fee', amount: 35, frequency: 'monthly', purpose: 'amenities', optional: false },
      { ...emptyFee('y'), name: 'Move-in fee', amount: 400, frequency: 'one_time', purpose: 'deposit_movein_late', subPurpose: 'move_in', optional: false },
    ];
    const rep = checkListing('Utilities included. $35 pet fee and $400 move-in fee.', two, evaluateFees(two, { location: 'other_il' }, rs), rs);
    expect(rep.items.find((i) => i.id === 'fee-x')?.status).toBe('clear');
    expect(rep.items.find((i) => i.id === 'fee-y')?.status).toBe('clear');
  });

  it('does not report an amount as found when the fee has none', () => {
    const noAmount: FeeInput[] = [{ ...emptyFee('n'), name: 'Pet fee', amount: null, frequency: 'monthly', purpose: 'amenities', optional: false }];
    const item = checkListing('Utilities included. Pet fee applies.', noAmount, evaluateFees(noAmount, { location: 'other_il' }, rs), rs).items.find(
      (i) => i.id === 'fee-n',
    );
    expect(item?.status).toBe('unknown');
    expect(item?.title).not.toMatch(/appears in the listing/);
  });

  it('handles empty input', () => {
    expect(checkListing('   ', fees, results, rs).empty).toBe(true);
  });
});

describe('summary and report text', () => {
  const fees: FeeInput[] = [
    { ...emptyFee('a'), name: 'Lease renewal fee', amount: 100, purpose: 'renewal', subPurpose: 'renewal' },
    { ...emptyFee('b'), name: 'Application fee', amount: 75, purpose: 'application', subPurpose: 'app_fee' },
    { ...emptyFee('c'), name: 'Pet fee', amount: 35, frequency: 'monthly', purpose: 'amenities', optional: false, onFirstPage: false, inListing: false },
    { ...emptyFee('d'), name: 'Administrative fee', amount: 150 },
    { ...emptyFee('e'), name: 'Garage parking', amount: 150, frequency: 'monthly', purpose: 'amenities', optional: true },
  ];
  const results = evaluateFees(fees, { location: 'other_il' }, rs);

  it('counts each state', () => {
    const s = summarize(results);
    expect(s.counts).toEqual({ prohibited: 1, conditional: 1, disclose: 1, unknown: 1, clear: 1 });
    expect(s.headline).toContain('1 to remove');
  });

  it('builds a plain-text report with citations and a disclaimer', () => {
    const intake = { location: 'other_il' as const, ownerOccupied: false, sixOrFewerUnits: false, leaseTiming: 'after' as const, monthlyRent: null };
    const text = buildReportText({
      intake,
      applicability: assessApplicability(intake, rs),
      fees,
      results,
      rs,
      generatedOn: '2026-11-15',
    });
    expect(text).toContain('765 ILCS 705/35(c)(3)');
    expect(text).toContain('Pet fee: $35, per month. Non-optional.');
    expect(text).toContain('not legal advice');
    expect(text).toContain(`rules version ${rs.meta.version}`);
    // prohibited first
    expect(text.indexOf('Lease renewal fee')).toBeLessThan(text.indexOf('Garage parking'));
  });
});

// Review 2026-11-19: finding a fee's wording in a listing never clears the fee itself.
describe('listing check keeps the fee check next to the wording', () => {
  it('an unclassified $75 fee found in the listing is not a pass', () => {
    const fees = [{ ...emptyFee('l'), name: 'Lockout fee', amount: 75, frequency: 'per_occurrence' as const }];
    const item = checkListing('Utilities included. Lockout fee $75.', fees, evaluateFees(fees, { location: 'other_il' }, rs), rs).items.find((i) => i.id === 'fee-l')!;
    expect(item.status).not.toBe('clear');
    expect(item.feeCheck?.status).toBe('unknown');
    expect(item.title).toContain('still needs attention');
  });

  it('a Chicago late fee over the limit is not a pass when found, and is not suggested when missing', () => {
    const fees = [{ ...emptyFee('l'), name: 'Late fee', amount: 100, frequency: 'monthly' as const, purpose: 'deposit_movein_late', subPurpose: 'late', optional: false, onFirstPage: true, inListing: true }];
    const results = evaluateFees(fees, { location: 'chicago', monthlyRent: 1200 }, rs);
    const found = checkListing('Utilities included. Late fee $100.', fees, results, rs).items.find((i) => i.id === 'fee-l')!;
    expect(found.status).toBe('conditional');
    const missing = checkListing('Utilities included. Pet friendly.', fees, results, rs).items.find((i) => i.id === 'fee-l')!;
    expect(missing.status).toBe('conditional');
    expect(missing.detail).not.toContain('Add this fee and its amount');
  });

  it('a settled fee found next to its amount is still shown with its own check', () => {
    const fees = [{ ...emptyFee('p'), name: 'Pet fee', amount: 35, frequency: 'monthly' as const, purpose: 'amenities', optional: false, onFirstPage: true, inListing: true }];
    const item = checkListing('Utilities included. Pet fee $35 per month.', fees, evaluateFees(fees, { location: 'other_il' }, rs), rs).items.find((i) => i.id === 'fee-p')!;
    expect(item.status).toBe('clear');
    expect(item.feeCheck?.status).toBe('clear');
  });
});
