// The admin console's client (lib/adminApi.ts) driven against the real backend (server/src/app.js)
// for the v1.3 endpoints, with Google, Bing and the competitor pages replaced by in-memory fakes and
// Cloudflare Access by an injected verifier. No network beyond localhost. Then the page-ideas engine
// runs on what came back, so both halves agree on docs/admin-api.md "Search data and page ideas".

import { generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildIdeas } from '@/lib/seo/ideas';
import { keywordSeeds } from '@/lib/seo/terms';

const SERVER = join(__dirname, '..', 'server', 'src', 'app.js');

/** The fixed AI questions as docs/admin-api.md lists them (v1.7 "Questions" table). */
function contractQuestions() {
  const doc = readFileSync(join(__dirname, '..', 'docs', 'admin-api.md'), 'utf8');
  const table = doc.split('| id | text | target |')[1]!.split('\n\n')[0]!;
  return table
    .split('\n')
    .slice(2)
    .map((line) => line.match(/^\| `([^`]+)` \| (.+) \| `([^`]+)` \|$/))
    .filter((m): m is RegExpMatchArray => m !== null)
    .map((m) => ({ id: m[1]!, text: m[2]!, target: m[3] === 'null' ? null : m[3]! }));
}

type Client = typeof import('@/lib/adminApi');

const week = (iso: string) => `/Date(${Date.parse(`${iso}T07:00:00Z`)}-0700)/`;
const recent = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400000).toISOString().slice(0, 10);

const COMPETITOR_HTML = `<!doctype html><html><head><title>Illinois fee law explained</title>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":"Can a landlord charge a pet fee in Illinois?","acceptedAnswer":{"@type":"Answer","text":"…"}}]}</script>
</head><body><h1>Illinois fee law explained</h1><h2>Key takeaways</h2><h2>Are parking fees allowed?</h2><p>Body text is not stored.</p></body></html>`;

