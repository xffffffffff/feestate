import { describe, expect, it } from 'vitest';
import { getPage } from '@/content';
import type { CompetitorSource, LandingPageRow, Search } from '@/lib/adminApi';
import { buildIdeas, hash8, ideasMarkdown, landingSummary, pathOf, type Idea } from '@/lib/seo/ideas';
import { DEDICATED, buildInventory } from '@/lib/seo/inventory';
import { FEE_TERMS, classify, keywordSeeds, similarity } from '@/lib/seo/terms';
import { IL_ITEMS } from '@/content/il/items-data';

const inventory = buildInventory();

describe('site inventory', () => {
  it('names only pages that exist as dedicated pages', () => {
    for (const slug of Object.keys(DEDICATED)) expect(getPage('il', slug), slug).toBeDefined();
  });

  it('uses the item slugs as fee term ids, so each item page owns its fee', () => {
    const ids = new Set(FEE_TERMS.map((t) => t.id));
    for (const item of IL_ITEMS) {
      expect(ids.has(item.slug), item.slug).toBe(true);
      const page = inventory.pages.find((p) => p.path === `/il/${item.slug}/`);
      expect(page?.dedicated.fees).toContain(item.slug);
    }
  });

  it('carries the FAQ questions', () => {
    const faq = inventory.pages.find((p) => p.path === '/il/faq/');
    expect(faq?.questions.length).toBeGreaterThan(5);
  });
});

