// FeeState's word lists (lib/admin/vocabulary.ts) and page list (lib/admin/inventory.ts) run through
// the site-kit page-ideas engine. The engine's own rules (verdicts, hashing, landing sums, sites
// without a region) are tested in site-kit (packages/admin/tests/ideas.test.ts, against a frozen
// copy of this page list); here the expectations are the ones FeeState's own engine was tested
// with, on the pages the site builds today.

import { describe, expect, it } from 'vitest';
import {
  buildIdeas,
  createVocabulary,
  ideasMarkdown,
  vocabularyFromJson,
  vocabularyToJson,
  type CompetitorSource,
  type Idea,
  type LandingPageRow,
  type Search,
} from '@site-kit/admin/engine';
import { getPage } from '@/content';
import { IL_ITEMS } from '@/content/il/items-data';
import { CONSOLE } from '@/lib/admin/console';
import { DEDICATED, FAQ_PATH, siteInventory } from '@/lib/admin/inventory';
import { FEE_TERMS, definition, vocabulary as v } from '@/lib/admin/vocabulary';

const inventory = siteInventory();
const report = { siteName: 'FeeState', vocabulary: v };

describe('site inventory', () => {
  it('names only pages that exist as dedicated pages', () => {
    for (const slug of Object.keys(DEDICATED)) expect(getPage('il', slug), slug).toBeDefined();
  });

  it('uses the item slugs as fee term ids, so each item page owns its fee', () => {
    const ids = new Set(FEE_TERMS.map((t) => t.id));
    for (const item of IL_ITEMS) {
      expect(ids.has(item.slug), item.slug).toBe(true);
      const page = inventory.pages.find((p) => p.path === `/il/${item.slug}/`);
      expect(page?.dedicated.items).toContain(item.slug);
    }
  });

  it('carries the FAQ questions and names the FAQ page', () => {
    expect(inventory.faqPath).toBe(FAQ_PATH);
    const faq = inventory.pages.find((p) => p.path === FAQ_PATH);
    expect(faq?.questions.length).toBeGreaterThan(5);
  });

  it('lists the home page, the checker and every Illinois page once', () => {
    const paths = inventory.pages.map((p) => p.path);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toEqual(expect.arrayContaining(['/', '/il/', '/about/', '/il/hb-3564/', '/il/landlord-pack/']));
  });
});

