import { describe, expect, it } from 'vitest';
import { localLimitsAt } from '@/content/il/facts';
import { IL_FAQS } from '@/content/il/pages-ref';
import { sampleResult } from '@/content/il/pages-sample';

describe('home page content', () => {
  it('shows the sample renewal fee as the engine classifies it', () => {
    const s = sampleResult('illinois', 'renewal');
    expect(s.result.status).toBe('prohibited');
    expect(s.result.citations).toContain('765 ILCS 705/35(c)(3)');
    expect(s.purposeLabel).toBeTruthy();
  });

  it('computes the local examples from the published formulas', () => {
    const l = localLimitsAt(1500);
    expect(l.chicagoLateFee).toBe(60); // $10 + 5% of $1,000
    expect(l.cookLateFee).toBe(35); // $10 + 5% of $500
    expect(l.cookDepositCap).toBe(2250); // 1.5 months
  });

  it('only quotes FAQ answers that exist and stand on their own', () => {
    for (const id of ['late-fee-cap', 'move-in-fee', 'renewal-fee', 'exempt', 'reusable-screening-report']) {
      const f = IL_FAQS.find((x) => x.id === id);
      expect(f, id).toBeTruthy();
      expect(f!.short.split(' ').length, id).toBeGreaterThan(3);
    }
  });
});
