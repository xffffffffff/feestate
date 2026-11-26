import { describe, expect, it } from 'vitest';
import { getPage } from '@/content';
import type { CompetitorSource, LandingPageRow, Search } from '@/lib/adminApi';
import { buildIdeas, hash8, ideasMarkdown, landingSummary, pathOf, searchVerdict, type Idea } from '@/lib/seo/ideas';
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
  { path: '/il/banned-fees/', source: 'google', medium: 'organic', sessions: 30, checks: 0, checkouts: 0, purchases: 0 },
  { path: '/il/banned-fees/', source: 'chatgpt.com', medium: 'referral', sessions: 10, checks: 0, checkouts: 0, purchases: 0 },
  { path: '/il/', source: 'google', medium: 'organic', sessions: 50, checks: 20, checkouts: 3, purchases: 1 },
];

const result = buildIdeas({
  inventory,
  search,
  keywords: [{ keyword: 'illinois parking fee', impressions: 400, weeks: 12, related: [{ keyword: 'parking fees illinois', impressions: 90 }], fetchedAt: null, pending: false, error: null }],
  competitors,
  landingPages,
  decisions: [{ key: 'local:evanston', status: 'later', note: 'after Jan 1', updatedAt: '2026-11-20T00:00:00Z' }],
});
const byKey = (key: string) => result.ideas.find((i) => i.key === key) as Idea;

