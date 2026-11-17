import { describe, expect, it } from 'vitest';
import { IL_ITEMS } from '@/content/il/items-data';
import { IL_ITEM_DETAIL } from '@/content/il/items-detail';

describe('item page content', () => {
  it('every prohibited-fee page has its own content', () => {
    for (const item of IL_ITEMS) {
      const d = IL_ITEM_DETAIL[item.ruleId];
      expect(d, item.ruleId).toBeTruthy();
      expect(d!.covered.length, item.ruleId).toBeGreaterThan(0);
      expect(d!.notCovered.length, item.ruleId).toBeGreaterThan(0);
      expect(d!.faq.length, item.ruleId).toBeGreaterThan(0);
    }
    expect(Object.keys(IL_ITEM_DETAIL).sort()).toEqual(IL_ITEMS.map((i) => i.ruleId).sort());
  });

  it('follows the legal-content rules', () => {
    const text = JSON.stringify(IL_ITEM_DETAIL);
    // no compliance claims, no draft provisions written as law, the statute's own date wording
    expect(text).not.toMatch(/\b(compliant|compliance|guarantee[sd]?|certified)\b/i);
    expect(text).not.toMatch(/late fee cap|grace period|\$20 /i);
    expect(text).not.toMatch(/on or after/i);
  });
});