describe('query terms', () => {
  it('sorts queries by fee, place, other state and brand', () => {
    const pet = classify('Can Illinois landlords charge pet fees?');
    expect(pet.fee?.id).toBe('pet-fee');
    expect(pet.question).toBe(true);
    expect(pet.relevant).toBe(true);
    expect(classify('california junk fee law').other?.id).toBe('california');
    expect(classify('west virginia landlord fees').other?.id).toBe('west-virginia');
    expect(classify('evanston landlord fees').place?.id).toBe('evanston');
    expect(classify('normal wear and tear rental').place).toBeUndefined();
    expect(classify('feestate').brand).toBe(true);
    expect(classify('weather chicago').relevant).toBe(false);
  });

  it('compares questions by their content words', () => {
    expect(similarity('Does the 2027 law cap late fees in Illinois?', 'does illinois cap late fees')).toBeGreaterThanOrEqual(0.5);
    expect(similarity('Are move-in fees banned?', 'who enforces the law')).toBe(0);
  });

  it('keeps keyword seeds within the contract', () => {
    const seeds = keywordSeeds();
    expect(seeds.length).toBeLessThanOrEqual(50);
    for (const s of seeds) expect(s).toMatch(/^[a-z0-9][a-z0-9 .'/§-]{1,79}$/);
  });
});

const search: Search = {
  range: '28d',
  fetchedAt: '2026-11-20T00:00:00Z',
  google: {
    configured: true,
    dataThrough: '2026-11-17',
    rows: [
      { query: 'can illinois landlords charge pet fees', page: 'https://feestate.com/il/banned-fees/', clicks: 2, impressions: 120, ctr: 0.017, position: 9 },
      { query: 'illinois application fee cap', page: '/il/application-fee/', clicks: 1, impressions: 300, ctr: 0.003, position: 8 },
      { query: 'how long does a landlord have to give an application fee receipt', page: '/il/application-fee/', clicks: 0, impressions: 15, ctr: 0, position: 12 },
      { query: 'does illinois cap late fees', page: '/il/faq/', clicks: 0, impressions: 40, ctr: 0, position: 14 },
      { query: 'feestate', page: '/', clicks: 5, impressions: 6, ctr: 0.8, position: 1 },
      { query: 'weather chicago', page: '/il/chicago-rlto/', clicks: 0, impressions: 3, ctr: 0, position: 60 },
    ],
    previous: [],
  },
  bing: {
    configured: true,
    dataThrough: '2026-11-16',
    rows: [
      { query: 'evanston landlord fees', clicks: 0, impressions: 20, position: 30 },
      { query: 'california junk fee law', clicks: 0, impressions: 50, position: null },
      { query: 'illinois pet fee', clicks: 0, impressions: 2, position: 40 },
    ],
  },
};

const competitors: CompetitorSource[] = [
  {
    id: 'x',
    label: 'Example Law Blog',
    url: 'https://example.com/a',
    fetchedAt: '2026-11-19T00:00:00Z',
    error: null,
    title: 'Illinois fee law',
    headings: [
      { level: 1, text: 'Illinois fee law' },
      { level: 2, text: 'Key takeaways' },
      { level: 2, text: 'Are pet fees allowed?' },
    ],
    questions: ['Who enforces the law?'],
  },
];

const landingPages: LandingPageRow[] = [
  { path: '/il/banned-fees/', source: 'google', medium: 'organic', sessions: 30, checks: 0, checkouts: 0, purchases: 0 },
  { path: '/il/banned-fees/', source: 'chatgpt.com', medium: 'referral', sessions: 10, checks: 0, checkouts: 0, purchases: 0 },
  { path: '/il/', source: 'google', medium: 'organic', sessions: 50, checks: 20, checkouts: 3, purchases: 1 },
];

const result = buildIdeas({
  inventory,
  search,
  keywords: [{ keyword: 'illinois pet fee', impressions: 400, weeks: 12, related: [{ keyword: 'pet rent illinois', impressions: 90 }], fetchedAt: null, pending: false, error: null }],
  competitors,
  landingPages,
  decisions: [{ key: 'local:evanston', status: 'later', note: 'after Jan 1', updatedAt: '2026-11-20T00:00:00Z' }],
});
const byKey = (key: string) => result.ideas.find((i) => i.key === key) as Idea;

describe('page ideas', () => {
  it('suggests a fee page from Google, Bing, keyword research and competitors, with the name-only warning', () => {
    const pet = byKey('fee:pet-fee');
    expect(pet.kind).toBe('new-page');
    expect(pet.flags).toContain('name-only');
    expect(pet.page).toBe('/il/banned-fees/');
    expect(pet.totals.google).toBe(120);
    expect(pet.totals.bing).toBe(2);
    expect(pet.totals.keyword).toBe(490);
    expect(pet.totals.competitors).toBe(1);
    expect(new Set(pet.evidence.map((e) => e.source))).toEqual(new Set(['google', 'bing', 'bing-keyword', 'competitor']));
    expect(pet.title).not.toMatch(/\b(legal|illegal|banned|allowed)\b/i);
    expect(pet.watch).toBe(false);
  });

  it('marks a subject the FAQ already touches as partly covered', () => {
    const late = byKey('fee:late-fee');
    expect(late.flags).toContain('partly-covered');
    expect(late.coveredBy).toContain('/il/faq/');
    expect(late.parts.opportunity).toBe(0.7);
  });

  it('sends local searches without a page to research first, and keeps the decision', () => {
    const ev = byKey('local:evanston');
    expect(ev.kind).toBe('new-local');
    expect(ev.flags).toContain('legal-research');
    expect(ev.page).toBe('/il/cook-county-rtlo/');
    expect(ev.decision?.status).toBe('later');
  });

  it('adds an unanswered question to the page that owns its subject', () => {
    const faq = result.ideas.find((i) => i.kind === 'faq' && i.page === '/il/application-fee/');
    expect(faq?.title).toMatch(/receipt\?$/);
    expect(faq?.key).toMatch(/^faq:\/il\/application-fee\/:[0-9a-f]{8}$/);
  });

  it('keeps competitor-only questions apart and low', () => {
    const c = result.ideas.find((i) => i.kind === 'competitor');
    expect(c?.flags).toContain('competitor-only');
    expect(c?.parts.opportunity).toBe(0.5);
  });

  it('flags low click rates, pages without impressions, and landing pages without checks', () => {
    expect(byKey('improve:/il/application-fee/:ctr').note).toMatch(/315 impressions at average position 8.2/);
    expect(byKey('improve:/il/pest-control-fee/:no-impressions')).toBeDefined();
    expect(byKey('improve:/il/banned-fees/:no-checks').note).toMatch(/40 landing sessions/);
  });

  it('routes other states aside and drops the brand and unrelated queries', () => {
    expect(byKey('state:california').flags).toContain('out-of-scope');
    expect(result.stats.brand).toBe(1);
    expect(result.stats.unrelated).toBeGreaterThanOrEqual(1);
    expect(result.ideas.some((i) => i.evidence.some((e) => e.text === 'weather chicago'))).toBe(false);
  });

  it('puts ideas with too little data last', () => {
    const firstWatch = result.ideas.findIndex((i) => i.watch);
    if (firstWatch >= 0) expect(result.ideas.slice(firstWatch).every((i) => i.watch)).toBe(true);
  });

  it('writes a Markdown report with the evidence, flags and decisions', () => {
    const md = ideasMarkdown(result.ideas, { date: '2026-11-20', range: '28 days', sources: [{ label: 'Google', state: 'connected' }] });
    expect(md).toContain('## New page');
    expect(md).toContain('`fee:pet-fee`');
    expect(md).toContain('A fee’s name does not decide the result');
    expect(md).toContain('**later**: after Jan 1');
    expect(md).toContain('“can illinois landlords charge pet fees” — Google, 120 impressions, 2 clicks, position 9, on /il/banned-fees/');
  });
});

describe('helpers', () => {
  it('sums landing pages and counts AI referrals', () => {
    const s = landingSummary(landingPages);
    expect(s[0]).toEqual({ path: '/il/', sessions: 50, aiSessions: 0, checks: 20, checkouts: 3, purchases: 1 });
    expect(s.find((r) => r.path === '/il/banned-fees/')?.aiSessions).toBe(10);
  });

  it('normalises page paths and hashes stably', () => {
    expect(pathOf('https://feestate.com/il/faq?x=1')).toBe('/il/faq/');
    expect(pathOf('/robots.txt')).toBe('/robots.txt');
    expect(hash8('abc')).toBe(hash8('abc'));
    expect(hash8('abc')).toMatch(/^[0-9a-f]{8}$/);
  });
});
