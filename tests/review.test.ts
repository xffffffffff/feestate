import { describe, expect, it } from 'vitest';
import { getPage, getPages, pageBylineText, pageLastModified } from '@/content';
import { longDate } from '@/engine/format';
import { IL_ITEMS } from '@/content/il/items-data';
import {
  attorneyReviewRows,
  CHANGELOG,
  illinoisReviewDates,
  laterPageReviews,
  pageIllinoisReview,
  pageIllinoisReviewDate,
  PUBLISHED_AFTER_REVIEW,
  REVIEW_STEPS,
  siteIllinoisReview,
  type ReviewStep,
} from '@/content/il/changelog';

describe('line at the top of a page, and the review table', () => {
  const ai: ReviewStep = { step: 'a', state: 'done', by: 'ai', note: '' };
  const attorney: ReviewStep = { step: 'l', state: 'done', date: '2026-11-17', by: 'attorney', note: '' };
  const illinois: ReviewStep = { step: 'i', state: 'done', date: '2026-11-19', by: 'attorney_il', note: '' };
  const illinois2: ReviewStep = { step: 'i2', state: 'done', date: '2026-11-21', by: 'attorney_il', note: '' };
  const site: ReviewStep = { step: 's', state: 'done', date: '2026-11-26', by: 'attorney_il', wholeSite: true, note: '' };
  const REVIEWED = ['application-fee', 'chicago-rlto', 'cook-county-rtlo', 'first-page-disclosure', 'landlord-pack'];

  it('before the whole-site review: the written answers name only the pages they covered in part', () => {
    for (const slug of REVIEWED) expect(pageIllinoisReviewDate(slug, [ai, attorney, illinois]), slug).toBe('2026-11-19');
    for (const item of IL_ITEMS) expect(pageIllinoisReviewDate(item.slug, [ai, attorney, illinois]), item.slug).toBeNull();
    expect(pageIllinoisReviewDate('faq', [ai, attorney, illinois])).toBeNull();
    // Neither an AI check nor the other attorney's review alone puts a date at the top of a page.
    expect(pageIllinoisReviewDate('chicago-rlto', [ai, attorney])).toBeNull();
    expect(pageIllinoisReview('chicago-rlto', '2026-11-17', '2026-11-23', [ai, attorney, illinois, illinois2])).toEqual({
      kind: 'part',
      date: '2026-11-21',
    });
    expect(pageIllinoisReview('banned-fees', '2026-11-17', '2026-11-21', [ai, attorney, illinois, illinois2])).toBeNull();
  });

  it('the whole-site review names every page published by then, and only those', () => {
    const steps = [ai, attorney, illinois, illinois2, site];
    expect(pageIllinoisReview('banned-fees', '2026-11-17', '2026-11-21', steps)).toEqual({
      kind: 'whole',
      date: '2026-11-26',
      updatedAfter: null,
    });
    expect(pageIllinoisReview('chicago-rlto', '2026-11-17', '2026-11-23', steps)).toMatchObject({ kind: 'whole' });
    expect(pageIllinoisReview('anything', '2026-11-26', '2026-11-26', steps)).toMatchObject({ kind: 'whole', updatedAfter: null });
    // A page published after the review does not inherit it.
    expect(pageIllinoisReview('new-page', '2026-11-27', '2026-11-27', steps)).toBeNull();
    // A page changed after the review says so.
    expect(pageIllinoisReview('faq', '2026-11-17', '2026-12-02', steps)).toEqual({
      kind: 'whole',
      date: '2026-11-26',
      updatedAfter: '2026-12-02',
    });
  });

  it('pages published on the review day but after it do not name the review', () => {
    const later = PUBLISHED_AFTER_REVIEW['2026-11-26']!;
    expect(later).toEqual(['move-in-fee', 'utility-fee', 'pet-fee']);
    const upToSite = REVIEW_STEPS.filter((s) => s.date! <= '2026-11-26');
    for (const slug of later) {
      const page = getPage('il', slug)!;
      expect(page.published, slug).toBe('2026-11-26');
      expect(pageIllinoisReview(slug, page.published!, page.updated, upToSite), slug).toBeNull();
    }
    // Any other page published that day is covered.
    expect(pageIllinoisReview('anything', '2026-11-26', '2026-11-26')).toMatchObject({ kind: 'whole' });
  });

  it('a review of named pages covers those pages in full, and no others', () => {
    const pages: ReviewStep = { step: 'p', state: 'done', date: '2026-12-03', by: 'attorney_il', pages: ['new-guide'], note: '' };
    const steps = [ai, attorney, illinois, illinois2, site, pages];
    expect(pageIllinoisReview('new-guide', '2026-11-28', '2026-11-28', steps)).toEqual({
      kind: 'whole',
      date: '2026-12-03',
      updatedAfter: null,
    });
    expect(pageIllinoisReview('new-guide', '2026-11-28', '2026-12-05', steps)).toMatchObject({ updatedAfter: '2026-12-05' });
    // Another page published after the whole-site review stays without a review line.
    expect(pageIllinoisReview('other-guide', '2026-11-28', '2026-11-28', steps)).toBeNull();
    // A page published before the whole-site review keeps that date.
    expect(pageIllinoisReview('faq', '2026-11-17', '2026-11-26', steps)).toMatchObject({ date: '2026-11-26' });
    // It is not a whole-site review.
    expect(siteIllinoisReview(steps)!.date).toBe('2026-11-26');
    expect(laterPageReviews(steps)).toEqual([pages]);
    expect(laterPageReviews([ai, illinois, pages, site])).toEqual([pages]);
    expect(laterPageReviews([ai, illinois, site])).toEqual([]);
  });

  it('the four guides published after the whole-site review give the December 3, 2026 review', () => {
    const later = laterPageReviews();
    expect(later.map((r) => r.date)).toEqual(['2026-12-03', '2026-12-06']);
    expect(later[0]!.pages).toEqual(['move-in-fee', 'utility-fee', 'pet-fee', 'renters-insurance']);
    expect(later[0]!.rulesVersion).toBe('2026-11-23.1');
    for (const [slug, published] of [
      ['move-in-fee', 'November 26, 2026'],
      ['utility-fee', 'November 26, 2026'],
      ['pet-fee', 'November 26, 2026'],
      ['renters-insurance', 'November 28, 2026'],
    ] as const) {
      const page = getPage('il', slug)!;
      expect(pageBylineText('il', page), slug).toBe(`Published ${published} · Reviewed by an Illinois-licensed attorney on December 3, 2026`);
      expect(pageLastModified('il', page), slug).toBe('2026-12-03');
    }
    // Every page published after the whole-site review is named by a later review, or has no review line.
    const namedOn = new Map(later.flatMap((r) => r.pages!.map((slug) => [slug, r.date!] as const)));
    for (const page of getPages('il').filter((p) => (p.published ?? '') > '2026-11-26' || PUBLISHED_AFTER_REVIEW['2026-11-26']!.includes(p.slug))) {
      const line = pageBylineText('il', page);
      const date = namedOn.get(page.slug);
      if (date) expect(line, page.slug).toContain(`Reviewed by an Illinois-licensed attorney on ${longDate(date)}`);
      else expect(line, page.slug).not.toContain('Reviewed');
    }
  });

  it('the pages published or changed after the December 3 review give the December 6, 2026 review', () => {
    const review = laterPageReviews().find((r) => r.date === '2026-12-06')!;
    expect(review.pages).toEqual(['hb-3564', 'late-fee-calculator', 'cook-county-security-deposit', 'rental-fee-glossary']);
    expect(review.rulesVersion).toBe('2026-11-23.1');
    for (const [slug, published] of [
      ['late-fee-calculator', 'December 4, 2026'],
      ['cook-county-security-deposit', 'December 4, 2026'],
      ['rental-fee-glossary', 'December 4, 2026'],
    ] as const) {
      const page = getPage('il', slug)!;
      expect(pageBylineText('il', page), slug).toBe(`Published ${published} · Reviewed by an Illinois-licensed attorney on December 6, 2026`);
      expect(pageLastModified('il', page), slug).toBe('2026-12-06');
    }
    // A page changed after the whole-site review, whose changes this review covered: no "after that review".
    const law = getPage('il', 'hb-3564')!;
    expect(law.updated).toBe('2026-12-05');
    expect(pageBylineText('il', law)).toBe('Published November 17, 2026 · Reviewed by an Illinois-licensed attorney on December 6, 2026');
    expect(pageLastModified('il', law)).toBe('2026-12-06');
  });

  it('every page published before the review says it was reviewed by an Illinois-licensed attorney, and none says "in part"', () => {
    const later = new Set(PUBLISHED_AFTER_REVIEW['2026-11-26']);
    // Pages a later review named give that review's date (tested above).
    const named = new Set(laterPageReviews().flatMap((r) => r.pages!));
    const pages = getPages('il').filter((p) => !later.has(p.slug) && !named.has(p.slug) && (p.published ?? '') <= '2026-11-26');
    expect(pages.length).toBeGreaterThan(20);
    // A page published on a later day does not name the whole-site review (CLAUDE.md, rule 1).
    expect(pageBylineText('il', getPage('il', 'renters-insurance')!)).not.toContain('November 26, 2026');
    for (const page of pages) {
      const line = pageBylineText('il', page);
      expect(line, page.slug).toContain(' · Reviewed by an Illinois-licensed attorney on November 26, 2026');
      expect(line, page.slug).not.toContain('in part');
      // A page whose text changed after the review says so, with the date (CLAUDE.md, rule 2).
      if (page.updated > '2026-11-26') expect(line, page.slug).toContain(` · Updated ${longDate(page.updated)}, after that review`);
      else expect(line, page.slug).not.toContain('after that review');
      expect(pageLastModified('il', page) >= '2026-11-26', page.slug).toBe(true);
    }
    expect(pageBylineText('il', getPage('il', 'chicago-rlto')!)).toBe(
      'Published November 17, 2026 · Reviewed by an Illinois-licensed attorney on November 26, 2026',
    );
    expect(pageBylineText('il', getPage('il', 'late-fee')!)).toBe(
      'Published November 23, 2026 · Reviewed by an Illinois-licensed attorney on November 26, 2026',
    );
  });

  it('nothing up to the latest review is still described as unreviewed', () => {
    const s = siteIllinoisReview()!;
    expect(s.date).toBe('2026-11-26');
    expect(illinoisReviewDates()).toEqual(['2026-11-19', '2026-11-21', '2026-11-26', '2026-12-03', '2026-12-06']);
    // Later entries must say truthfully that a change has not been reviewed; only these are checked.
    const last = illinoisReviewDates().at(-1)!;
    const upTo = (d?: string) => !d || d <= last;
    const text = [
      ...REVIEW_STEPS.filter((r) => upTo(r.date)).map((r) => r.note),
      ...CHANGELOG.filter((e) => upTo(e.date)).flatMap((e) => e.changes),
    ].join('\n');
    expect(text).not.toMatch(/not (been )?reviewed|reviewed in part/i);
  });

  it('the second set of answers (2026-11-21) covers its own pages, and says what changed after it', () => {
    const steps = [ai, attorney, illinois, illinois2];
    expect(illinoisReviewDates(steps)).toEqual(['2026-11-19', '2026-11-21']);
    expect(pageIllinoisReviewDate('first-page-disclosure', steps)).toBe('2026-11-21');
    expect(pageIllinoisReviewDate('pest-control-fee', steps)).toBe('2026-11-21');
    expect(pageIllinoisReviewDate('pest-control-fee', [ai, attorney, illinois])).toBeNull();
    expect(pageIllinoisReviewDate('lease-renewal-fee', steps)).toBeNull();
    const rows = attorneyReviewRows(steps);
    const first = rows.find((r) => r.slug === 'first-page-disclosure')!;
    expect(first.illinois).toContain('Illinois-licensed attorney, November 19, 2026: reviewed the page title');
    expect(first.illinois).toContain('Illinois-licensed attorney, November 21, 2026: reviewed the page order');
    expect(first.illinois).toContain('the changes have not been reviewed since');
    expect(first.illinois).toContain('on November 23, 2026 the line on a non-refundable payment was narrowed to a charge called a deposit, not reviewed since');
    expect(first.site).toBeNull();
    // Not changed on the answers: no "changed" clause.
    expect(rows.find((r) => r.slug === 'chicago-rlto')!.illinois).not.toContain('changed the same day');
    expect(rows.find((r) => r.slug === 'application-add-on-fee')!.illinois).not.toContain('changed the same day');
    expect(rows.find((r) => r.slug === 'faq')!.attorney).toBeNull();
  });

  it('after the whole-site review, the table says the changes were reviewed with the rest of the site', () => {
    const rows = attorneyReviewRows([ai, attorney, illinois, illinois2, site]);
    const first = rows.find((r) => r.slug === 'first-page-disclosure')!;
    expect(first.illinois).toContain('the page was changed the same day on that advice;');
    expect(first.illinois).toContain('on November 23, 2026 the line on a non-refundable payment was narrowed to a charge called a deposit.');
    expect(first.site).toBe(
      'Illinois-licensed attorney, November 26, 2026: reviewed the whole page with the rest of the site, including the changes above.',
    );
    expect(rows.find((r) => r.slug === 'application-add-on-fee')!.site).toBe(
      'Illinois-licensed attorney, November 26, 2026: reviewed the whole page with the rest of the site.',
    );
    for (const r of rows) expect([r.illinois, r.attorney, r.site].join(' '), r.slug).not.toMatch(/not (been )?reviewed/);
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