describe('page ideas', () => {
  it('suggests a fee page from Google, Bing, keyword research and competitors, with the name-only warning', () => {
    // Parking fees have no page of their own (pet fees got one on 2026-11-26).
    const parking = byKey('fee:parking-fee');
    expect(parking.kind).toBe('new-page');
    expect(parking.flags).toContain('name-only');
    expect(parking.page).toBe('/il/banned-fees/');
    expect(parking.totals.google).toBe(120);
    expect(parking.totals.bing).toBe(2);
    expect(parking.totals.keyword).toBe(490);
    expect(parking.totals.competitors).toBe(1);
    expect(new Set(parking.evidence.map((e) => e.source))).toEqual(new Set(['google', 'bing', 'bing-keyword', 'competitor']));
    expect(parking.title).not.toMatch(/\b(legal|illegal|banned|allowed)\b/i);
    expect(parking.watch).toBe(false);
  });

  it('marks a subject the FAQ already touches as partly covered', () => {
    // Key and lockout fees have no page of their own; the Landlord Pack page mentions them.
    // (Move-in fees, the earlier example, got a page on 2026-11-26.)
    const keys = byKey('fee:key-fee');
    expect(keys.flags).toContain('partly-covered');
    expect(keys.coveredBy).toContain('/il/landlord-pack/');
    expect(keys.parts.opportunity).toBe(0.7);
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
    expect(md).toContain('`fee:parking-fee`');
    expect(md).toContain('A fee’s name does not decide the result');
    expect(md).toContain('**later**: after Jan 1');
    expect(md).toContain('“can illinois landlords charge parking fees” — Google, 120 impressions, 2 clicks, position 9, on /il/banned-fees/');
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

describe('v1.4: rising searches, index status, competitor page chrome', () => {
  const base = search.google.configured && !search.google.error ? search.google : null;
  if (!base) throw new Error('fixture');
  const withHistory: Search = {
    ...search,
    google: {
      ...base,
      previous: [
        { query: 'illinois application fee cap', clicks: 1, impressions: 100, position: 9 },
        { query: 'can illinois landlords charge parking fees', clicks: 0, impressions: 30, position: 15 },
      ],
    },
  };
  const chrome: CompetitorSource = {
    ...competitors[0]!,
    id: 'chrome',
    label: 'Chrome Blog',
    headings: [
      { level: 2, text: 'How can we help you?' },
      { level: 2, text: 'What’s next?' },
    ],
    questions: ['How can we help you?'],
  };
  const r = buildIdeas({
    inventory,
    search: withHistory,
    competitors: [chrome],
    inspections: [
      { path: '/il/tenants/', verdict: 'NEUTRAL', coverageState: 'Discovered - currently not indexed', indexingState: null, robotsTxtState: 'ALLOWED', pageFetchState: null, lastCrawlTime: null, googleCanonical: null, userCanonical: null, inspectedAt: '2026-11-20T00:00:00Z', pending: false, error: null },
      { path: '/il/sample-report/', verdict: 'PASS', coverageState: 'Submitted and indexed', indexingState: 'INDEXING_ALLOWED', robotsTxtState: 'ALLOWED', pageFetchState: 'SUCCESSFUL', lastCrawlTime: '2026-11-18T10:00:00Z', googleCanonical: 'https://feestate.com/il/sample-report/', userCanonical: 'https://feestate.com/il/sample-report/', inspectedAt: '2026-11-20T00:00:00Z', pending: false, error: null },
      { path: '/il/checklist-dup/', verdict: 'PASS', coverageState: 'Submitted and indexed', indexingState: null, robotsTxtState: null, pageFetchState: null, lastCrawlTime: null, googleCanonical: null, userCanonical: null, inspectedAt: null, pending: false, error: null },
      { path: '/il/compliance-checklist/', verdict: 'PASS', coverageState: 'Duplicate, Google chose different canonical than user', indexingState: null, robotsTxtState: null, pageFetchState: null, lastCrawlTime: null, googleCanonical: 'https://feestate.com/il/banned-fees/', userCanonical: 'https://feestate.com/il/compliance-checklist/', inspectedAt: null, pending: false, error: null },
      { path: '/il/pest-control-fee/', verdict: null, coverageState: null, indexingState: null, robotsTxtState: null, pageFetchState: null, lastCrawlTime: null, googleCanonical: null, userCanonical: null, inspectedAt: null, pending: true, error: null },
    ],
  });
  const key = (k: string) => r.ideas.find((i) => i.key === k);

  it('lists queries that are new or have doubled, and raises the score of their ideas', () => {
    expect(r.trendAvailable).toBe(true);
    // Sorted by the gain: 300 vs 100, 120 vs 30, then the two new ones.
    expect(r.rising.map((q) => q.query)).toEqual([
      'illinois application fee cap',
      'can illinois landlords charge parking fees',
      'can a landlord charge for lost keys in illinois',
      'how long does a landlord have to give an application fee receipt',
    ]);
    expect(r.rising[1]).toMatchObject({ now: 120, before: 30, page: '/il/banned-fees/' });
    const parking = key('fee:parking-fee')!;
    expect(parking.parts.trend).toBe(2); // 120 now vs 30 before: growth capped at +1
    expect(parking.evidence.find((e) => e.source === 'google')?.previous).toBe(30);
    expect(key('fee:key-fee')!.parts.trend).toBe(2); // new query
  });

  it('has no trend while Google has no earlier period', () => {
    expect(result.trendAvailable).toBe(false);
    expect(result.rising).toEqual([]);
    expect(result.ideas.every((i) => i.parts.trend === 1)).toBe(true);
  });

  it('turns Google index status into ideas', () => {
    const tenants = key('improve:/il/tenants/:not-indexed')!;
    expect(tenants.note).toMatch(/Discovered - currently not indexed \(never crawled\)/);
    expect(tenants.parts.demand).toBe(20);
    expect(key('improve:/il/tenants/:no-impressions')).toBeUndefined();
    expect(key('improve:/il/sample-report/:no-impressions')!.note).toMatch(/Google has indexed the page/);
    expect(key('improve:/il/compliance-checklist/:canonical')!.note).toMatch(/banned-fees/);
    // Pending or unknown pages fall back to the old hint.
    expect(key('improve:/il/pest-control-fee/:no-impressions')!.note).toMatch(/Index status not loaded/);
  });

  it('drops competitor site chrome', () => {
    expect(r.stats.competitorItems).toBe(0);
    expect(r.ideas.some((i) => i.kind === 'competitor')).toBe(false);
  });

  it('puts rising searches and the trend factor in the Markdown report', () => {
    const md = ideasMarkdown(r.ideas, { date: '2026-12-20', range: '28 days', sources: [], rising: r.rising, trendAvailable: r.trendAvailable });
    expect(md).toContain('## Rising searches (4)');
    expect(md).toContain('“can illinois landlords charge parking fees” — 120 impressions, 30 the period before');
    expect(md).toMatch(/Score \d+ = [\d.]+ × [\d.]+ × [\d.]+ × 2 × 1/);
    const none = ideasMarkdown([], { date: 'x', range: 'y', sources: [], rising: [], trendAvailable: false });
    expect(none).toContain('No earlier period to compare yet');
  });
});

describe('Google searches tab', () => {
  const row = (q: string) => result.searches.find((r) => r.query === q)!;

  it('lists every Google row, most impressions first, with where it went', () => {
    expect(result.searches).toHaveLength(6);
    expect(result.searches[0]!.query).toBe('illinois application fee cap');
    expect(row('feestate').route).toEqual({ kind: 'brand' });
    expect(row('weather chicago').route).toEqual({ kind: 'unrelated' });
    expect(row('illinois application fee cap').route).toEqual({ kind: 'has-page', page: '/il/application-fee/' });
    expect(row('can a landlord charge for lost keys in illinois').route).toEqual({ kind: 'idea', key: 'fee:key-fee' });
    // The same decision as the idea tabs: the idea the route names exists.
    for (const r of result.searches)
      if (r.route.kind === 'idea') expect(result.ideas.some((i) => i.key === (r.route as { key: string }).key), r.query).toBe(true);
  });

  it('says whether the page needs work, from where the search went and its numbers', () => {
    expect(row('feestate').verdict).toBe('skip');
    expect(row('weather chicago').verdict).toBe('skip');
    // No page of its own yet.
    expect(row('can a landlord charge for lost keys in illinois').verdict).toBe('needs-page');
    expect(row('can illinois landlords charge parking fees').verdict).toBe('needs-page');
    // 300 impressions at position 8, 0.3% clicked where about 3% is usual.
    expect(row('illinois application fee cap').verdict).toBe('snippet');
    expect(row('illinois application fee cap').note).toContain('0.3%');
    // Position 12, on the page the search belongs to.
    const receipt = row('how long does a landlord have to give an application fee receipt');
    expect(receipt.dedicated).toBe('/il/application-fee/');
    expect(receipt.verdict).toBe('page-two');
  });

  it('applies the rules in order', () => {
    const own = { kind: 'has-page', page: '/il/late-fee/' } as const;
    const at = (position: number, ctr: number, impressions = 80) => ({ page: '/il/late-fee/', impressions, ctr, position });
    expect(searchVerdict({ ...at(9, 0), page: '/il/faq/' }, own, '/il/late-fee/', ['/il/faq/']).verdict).toBe('wrong-page');
    expect(searchVerdict(at(9, 0, 5), own, '/il/late-fee/', ['/il/late-fee/']).verdict).toBe('little-data');
    expect(searchVerdict(at(2, 0.2), own, '/il/late-fee/', ['/il/late-fee/']).verdict).toBe('fine');
    expect(searchVerdict(at(2, 0.05), own, '/il/late-fee/', ['/il/late-fee/']).verdict).toBe('snippet');
    expect(searchVerdict(at(15, 0), own, '/il/late-fee/', ['/il/late-fee/']).verdict).toBe('page-two');
    expect(searchVerdict(at(35, 0), own, '/il/late-fee/', ['/il/late-fee/']).verdict).toBe('not-chosen');
    expect(searchVerdict(at(35, 0), { kind: 'idea', key: 'state:texas' }, undefined, ['/il/']).verdict).toBe('skip');
  });

  it('lists the searches that ask for a change in the report', () => {
    const md = ideasMarkdown(result.ideas, { date: '2026-11-24', range: '28 days', sources: [], searches: result.searches });
    expect(md).toContain('## Google searches that ask for a change (4 of 6)');
    expect(md).toContain('“illinois application fee cap” on /il/application-fee/ — 300 impressions, 1 clicks, CTR 0.3%, position 8. **Rewrite title and description**');
    expect(md).not.toContain('“feestate” on');
  });
});
