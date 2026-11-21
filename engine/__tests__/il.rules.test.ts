import { describe, expect, it } from 'vitest';
import {
  assessApplicability,
  emptyFee,
  evaluateFee,
  evaluateFees,
  leaseTimingFromDate,
  normalizeLeaseTiming,
  renamePatch,
  type FeeInput,
  type Intake,
  type Location,
  type Status,
} from '@/engine';
import { ilRuleset as rs } from '@/rules/il';
import cases from '@/rules/il/cases.json';

interface FeeCase {
  id: string;
  group: string;
  location: string;
  rent?: number;
  note?: string;
  fee: Partial<FeeInput>;
  expect: {
    status: string;
    rules?: string[];
    notStatus?: string[];
    flags?: string[];
    headlineIncludes?: string;
    hasDisclosureText?: boolean;
    citations?: string[];
    explanationIncludes?: string;
    confirmIncludes?: string;
  };
}

const feeCases = cases.fees as FeeCase[];

function run(c: FeeCase) {
  const fee: FeeInput = { ...emptyFee(c.id), ...c.fee };
  return evaluateFee(fee, { location: c.location as Location, monthlyRent: c.rent ?? null }, rs);
}

describe('IL ruleset integrity', () => {
  it('has unique rule ids, a source and a version on every rule', () => {
    const ids = rs.rules.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of rs.rules) {
      expect(r.source).toMatch(/^765 ILCS 705\/35/);
      expect(r.version).toBeTruthy();
      expect(r.lastVerified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('covers (c)(1) through (c)(11), each exactly once', () => {
    for (let n = 1; n <= 11; n += 1) {
      const matches = rs.rules.filter((r) => r.source === `765 ILCS 705/35(c)(${n})`);
      expect(matches, `(c)(${n})`).toHaveLength(1);
    }
    expect(rs.rules.filter((r) => /\(c\)\(\d+\)$/.test(r.source))).toHaveLength(11);
  });

  it('every test id named by a rule exists in cases.json', () => {
    const known = new Set([
      ...cases.fees.map((c) => c.id),
      ...cases.applicability.map((c) => c.id),
      ...cases.dates.map((c) => c.id),
    ]);
    for (const r of rs.rules) {
      for (const t of r.tests) expect(known.has(t), `${r.id} -> ${t}`).toBe(true);
    }
  });

  it('every decision rule has at least one regression case', () => {
    for (const r of rs.rules) {
      if (r.kind === 'remedies') continue;
      expect(r.tests.length, r.id).toBeGreaterThan(0);
    }
  });

  it('every purpose outcome points at a rule that exists', () => {
    const ids = new Set(rs.rules.map((r) => r.id));
    for (const p of rs.purposes) {
      const outcomes = [p.outcome, ...p.options.map((o) => o.outcome)].filter(Boolean);
      expect(outcomes.length, p.id).toBeGreaterThan(0);
      for (const o of outcomes) {
        if (!o) continue;
        if (o.type === 'prohibited' || o.type === 'application_fee_cap') expect(ids.has(o.rule)).toBe(true);
        if (o.type === 'disclosure' && o.relatedRule) expect(ids.has(o.relatedRule)).toBe(true);
        if (o.type === 'lease_term') for (const id of o.relatedRules ?? []) expect(ids.has(id), id).toBe(true);
      }
    }
  });

  it('every prohibited rule is reachable from a purpose option', () => {
    const reachable = new Set(
      rs.purposes.flatMap((p) =>
        p.options.flatMap((o) => (o.outcome.type === 'prohibited' ? [o.outcome.rule] : [])),
      ),
    );
    for (const r of rs.rules.filter((x) => x.kind === 'prohibited')) {
      expect(reachable.has(r.id), r.id).toBe(true);
    }
  });

  it('synonyms compile and only hint at rules that exist', () => {
    const ids = new Set(rs.rules.map((r) => r.id));
    const purposes = new Set(rs.purposes.map((p) => p.id));
    for (const s of rs.synonyms) {
      expect(() => new RegExp(s.pattern, 'i')).not.toThrow();
      expect(purposes.has(s.suggestPurpose), s.id).toBe(true);
      for (const h of s.ruleHints) expect(ids.has(h), `${s.id} -> ${h}`).toBe(true);
    }
  });

  it('effective date is 2027-01-01 and the cap is $50', () => {
    expect(rs.meta.statute.effectiveDate).toBe('2027-01-01');
    expect(rs.meta.applicationFeeCap).toBe(50);
    expect(rs.meta.billingWindowDays).toBe(14);
  });
});

for (const group of [...new Set(feeCases.map((c) => c.group))]) {
  describe(`IL fee cases — ${group}`, () => {
    for (const c of feeCases.filter((x) => x.group === group)) {
      it(c.id, () => {
        const r = run(c);
        expect(r.status).toBe(c.expect.status);
        for (const s of c.expect.notStatus ?? []) expect(r.status).not.toBe(s);
        for (const id of c.expect.rules ?? []) expect(r.ruleIds).toContain(id);
        for (const f of c.expect.flags ?? []) expect(r.flags).toContain(f);
        if (c.expect.headlineIncludes) expect(r.headline).toContain(c.expect.headlineIncludes);
        if (c.expect.hasDisclosureText === true) expect(r.disclosureText).toBeTruthy();
        if (c.expect.hasDisclosureText === false) expect(r.disclosureText).toBeNull();
        for (const cite of c.expect.citations ?? []) expect(r.citations).toContain(cite);
        if (c.expect.explanationIncludes) expect(r.explanation).toContain(c.expect.explanationIncludes);
        if (c.expect.confirmIncludes) expect(r.confirm.join(' ')).toContain(c.expect.confirmIncludes);
        // Every result traces back to the statute (or a named ordinance) and carries the rules version.
        expect(r.citations.length).toBeGreaterThan(0);
        expect(r.citations.some((cite) => /^765 ILCS 705\/35/.test(cite))).toBe(true);
        for (const cite of r.citations) expect(cite).toMatch(/^(765 ILCS 705\/35|765 ILCS 705\/30$|Chicago Municipal Code §|Cook County Code §)/);
        // Local citations appear only for Chicago and Cook County properties.
        if (c.location === 'other_il') for (const cite of r.citations) expect(cite).toMatch(/^765 ILCS/);
        expect(r.ruleVersion).toBe(rs.meta.version);
        expect(r.explanation.length).toBeGreaterThan(20);
      });
    }
  });
}

interface GroupCase {
  id: string;
  location: string;
  rent?: number;
  separate?: Record<string, string>;
  localCoverage?: 'covered' | 'excluded' | 'own_ordinance';
  fees: (Partial<FeeInput> & { id: string })[];
  expect: Record<string, string>;
  flags?: string[];
}

describe('IL charge groups — totals against one limit', () => {
  for (const c of (cases as unknown as { groups: GroupCase[] }).groups) {
    it(c.id, () => {
      const fees: FeeInput[] = c.fees.map((f) => ({ ...emptyFee(f.id), ...f }));
      const results = evaluateFees(fees, { location: c.location as Location, monthlyRent: c.rent ?? null, separateCharges: c.separate ?? {}, localCoverage: c.localCoverage ?? null }, rs);
      for (const [id, status] of Object.entries(c.expect)) {
        const r = results.find((x) => x.feeId === id)!;
        expect(r.status, id).toBe(status);
        if (status !== 'clear') expect(r.disclosureText, id).toBeNull();
        if (r.status === 'clear') expect(r.qualifier).toContain('does not mean the lease as a whole complies');
      }
      for (const f of c.flags ?? []) expect(results.some((r) => r.flags.includes(f as never))).toBe(true);
    });
  }
});

describe('IL invariants', () => {
  const statuses: Status[] = ['prohibited', 'conditional', 'disclose', 'unknown', 'clear'];

  it('a name alone never produces a pass or a prohibition', () => {
    const names = [
      'Administrative fee', 'Processing fee', 'Lease renewal fee', 'Late fee', 'Trip charge',
      'Convenience fee', 'Pest control', 'Random thing', '', 'Application fee', 'Walk-through fee',
    ];
    for (const name of names) {
      const r = evaluateFee({ ...emptyFee('x'), name, amount: 100 }, { location: 'other_il' }, rs);
      expect(r.status, name).toBe('unknown');
    }
  });

  it('renaming a fee withdraws the name/purpose confirmation given for the old name', () => {
    const fee: FeeInput = {
      ...emptyFee('x'), name: 'Pet fee', amount: 35, frequency: 'monthly', purpose: 'amenities',
      optional: false, onFirstPage: true, inListing: true,
    };
    const conflicted = { ...fee, ...renamePatch(fee, 'Pet renewal fee') };
    expect(evaluateFee(conflicted, { location: 'other_il' }, rs).flags).toContain('name_suggests_other_purpose');
    const confirmed = { ...conflicted, confirmedNotWhatNameSuggests: true };
    expect(evaluateFee(confirmed, { location: 'other_il' }, rs).status).not.toBe('unknown');
    // case and spacing only: the confirmation stays
    expect({ ...confirmed, ...renamePatch(confirmed, ' pet  Renewal fee ') }.confirmedNotWhatNameSuggests).toBe(true);
    const renamed = { ...confirmed, ...renamePatch(confirmed, 'Lease renewal fee') };
    expect(renamed.confirmedNotWhatNameSuggests).toBe(false);
    expect(evaluateFee(renamed, { location: 'other_il' }, rs).status).toBe('unknown');
  });

  it('a clear result always carries the qualifier beside it, and only a clear result does', () => {
    for (const c of feeCases) {
      const r = run(c);
      expect(statuses).toContain(r.status);
      if (r.status === 'clear') {
        // The sentence the Illinois attorney gave on 2026-11-21, then the rules date and local coverage.
        expect(r.qualifier).toMatch(/^Based on your answers, this check found no issue under the provisions listed below\./);
        expect(r.qualifier).toContain('Rules last checked against the statute on');
        expect(r.qualifier).toMatch(/Local ordinances were not checked|was not checked for this fee|only the provisions listed below were checked/);
        expect(r.qualifier).toContain('does not mean the lease as a whole complies');
      } else {
        expect(r.qualifier, c.id).toBeUndefined();
      }
    }
  });

  it('no result text promises compliance', () => {
    for (const c of feeCases) {
      const r = run(c);
      const text = [r.headline, r.explanation, ...r.actions, ...r.confirm, ...r.notes].join(' ');
      expect(text).not.toMatch(/\b(guarantee[sd]?|certified|fully compliant|is compliant|legally approved)\b/i);
    }
  });

  it('prohibited results never carry a copy-ready disclosure line', () => {
    for (const c of feeCases) {
      const r = run(c);
      if (r.status === 'prohibited') expect(r.disclosureText).toBeNull();
    }
  });

  it('late fees and Cook County deposits never pass without the monthly rent', () => {
    const base = { ...emptyFee('x'), amount: 100, frequency: 'one_time' as const, purpose: 'deposit_movein_late', optional: false, onFirstPage: true, inListing: true };
    for (const [sub, location] of [['late', 'chicago'], ['late', 'cook'], ['deposit', 'cook']] as [string, Location][]) {
      const r = evaluateFee({ ...base, name: sub, subPurpose: sub }, { location, monthlyRent: null }, rs);
      expect(r.status, `${sub}/${location}`).toBe('unknown');
      expect(r.flags).toContain('local_rent_needed');
    }
  });

  it('the local layer only ever makes a result stricter', () => {
    const order: Status[] = ['clear', 'disclose', 'unknown', 'conditional', 'prohibited'];
    for (const sub of ['deposit', 'move_in', 'late']) {
      for (const rent of [null, 400, 1000, 2500]) {
        for (const amount of [5, 50, 500, 5000]) {
          for (const disclosed of [true, false]) {
            const fee = { ...emptyFee('x'), name: sub, amount, frequency: 'one_time' as const, purpose: 'deposit_movein_late', subPurpose: sub, optional: false, onFirstPage: disclosed, inListing: disclosed };
            const state = evaluateFee(fee, { location: 'other_il', monthlyRent: rent }, rs);
            for (const location of ['chicago', 'cook'] as Location[]) {
              const local = evaluateFee(fee, { location, monthlyRent: rent }, rs);
              expect(order.indexOf(local.status), `${sub} ${location} rent=${rent} amount=${amount}`).toBeGreaterThanOrEqual(order.indexOf(state.status));
            }
          }
        }
      }
    }
  });

  it('local limits follow the published formulas', () => {
    const late = (location: Location, rent: number, amount: number) =>
      evaluateFee({ ...emptyFee('x'), name: 'Late fee', amount, frequency: 'per_occurrence', trigger: 'rent unpaid after the 5th', purpose: 'deposit_movein_late', subPurpose: 'late', optional: false, onFirstPage: true, inListing: true }, { location, monthlyRent: rent }, rs).status;
    // Chicago: $10 + 5% of rent above $500
    expect(late('chicago', 500, 10)).toBe('clear');
    expect(late('chicago', 500, 10.01)).toBe('conditional');
    expect(late('chicago', 2000, 85)).toBe('clear');
    expect(late('chicago', 2000, 85.01)).toBe('conditional');
    // Cook County: $10 + 5% of rent above $1,000
    expect(late('cook', 1000, 10)).toBe('clear');
    expect(late('cook', 2000, 60)).toBe('clear');
    expect(late('cook', 2000, 60.01)).toBe('conditional');
  });

  it('every local limit names its ordinance section', () => {
    for (const layer of Object.values(rs.local?.layers ?? {})) {
      for (const [key, limit] of Object.entries(layer!.limits)) {
        if (limit.kind !== 'note') expect(limit.source, `${layer!.id}/${key}`).toMatch(/§ \d/);
      }
      expect(layer!.sources.length).toBeGreaterThan(0);
    }
  });

  it('the application fee cap is inclusive at $50 and exclusive above', () => {
    const base = { ...emptyFee('x'), name: 'Application fee', purpose: 'application', subPurpose: 'app_fee', reportPolicy: 'exempt' as const };
    expect(evaluateFee({ ...base, amount: 50 }, { location: 'other_il' }, rs).status).toBe('clear');
    expect(evaluateFee({ ...base, amount: 50.01 }, { location: 'other_il' }, rs).status).toBe('conditional');
  });
});

describe('IL applicability', () => {
  for (const c of cases.applicability) {
    it(c.id, () => {
      const a = assessApplicability(c.intake as Intake, rs);
      expect(a.outcome).toBe(c.expect.outcome);
      expect(a.citations.length).toBeGreaterThan(0);
    });
  }
  for (const c of cases.dates) {
    it(c.id, () => {
      expect(leaseTimingFromDate(c.date, rs)).toEqual(c.expect);
    });
  }
  it('exemption needs both conditions', () => {
    const base: Intake = { location: 'other_il', ownerOccupied: true, sixOrFewerUnits: null, leaseTiming: 'after', monthlyRent: null };
    expect(assessApplicability(base, rs).outcome).not.toBe('exempt');
    expect(assessApplicability({ ...base, sixOrFewerUnits: false }, rs).outcome).toBe('covered');
  });
  it('does not state that §35 applies to a lease entered into on the effective date', () => {
    const a = assessApplicability(
      { location: 'other_il', ownerOccupied: false, sixOrFewerUnits: false, leaseTiming: 'on_effective_date', monthlyRent: null },
      rs,
    );
    expect(a.outcome).toBe('boundary');
    expect(a.headline).toContain('checked as if');
    expect(a.headline).not.toContain('applies to this lease');
    expect(a.notes.join(' ')).toContain('after the effective date');
  });
  it('asks again when a saved answer is the old "on or after" one', () => {
    expect(normalizeLeaseTiming('on_or_after')).toBeNull();
    expect(normalizeLeaseTiming('on_effective_date')).toBe('on_effective_date');
  });
});

// Illinois attorney, 2026-11-19: "excluded residence" and "town with its own ordinance" are two answers.
describe('local ordinance coverage answers', () => {
  const deposit: FeeInput = {
    ...emptyFee('d'), name: 'Security deposit', amount: 2000, frequency: 'one_time', purpose: 'deposit_movein_late',
    subPurpose: 'deposit', optional: false, onFirstPage: true, inListing: true,
  };
  const at = (localCoverage: 'covered' | 'excluded' | 'own_ordinance' | null) =>
    evaluateFee(deposit, { location: 'cook', monthlyRent: 1000, localCoverage }, rs);
  it('an excluded residence skips the caps but is told which duties remain', () => {
    expect(at(null).status).toBe('conditional');
    const r = at('excluded');
    expect(r.status).not.toBe('conditional');
    expect(r.notes.join(' ')).toContain('§ 42-102(b)');
    expect(r.notes.join(' ')).toContain('§ 42-113');
  });
  it('a town with its own ordinance is said to be unchecked, not covered', () => {
    const r = at('own_ordinance');
    expect(r.status).not.toBe('conditional');
    expect(r.notes.join(' ')).toContain('has not checked that municipality');
    expect(r.notes.join(' ')).not.toContain('§ 42-113');
  });
});

describe('exemption note for the landlord', () => {
  it('says an LLC member living there is not by itself owner occupancy, and in Cook County names the exclusion notice', () => {
    const intake: Intake = { location: 'cook', ownerOccupied: true, sixOrFewerUnits: true, leaseTiming: 'after', monthlyRent: null };
    const a = assessApplicability(intake, rs);
    expect(a.outcome).toBe('exempt');
    expect(a.notes.join(' ')).toContain('805 ILCS 180/5-1(c)');
    expect(a.notes.join(' ')).toContain('§ 42-102(b)');
    expect(assessApplicability({ ...intake, location: 'other_il' }, rs).notes.join(' ')).not.toContain('§ 42-102(b)');
  });
});