describe.skipIf(!existsSync(SERVER))('admin console client against the backend (v1.3)', () => {
  let api: Client;
  let close: () => void;
  let dir: string;
  const gscBodies: { dimensions: string[] }[] = [];
  const aiRequests: { url: string; headers: Record<string, string>; body: Record<string, unknown> }[] = [];
  const inspectBodies: { inspectionUrl: string; siteUrl: string }[] = [];

  const http = async (url: string, init?: { body?: string; headers?: Record<string, string> }) => {
    if (url.startsWith('https://oauth2.googleapis.com/token')) return Response.json({ access_token: 'token', expires_in: 3600 });
    if (url.includes('analyticsdata.googleapis.com')) {
      const body = JSON.parse(init?.body ?? '{}') as { dimensions: { name: string }[] };
      const dims = body.dimensions.map((d) => d.name).join(',');
      if (dims === 'landingPage,sessionSource,sessionMedium')
        return Response.json({
          rows: [
            { dimensionValues: [{ value: '/il/banned-fees/' }, { value: 'chatgpt.com' }, { value: 'referral' }], metricValues: [{ value: '12' }] },
            { dimensionValues: [{ value: '/il/' }, { value: 'google' }, { value: 'organic' }], metricValues: [{ value: '40' }] },
          ],
          rowCount: 2,
        });
      if (dims === 'landingPage,sessionSource,sessionMedium,eventName')
        return Response.json({
          rows: [
            { dimensionValues: [{ value: '/il/' }, { value: 'google' }, { value: 'organic' }, { value: 'check_started' }], metricValues: [{ value: '9' }] },
            { dimensionValues: [{ value: '/il/' }, { value: 'google' }, { value: 'organic' }, { value: 'purchase_completed' }], metricValues: [{ value: '1' }] },
          ],
          rowCount: 2,
        });
      return Response.json({ rows: [] });
    }
    if (url.includes('webmasters/v3/sites/')) {
      const body = JSON.parse(init?.body ?? '{}') as { dimensions: string[] };
      gscBodies.push(body);
      if (body.dimensions.includes('page'))
        return Response.json({
          rows: [
            { keys: ['can illinois landlords charge parking fees', 'https://feestate.com/il/banned-fees/'], clicks: 1, impressions: 80, ctr: 0.0125, position: 11.2 },
            { keys: ['illinois application fee cap', 'https://feestate.com/il/application-fee/'], clicks: 9, impressions: 150, ctr: 0.06, position: 4.1 },
          ],
        });
      return Response.json({ rows: [{ keys: ['illinois application fee cap'], clicks: 3, impressions: 90, ctr: 0.033, position: 6 }] });
    }
    if (url.includes('urlInspection/index:inspect')) {
      const body = JSON.parse(init?.body ?? '{}') as { inspectionUrl: string; siteUrl: string };
      inspectBodies.push(body);
      const tenants = body.inspectionUrl.endsWith('/il/tenants/');
      return Response.json({
        inspectionResult: {
          indexStatusResult: {
            verdict: tenants ? 'NEUTRAL' : 'PASS',
            coverageState: tenants ? 'Discovered - currently not indexed' : 'Submitted and indexed',
            robotsTxtState: 'ALLOWED',
            indexingState: 'INDEXING_ALLOWED',
            pageFetchState: tenants ? undefined : 'SUCCESSFUL',
            lastCrawlTime: tenants ? undefined : '2026-11-18T10:00:00Z',
            googleCanonical: tenants ? undefined : body.inspectionUrl,
            userCanonical: tenants ? undefined : body.inspectionUrl,
          },
        },
      });
    }
    if (url.includes('ssl.bing.com/webmaster/api.svc/json/')) {
      const method = new URL(url).pathname.split('/').pop();
      if (method === 'GetQueryStats')
        return Response.json({ d: [{ Query: 'illinois parking fee', Impressions: 14, Clicks: 0, AvgImpressionPosition: 18, AvgClickPosition: -1, Date: week(recent(10)) }] });
      if (method === 'GetKeywordStats')
        return Response.json({ d: [{ Query: new URL(url).searchParams.get('q'), Impressions: 30, BroadImpressions: 90, Date: week(recent(14)) }] });
      if (method === 'GetRelatedKeywords') return Response.json({ d: [{ Query: 'parking fees illinois', Impressions: 12 }] });
    }
    // v1.7: the three AI engines, answering at once with one citation each.
    if (url.startsWith('https://api.perplexity.ai/') || url.startsWith('https://api.openai.com/') || url.startsWith('https://generativelanguage.googleapis.com/')) {
      aiRequests.push({ url, headers: init?.headers ?? {}, body: JSON.parse(init?.body ?? '{}') as Record<string, unknown> });
      if (url.startsWith('https://api.perplexity.ai/'))
        return Response.json({ model: 'sonar', choices: [{ message: { role: 'assistant', content: 'See FeeState.' } }], search_results: [{ url: 'https://feestate.com/il/late-fee/', title: 'FeeState' }] });
      if (url.startsWith('https://api.openai.com/'))
        return Response.json({ model: 'gpt-test', output: [{ type: 'message', content: [{ type: 'output_text', text: 'Answer.', annotations: [{ type: 'url_citation', url: 'https://law.example/fees?utm_source=openai', title: 'Fees', start_index: 0, end_index: 6 }] }] }] });
      return Response.json({ modelVersion: 'gemini-test', candidates: [{ content: { parts: [{ text: 'Answer.' }] }, groundingMetadata: { webSearchQueries: ['illinois late fee'], groundingChunks: [] } }] });
    }
    if (url.endsWith('/robots.txt')) return new Response('User-agent: *\nAllow: /\n', { headers: { 'content-type': 'text/plain' } });
    if (url.startsWith('https://')) return new Response(COMPETITOR_HTML, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    throw new Error(`unexpected request ${url}`);
  };

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'feestate-admin-contract-'));
    const credentials = join(dir, 'google.json');
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    writeFileSync(credentials, JSON.stringify({ client_email: 'reader@example.test', private_key: privateKey.export({ format: 'pem', type: 'pkcs8' }) }));
    const { createApp } = (await import(/* @vite-ignore */ SERVER)) as {
      createApp: (o: unknown) => { server: import('node:http').Server; close: () => void };
    };
    const app = createApp({
      env: {
        PUBLIC_SITE_URL: 'https://feestate.com',
        CF_ACCESS_TEAM_DOMAIN: 'team.example.test',
        CF_ACCESS_AUD: 'aud',
        GA4_PROPERTY_ID: '123',
        GA4_CREDENTIALS_FILE: credentials,
        GSC_SITE_URL: 'sc-domain:feestate.com',
        BING_WEBMASTER_API_KEY: 'bing-key',
        BING_SITE_URL: 'https://feestate.com/',
        PERPLEXITY_API_KEY: 'pplx-test-key',
        OPENAI_API_KEY: 'openai-test-key',
        GEMINI_API_KEY: 'gemini-test-key',
      },
      dataDir: dir,
      accessVerifier: async () => ({ email: 'owner@example.test' }),
      http,
      fetchSource: http,
      monitorSources: [],
    });
    await new Promise<void>((r) => app.server.listen(0, '127.0.0.1', r));
    close = app.close;
    process.env.NEXT_PUBLIC_API_BASE = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}/api`;
    api = await import('@/lib/adminApi'); // reads the API base when first imported
  });

  afterAll(() => {
    close?.();
    rmSync(dir, { recursive: true, force: true });
  });

  it('reports the new sources as configured', async () => {
    const s = await api.adminApi.settings();
    expect(s.gscConfigured).toBe(true);
    expect(s.bingConfigured).toBe(true);
  });

  it('returns landing pages with sessions and conversions merged', async () => {
    const t = await api.adminApi.traffic('28d');
    if (!t.configured) throw new Error('traffic not configured');
    const home = t.landingPages?.find((r) => r.path === '/il/');
    expect(home).toEqual({ path: '/il/', source: 'google', medium: 'organic', sessions: 40, checks: 9, checkouts: 0, purchases: 1 });
    expect(t.landingPages?.find((r) => r.source === 'chatgpt.com')?.sessions).toBe(12);
  });

  let search: Awaited<ReturnType<Client['adminApi']['search']>>;

  it('returns Google rows by page path and Bing rows summed by query', async () => {
    search = await api.adminApi.search('28d');
    const g = search.google;
    if (!g.configured || g.error) throw new Error('google not ok');
    expect(g.rows[0]).toEqual({ query: 'illinois application fee cap', page: '/il/application-fee/', clicks: 9, impressions: 150, ctr: 0.06, position: 4.1 });
    expect(g.previous[0]?.query).toBe('illinois application fee cap');
    expect(g.dataThrough).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(gscBodies.some((b) => b.dimensions.join() === 'query,page')).toBe(true);
    const b = search.bing;
    if (!b.configured || b.error) throw new Error('bing not ok');
    expect(b.rows).toEqual([{ query: 'illinois parking fee', clicks: 0, impressions: 14, position: 18 }]);
  });

  // Three seeds keep the test quick: the server spaces Bing calls 300 ms apart. The full seed list's
  // format is checked against the contract in tests/ideas.test.ts.
  const seeds = keywordSeeds().slice(0, 3);

  it('researches the console’s seed keywords', async () => {
    let res = await api.adminApi.keywords(seeds);
    if (!res.configured) throw new Error('keywords not configured');
    expect(res.results).toHaveLength(seeds.length);
    for (let i = 0; i < 5 && res.configured && res.results.some((r) => r.pending); i += 1) res = await api.adminApi.keywords(seeds);
    if (!res.configured) throw new Error('keywords not configured');
    expect(res.results.every((r) => !r.pending && r.impressions === 30 && r.weeks === 1)).toBe(true);
    expect(res.results[0]?.related).toEqual([{ keyword: 'parking fees illinois', impressions: 12 }]);
  }, 60000);

  it('reads competitor outlines, not their text', async () => {
    const before = await api.adminApi.competitors();
    expect(before.sources.length).toBeGreaterThan(0);
    const after = await api.adminApi.checkCompetitors();
    const first = after.sources[0]!;
    expect(first.error).toBeNull();
    expect(first.title).toBe('Illinois fee law explained');
    expect(first.headings).toContainEqual({ level: 2, text: 'Are parking fees allowed?' });
    expect(first.questions).toEqual(expect.arrayContaining(['Are parking fees allowed?', 'Can a landlord charge a pet fee in Illinois?']));
    expect(JSON.stringify(first)).not.toContain('Body text is not stored');
  });

  it('stores a decision under a key with slashes, and rejects a bad status', async () => {
    const key = 'faq:/il/application-fee/:a1b2c3d4';
    const { decision } = await api.adminApi.decide(key, 'planned', 'write it after Jan 1');
    expect(decision).toMatchObject({ key, status: 'planned', note: 'write it after Jan 1' });
    const { decisions } = await api.adminApi.ideas();
    expect(decisions.map((d) => d.key)).toContain(key);
    await expect(api.adminApi.decide(key, 'maybe' as never, '')).rejects.toMatchObject({ status: 400 });
  });

  it('asks Google whether the site paths are indexed (v1.4)', async () => {
    const res = await api.adminApi.inspect(['/il/hb-3564/', '/il/tenants/']);
    if (!res.configured) throw new Error('inspect not configured');
    expect(res.results.find((r) => r.path === '/il/hb-3564/')).toMatchObject({
      verdict: 'PASS',
      coverageState: 'Submitted and indexed',
      lastCrawlTime: '2026-11-18T10:00:00Z',
      pending: false,
      error: null,
    });
    expect(res.results.find((r) => r.path === '/il/tenants/')).toMatchObject({ verdict: 'NEUTRAL', lastCrawlTime: null, googleCanonical: null });
    expect(inspectBodies).toContainEqual(expect.objectContaining({ inspectionUrl: 'https://feestate.com/il/hb-3564/', siteUrl: 'sc-domain:feestate.com' }));
    await expect(api.adminApi.inspect(['https://evil.example/x'])).rejects.toMatchObject({ status: 400 });
  });

  // ---- v1.7: AI citations and owner-added competitor pages

  it('lists the AI engines and the fixed questions before any run (v1.7)', async () => {
    const r = await api.adminApi.aiCitations();
    expect(r.engines.map((e) => e.id)).toEqual(['perplexity', 'openai', 'gemini']);
    expect(r.engines.every((e) => e.configured && typeof e.model === 'string' && e.model.length > 0)).toBe(true);
    const listed = contractQuestions();
    expect(listed.length).toBeGreaterThanOrEqual(40);
    expect(r.questions).toEqual(listed);
    for (const q of r.questions) {
      expect(q.id).toMatch(/^[a-z0-9-]{1,40}$/);
      expect(q.text.endsWith('?')).toBe(true);
      expect(q.target === null || /^\/il\/([a-z0-9-]+\/)?$/.test(q.target)).toBe(true);
    }
    expect(r).toMatchObject({ running: null, runs: [], pages: [] });
    expect(typeof r.nextDueAt).toBe('string');
    await expect(api.adminApi.aiAnswer(999999)).rejects.toMatchObject({ status: 404 });
  });

  it('every question target is a page the site builds (v1.7)', async () => {
    const r = await api.adminApi.aiCitations();
    const { buildInventory } = await import('@/lib/seo/inventory');
    const paths = new Set(buildInventory().pages.map((p) => p.path));
    for (const q of r.questions) if (q.target) expect(paths.has(q.target), q.id).toBe(true);
  });

  it('starts a run on demand, refuses a second one, and asks each engine the bare question (v1.7)', async () => {
    const { running } = await api.adminApi.runAiCitations();
    expect(running).toMatchObject({ trigger: 'manual', total: contractQuestions().length * 3 });
    expect(running.done).toBeGreaterThanOrEqual(0);
    await expect(api.adminApi.runAiCitations()).rejects.toMatchObject({ status: 409, code: 'busy' });
    const during = await api.adminApi.aiCitations();
    expect(during.running?.id).toBe(running.id);
    // The first question goes to all three engines straight away.
    for (let i = 0; i < 40 && new Set(aiRequests.map((r) => new URL(r.url).host)).size < 3; i += 1) await new Promise((r) => setTimeout(r, 50));
    const first = (host: string) => aiRequests.find((r) => new URL(r.url).host === host)!;
    const question = during.questions[0]!.text;
    expect(JSON.stringify(first('api.perplexity.ai').body)).toContain(question);
    expect(first('api.perplexity.ai').headers.Authorization).toBe('Bearer pplx-test-key');
    expect(first('api.openai.com').body).toMatchObject({ input: question, tools: [expect.objectContaining({ type: 'web_search' })] });
    const gemini = first('generativelanguage.googleapis.com');
    expect(gemini.url).not.toContain('gemini-test-key');
    expect(gemini.headers['x-goog-api-key']).toBe('gemini-test-key');
    expect(JSON.stringify(gemini.body)).toContain(question);
    for (const r of aiRequests) expect(JSON.stringify(r.body)).not.toMatch(/feestate/i);
  });

  it('adds and removes an owner-added competitor page (v1.7)', async () => {
    const added = await api.adminApi.addCompetitor('https://www.law.example/fees/?utm_source=openai#top', 'Law firm fees');
    const source = added.sources.find((s) => s.added);
    expect(source).toMatchObject({ label: 'Law firm fees', url: 'https://www.law.example/fees/', added: true, fetchedAt: null });
    expect(source!.id).toMatch(/^added-[0-9a-f]{10}$/);
    expect(added.sources.filter((s) => !s.added).every((s) => s.added === false)).toBe(true);
    await expect(api.adminApi.addCompetitor('https://www.law.example/fees/')).rejects.toMatchObject({ status: 400 });
    await expect(api.adminApi.addCompetitor('https://feestate.com/il/')).rejects.toMatchObject({ status: 400 });
    const fixed = added.sources.find((s) => !s.added)!;
    await expect(api.adminApi.removeCompetitor(fixed.id)).rejects.toMatchObject({ status: 400 });
    const removed = await api.adminApi.removeCompetitor(source!.id);
    expect(removed.sources.some((s) => s.id === source!.id)).toBe(false);
    await expect(api.adminApi.removeCompetitor(source!.id)).rejects.toMatchObject({ status: 404 });
  });

  it('feeds the page-ideas engine', async () => {
    const t = await api.adminApi.traffic('28d');
    const k = await api.adminApi.keywords(seeds);
    const c = await api.adminApi.competitors();
    const d = await api.adminApi.ideas();
    const ins = await api.adminApi.inspect(['/il/tenants/']);
    // Imported here, not at the top: the page data imports lib/site, which fixes the API base on
    // first import, and that has to happen after beforeAll has set it.
    const { buildInventory } = await import('@/lib/seo/inventory');
    const { ideas } = buildIdeas({
      inventory: buildInventory(),
      search,
      keywords: k.configured ? k.results : [],
      competitors: c.sources,
      landingPages: t.configured ? t.landingPages : [],
      decisions: d.decisions,
      inspections: ins.configured ? ins.results : [],
    });
    expect(ideas.find((i) => i.key === 'improve:/il/tenants/:not-indexed')?.note).toMatch(/Discovered - currently not indexed/);
    // Parking fees have no page of their own (pet fees got one on 2026-11-26).
    const parking = ideas.find((i) => i.key === 'fee:parking-fee');
    expect(parking?.totals.google).toBe(80);
    expect(parking?.totals.bing).toBe(14);
    expect(parking?.totals.competitors).toBe(c.sources.length); // every fake competitor page asks about parking fees
    expect(ideas.find((i) => i.key === 'fee:pet-fee')).toBeUndefined();
  });
});
