import { describe, expect, it } from 'vitest';
import { getPages } from '@/content';
import { IL_ITEMS } from '@/content/il/items-data';
import { emptyFee, evaluateFees } from '@/engine';
import { CHECKER_PREFILL, COMMON_FEES, checkerHref, prefillFromSearch, prefillPlan } from '@/lib/checkerPrefill';
import { ilRuleset as rs } from '@/rules/il';

const IL = CHECKER_PREFILL.il!;

describe('checker prefill from fee pages', () => {
  it('has an entry for every single-fee page, fee guide and the application fee page', () => {
    const pages = getPages('il').filter((p) => p.group === 'item' || (p.published ?? '') >= '2026-11-23' || p.slug === 'application-fee');
    for (const p of pages) expect(IL[p.slug], p.slug).toBeDefined();
  });

  it('pre-selects only purposes and options the rules have', () => {
    for (const [slug, { patch }] of Object.entries(IL)) {
      expect(patch.name, slug).toBeTruthy();
      if (!patch.purpose) continue;
      const purpose = rs.purposes.find((p) => p.id === patch.purpose);
      expect(purpose, slug).toBeDefined();
      if (patch.subPurpose) expect(purpose!.options.some((o) => o.id === patch.subPurpose), slug).toBe(true);
    }
  });

  it('never answers the question that decides a prohibited-fee page', () => {
    for (const item of IL_ITEMS) expect(IL[item.slug]!.patch.subPurpose, item.slug).toBeUndefined();
    // So a prefilled prohibited-fee row is not a verdict until the landlord says what it pays for.
    const fees = IL_ITEMS.map((item, i) => ({ ...emptyFee(`f${i}`), ...IL[item.slug]!.patch, amount: 25, frequency: 'one_time' as const }));
    for (const r of evaluateFees(fees, { location: 'other_il' }, rs)) expect(r.status, r.feeId).toBe('unknown');
    // An administrative fee gets no purpose at all, like the checker's preset.
    expect(IL['admin-fee']!.patch.purpose).toBeUndefined();
  });

  it('builds and reads the link', () => {
    expect(checkerHref('il', 'pest-control-fee')).toBe('/il/?fee=pest-control-fee#checker');
    expect(checkerHref('il', 'faq')).toBe('/il/#checker');
    expect(checkerHref('il')).toBe('/il/#checker');
    expect(prefillFromSearch('il', '?fee=pest-control-fee')?.prefill.label).toBe('Pest control fee');
    expect(prefillFromSearch('il', '?fee=nope')).toBeNull();
    expect(prefillFromSearch('il', '')).toBeNull();
  });

  it('adds the common fees only to an empty list, without duplicates', () => {
    expect(COMMON_FEES.il).toEqual(['application-fee', 'security-deposit', 'late-fee']);
    const fresh = prefillPlan('il', 'pest-control-fee', [])!;
    expect(fresh.add.map((p) => p.label)).toEqual(['Pest control fee', 'Application fee', 'Security deposit', 'Late fee']);
    // The page's own fee is one of the common ones: listed once.
    expect(prefillPlan('il', 'late-fee', [])!.add.map((p) => p.label)).toEqual(['Late fee', 'Application fee', 'Security deposit']);
    // A list in progress gets only the page's fee.
    const some = [{ id: 'a', name: 'Pet fee', amount: 35 }];
    expect(prefillPlan('il', 'pest-control-fee', some)!.add.map((p) => p.label)).toEqual(['Pest control fee']);
    // An unfinished fee of the same name is reused, not added again.
    const again = prefillPlan('il', 'pest-control-fee', [{ id: 'p', name: 'Pest control fee', amount: null }])!;
    expect(again.reuse).toBe('p');
    expect(again.add).toEqual([]);
    expect(prefillPlan('il', 'faq', [])).toBeNull();
  });
});
