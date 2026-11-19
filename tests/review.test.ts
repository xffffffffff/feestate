import { describe, expect, it } from 'vitest';
import { IL_ITEMS } from '@/content/il/items-data';
import { pageReviewScope, type ReviewStep } from '@/content/il/changelog';

describe('page review byline', () => {
  const ai: ReviewStep = { step: 'a', state: 'done', by: 'ai', note: '' };
  const attorney: ReviewStep = { step: 'l', state: 'done', by: 'attorney', note: '' };

  it('does not claim attorney review on the prohibited-fee pages', () => {
    for (const item of IL_ITEMS) {
      expect(pageReviewScope(item.slug), item.slug).toContain('has not been reviewed by an attorney');
    }
    expect(pageReviewScope('faq')).toContain('has not been reviewed by an attorney');
  });

  it('names what the review covered, and what changed after it', () => {
    expect(pageReviewScope('first-page-disclosure')).toContain('covered the first-page placement');
    expect(pageReviewScope('chicago-rlto')).toContain('updated after that review');
    expect(pageReviewScope('cook-county-rtlo')).toContain('updated after that review');
  });

  it('claims no attorney review until one is marked done', () => {
    expect(pageReviewScope('chicago-rlto', [ai])).toContain('has not been reviewed by an attorney');
    expect(pageReviewScope('chicago-rlto', [ai, attorney])).toContain('not licensed in Illinois');
  });

  it('never claims an Illinois attorney', () => {
    const illinois: ReviewStep = { step: 'i', state: 'done', by: 'attorney_il', note: '' };
    expect(pageReviewScope('chicago-rlto', [ai, attorney, illinois])).not.toMatch(/by an Illinois attorney/);
  });
});
