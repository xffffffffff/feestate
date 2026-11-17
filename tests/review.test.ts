import { describe, expect, it } from 'vitest';
import { REVIEW_STEPS, reviewScope, type ReviewStep } from '@/content/il/changelog';

describe('review byline', () => {
  it('never says "reviewed" until an attorney review is marked done', () => {
    const attorneyDone = REVIEW_STEPS.some((s) => s.by === 'attorney' && s.state === 'done');
    if (!attorneyDone) expect(reviewScope()).not.toMatch(/^Reviewed/);
  });

  it('follows the review steps as they are completed', () => {
    const ai: ReviewStep = { step: 'a', state: 'done', by: 'ai', note: '' };
    const person: ReviewStep = { step: 'p', state: 'pending', by: 'person', note: '' };
    const attorney: ReviewStep = { step: 'l', state: 'pending', by: 'attorney', note: '' };
    expect(reviewScope([ai, person, attorney])).toContain('AI assistance');
    expect(reviewScope([ai, { ...person, state: 'done' }, attorney])).toContain('by a person');
    expect(reviewScope([ai, { ...person, state: 'done' }, { ...attorney, state: 'done' }])).toBe('Reviewed by an Illinois attorney');
  });
});
