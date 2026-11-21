import { describe, expect, it } from 'vitest';
import { getPage, pageBylineText } from '@/content';
import { IL_ITEMS } from '@/content/il/items-data';
import { attorneyReviewRows, pageIllinoisReviewDate, type ReviewStep } from '@/content/il/changelog';

describe('line at the top of a page, and the review table', () => {
  const ai: ReviewStep = { step: 'a', state: 'done', by: 'ai', note: '' };
  const attorney: ReviewStep = { step: 'l', state: 'done', date: '2026-11-17', by: 'attorney', note: '' };
  const illinois: ReviewStep = { step: 'i', state: 'done', date: '2026-11-19', by: 'attorney_il', note: '' };
  const REVIEWED = ['application-fee', 'chicago-rlto', 'cook-county-rtlo', 'first-page-disclosure', 'landlord-pack'];

  it('gives the Illinois review date only on the pages it covered in part', () => {
    for (const slug of REVIEWED) expect(pageIllinoisReviewDate(slug, [ai, attorney, illinois]), slug).toBe('2026-11-19');
    for (const item of IL_ITEMS) expect(pageIllinoisReviewDate(item.slug, [ai, attorney, illinois]), item.slug).toBeNull();
    expect(pageIllinoisReviewDate('faq', [ai, attorney, illinois])).toBeNull();
    // Neither an AI check nor the other attorney's review alone puts a date at the top of a page.
    expect(pageIllinoisReviewDate('chicago-rlto', [ai, attorney])).toBeNull();
  });

  it('says "in part" wherever it names the review, and nothing about review elsewhere', () => {
    expect(pageBylineText('il', getPage('il', 'chicago-rlto')!)).toBe(
      'Published November 17, 2026 · Reviewed in part by an Illinois-licensed attorney on November 19, 2026',
    );
    expect(pageBylineText('il', getPage('il', 'faq')!)).toBe('Published November 17, 2026');
  });

  it('lists what each review covered, and what changed after it, page by page', () => {
    const rows = attorneyReviewRows([ai, attorney, illinois]);
    expect(rows.map((r) => r.slug).sort()).toEqual(REVIEWED);
    const chicago = rows.find((r) => r.slug === 'chicago-rlto')!;
    expect(chicago.illinois).toContain('reviewed adding late charges');
    expect(chicago.attorney).toContain('not licensed in Illinois, November 17, 2026');
    expect(chicago.attorney).toContain('updated after that review');
    expect(rows.find((r) => r.slug === 'first-page-disclosure')!.attorney).toContain('covered the first-page placement');
    expect(rows.find((r) => r.slug === 'application-fee')!.attorney).toBeNull();
    expect(attorneyReviewRows([ai])).toEqual([]);
    expect(attorneyReviewRows([ai, attorney]).every((r) => r.illinois === null)).toBe(true);
  });
});
