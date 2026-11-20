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

  it('names the Illinois-licensed attorney only where that review covered content, and says what it covered', () => {
    const illinois: ReviewStep = { step: 'i', state: 'done', date: '2026-11-19', by: 'attorney_il', note: '' };
    expect(pageReviewScope('chicago-rlto', [ai, attorney])).not.toContain('Illinois-licensed');
    expect(pageReviewScope('chicago-rlto', [ai, attorney, illinois])).toContain('an Illinois-licensed attorney reviewed adding late charges');
    expect(pageReviewScope('application-fee', [ai, attorney, illinois])).toContain('the rest of this page has not been reviewed by an attorney');
    for (const item of IL_ITEMS) expect(pageReviewScope(item.slug, [ai, attorney, illinois]), item.slug).not.toContain('Illinois-licensed');
    expect(pageReviewScope('faq', [ai, attorney, illinois])).not.toContain('Illinois-licensed');
  });
});