describe('query terms', () => {
  it('sorts queries by fee, place, other state and brand', () => {
    const pet = v.classify('Can Illinois landlords charge pet fees?');
    expect(pet.item?.id).toBe('pet-fee');
    expect(pet.question).toBe(true);
    expect(pet.relevant).toBe(true);
    expect(v.classify('california junk fee law').other?.id).toBe('california');
    expect(v.classify('west virginia landlord fees').other?.id).toBe('west-virginia');
    expect(v.classify('illinois landlord fees').other).toBeUndefined();
    expect(v.classify('evanston landlord fees').place?.id).toBe('evanston');
    expect(v.classify('normal wear and tear rental').place).toBeUndefined();
    expect(v.classify('feestate').brand).toBe(true);
    expect(v.classify('weather chicago').relevant).toBe(false);
  });

  it('compares questions by their content words', () => {
    expect(v.similarity('Does the 2027 law cap late fees in Illinois?', 'does illinois cap late fees')).toBeGreaterThanOrEqual(0.5);
    expect(v.similarity('Are move-in fees banned?', 'who enforces the law')).toBe(0);
  });

  it('keeps keyword seeds within the contract', () => {
    const seeds = v.keywordSeeds();
    expect(seeds.length).toBeLessThanOrEqual(50);
    expect(seeds).toContain('illinois pet fee');
    expect(seeds).toContain('illinois lockout fee');
    for (const s of seeds) expect(s).toMatch(/^[a-z0-9][a-z0-9 .'/§-]{1,79}$/);
  });

  it('writes neutral working titles', () => {
    expect(v.titles.item('parking fee', 'parking fees')).toBe('Illinois parking fees: what the 2027 rental fee law says');
    expect(v.titles.topic('checklist')).toBe('Illinois rental fee law: checklist');
    expect(v.titles.audience('property managers')).toBe('The Illinois 2027 rental fee law for property managers');
    expect(v.titles.place('Evanston')).toBe('Evanston landlord rules alongside the Illinois rental fee law');
    for (const t of [v.titles.item('x', 'xs'), v.titles.topic('x'), v.titles.audience('x'), v.titles.place('x')])
      expect(t).not.toMatch(/\b(legal|illegal|banned|allowed|compliant)\b/i);
  });
});

const search: Search = {
  range: '28d',
  fetchedAt: '2026-11-20T00:00:00Z',
  google: {
    configured: true,
    dataThrough: '2026-11-17',
    rows: [
      { query: 'can illinois landlords charge parking fees', page: 'https://feestate.com/il/banned-fees/', clicks: 2, impressions: 120, ctr: 0.017, position: 9 },
      { query: 'illinois application fee cap', page: '/il/application-fee/', clicks: 1, impressions: 300, ctr: 0.003, position: 8 },
      { query: 'how long does a landlord have to give an application fee receipt', page: '/il/application-fee/', clicks: 0, impressions: 15, ctr: 0, position: 12 },
      { query: 'can a landlord charge for lost keys in illinois', page: '/il/faq/', clicks: 0, impressions: 40, ctr: 0, position: 14 },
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
      { query: 'illinois parking fee', clicks: 0, impressions: 2, position: 40 },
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
      { level: 2, text: 'Are parking fees allowed?' },
    ],
    questions: ['Who enforces the law?'],
  },
];

const landingPages: LandingPageRow[] = [
  { path: '/il/banned-fees/', source: 'google', medium: 'organic', sessions: 30, events: { check_started: 0, checkout_started: 0, purchase_completed: 0 } },
  { path: '/il/banned-fees/', source: 'chatgpt.com', medium: 'referral', sessions: 10, events: { check_started: 0, checkout_started: 0, purchase_completed: 0 } },
  { path: '/il/', source: 'google', medium: 'organic', sessions: 50, events: { check_started: 20, checkout_started: 3, purchase_completed: 1 } },
];

const input = {
  siteName: 'FeeState',
  primaryAction: CONSOLE.primaryAction,
  purchaseEvent: CONSOLE.purchaseEvent,
  inventory,
  search,
  keywords: [{ keyword: 'illinois parking fee', impressions: 400, weeks: 12, related: [{ keyword: 'parking fees illinois', impressions: 90 }], fetchedAt: null, pending: false, error: null }],
  competitors,
  landingPages,
  decisions: [{ key: 'local:evanston', status: 'later' as const, note: 'after Jan 1', updatedAt: '2026-11-20T00:00:00Z' }],
};
const result = buildIdeas({ ...input, vocabulary: v });
const byKey = (key: string) => result.ideas.find((i) => i.key === key) as Idea;

describe('page ideas', () => {
  it('suggests a fee page from Google, Bing, keyword research and competitors, with the name-only warning', () => {
    // Parking fees have no page of their own (pet fees got one on 2026-11-26).
    const parking = byKey('item:parking-fee');
    expect(parking.kind).toBe('new-page');
    expect(parking.flags).toContain('name-only');
    expect(parking.page).toBe('/il/banned-fees/');
    expect(parking.totals.google).toBe(120);
    expect(parking.totals.bing).toBe(2);
    expect(parking.totals.keyword).toBe(490);
    expect(parking.totals.competitors).toBe(1);
    expect(new Set(parking.evidence.map((e) => e.source))).toEqual(new Set(['google', 'bing', 'bing-keyword', 'competitor']));
    expect(parking.title).toBe('Illinois parking fees: what the 2027 rental fee law says');
    expect(parking.watch).toBe(false);
  });

  it('marks a subject another page already touches as partly covered', () => {
    // Key and lockout fees have no page of their own; the Landlord Pack page mentions them.
    const keys = byKey('item:key-fee');
    expect(keys.flags).toContain('partly-covered');
    expect(keys.coveredBy).toContain('/il/landlord-pack/');
    expect(keys.parts.opportunity).toBe(0.7);
  });

  it('sends local searches without a page to research first, under the Cook County page, and keeps the decision', () => {
    const ev = byKey('local:evanston');
    expect(ev.kind).toBe('new-local');
    expect(ev.flags).toContain('needs-research');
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
    const noCheck = byKey('improve:/il/banned-fees/:no-check_started');
    expect(noCheck.title).toBe('Visitors land on /il/banned-fees/ but none start a check');
    expect(noCheck.note).toMatch(/40 landing sessions/);
    // The checker page itself is skipped (primaryAction.skipPaths).
    expect(result.ideas.some((i) => i.key === 'improve:/il/:no-check_started')).toBe(false);
  });

  it('routes other states aside and drops the brand and unrelated queries', () => {
    const ca = byKey('other:california');
    expect(ca.kind).toBe('other-region');
    expect(ca.flags).toContain('out-of-scope');
    expect(result.stats.brand).toBe(1);
    expect(result.stats.unrelated).toBeGreaterThanOrEqual(1);
    expect(result.ideas.some((i) => i.evidence.some((e) => e.text === 'weather chicago'))).toBe(false);
  });

  it('puts ideas with too little data last', () => {
    const firstWatch = result.ideas.findIndex((i) => i.watch);
    if (firstWatch >= 0) expect(result.ideas.slice(firstWatch).every((i) => i.watch)).toBe(true);
  });

  it('writes a Markdown report with the evidence, flags and decisions', () => {
    const md = ideasMarkdown(result.ideas, { ...report, date: '2026-11-20', range: '28 days', sources: [{ label: 'Google', state: 'connected' }] });
    expect(md).toContain('# FeeState page ideas — 2026-11-20');
    expect(md).toContain('## New page');
    expect(md).toContain('## Outside Illinois');
    expect(md).toContain('`item:parking-fee`');
    expect(md).toContain('A fee’s name does not decide the result');
    expect(md).toContain('**later**: after Jan 1');
    expect(md).toContain('“can illinois landlords charge parking fees” — Google, 120 impressions, 2 clicks, position 9, on /il/banned-fees/');
  });
});

describe('rising searches and index status', () => {
  const base = search.google.configured && !search.google.error ? search.google : null;
  if (!base) throw new Error('fixture');
  const r = buildIdeas({
    vocabulary: v,
    inventory,
    search: {
      ...search,
      google: {
        ...base,
        previous: [
          { query: 'illinois application fee cap', clicks: 1, impressions: 100, position: 9 },
          { query: 'can illinois landlords charge parking fees', clicks: 0, impressions: 30, position: 15 },
        ],
      },
    },
    inspections: [
      { path: '/il/tenants/', verdict: 'NEUTRAL', coverageState: 'Discovered - currently not indexed', indexingState: null, robotsTxtState: 'ALLOWED', pageFetchState: null, lastCrawlTime: null, googleCanonical: null, userCanonical: null, inspectedAt: '2026-11-20T00:00:00Z', pending: false, error: null },
      { path: '/il/compliance-checklist/', verdict: 'PASS', coverageState: 'Duplicate, Google chose different canonical than user', indexingState: null, robotsTxtState: null, pageFetchState: null, lastCrawlTime: null, googleCanonical: 'https://feestate.com/il/banned-fees/', userCanonical: 'https://feestate.com/il/compliance-checklist/', inspectedAt: null, pending: false, error: null },
    ],
  });
  const key = (k: string) => r.ideas.find((i) => i.key === k);

  it('lists queries that are new or have doubled, and raises the score of their ideas', () => {
    expect(r.trendAvailable).toBe(true);
    expect(r.rising.map((q) => q.query)).toEqual([
      'illinois application fee cap',
      'can illinois landlords charge parking fees',
      'can a landlord charge for lost keys in illinois',
      'how long does a landlord have to give an application fee receipt',
    ]);
    expect(key('item:parking-fee')!.parts.trend).toBe(2);
    expect(key('item:key-fee')!.parts.trend).toBe(2);
  });

  it('turns Google index status into ideas for FeeState pages', () => {
    expect(key('improve:/il/tenants/:not-indexed')!.note).toMatch(/Discovered - currently not indexed \(never crawled\)/);
    expect(key('improve:/il/compliance-checklist/:canonical')!.note).toMatch(/banned-fees/);
  });
});

describe('Google searches tab', () => {
  const row = (q: string) => result.searches.find((r) => r.query === q)!;

  it('routes each Google row to a FeeState page or idea, and says whether the page needs work', () => {
    expect(result.searches).toHaveLength(6);
    expect(row('feestate').route).toEqual({ kind: 'brand' });
    expect(row('weather chicago').route).toEqual({ kind: 'unrelated' });
    expect(row('illinois application fee cap').route).toEqual({ kind: 'has-page', page: '/il/application-fee/' });
    expect(row('can a landlord charge for lost keys in illinois').route).toEqual({ kind: 'idea', key: 'item:key-fee' });
    for (const r of result.searches)
      if (r.route.kind === 'idea') expect(result.ideas.some((i) => i.key === (r.route as { key: string }).key), r.query).toBe(true);
    expect(row('can illinois landlords charge parking fees').verdict).toBe('needs-page');
    expect(row('illinois application fee cap').verdict).toBe('snippet');
    const receipt = row('how long does a landlord have to give an application fee receipt');
    expect(receipt.dedicated).toBe('/il/application-fee/');
    expect(receipt.verdict).toBe('page-two');
  });
});

describe('page ideas in the hub', () => {
  it('are the same with the vocabulary read back from /admin/vocabulary.json', () => {
    const back = createVocabulary(vocabularyFromJson(JSON.parse(JSON.stringify(vocabularyToJson(definition)))));
    expect(JSON.stringify(buildIdeas({ ...input, vocabulary: back }))).toBe(JSON.stringify(result));
  });
});
