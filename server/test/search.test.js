import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateKeyPairSync } from 'node:crypto';
import { createApp } from '../src/app.js';
import { createSearch } from '../src/search.js';
import { createBing } from '../src/bing.js';
import { createTraffic } from '../src/traffic.js';
import { openStore } from '../src/storage.js';
import { callApi } from './http.js';

const day = 86400000;
const initial = Date.parse('2026-11-20T04:00:00Z');
const bingEnv = { BING_WEBMASTER_API_KEY: 'private-key', BING_SITE_URL: 'https://feestate.com/' };
const appEnv = { CF_ACCESS_TEAM_DOMAIN: 'test.cloudflareaccess.com', CF_ACCESS_AUD: 'test' };
const wcf = date => '/Date(' + Date.parse(date + 'T07:00:00Z') + '-0700)/';
function directory(t) {
  const dir = mkdtempSync(join(tmpdir(), 'feestate-search-'));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  return dir;
}

test('GA4 and Search Console share one scoped token, date bounds, independent report caches', async t => {
  let now = initial;
  const dir = directory(t), file = join(dir, 'account.json');
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  writeFileSync(file, JSON.stringify({ client_email: 'test@example.com', private_key: privateKey.export({ format: 'pem', type: 'pkcs8' }) }));
  const calls = [], dates = [];
  let scopes;
  const http = async (url, init) => {
    calls.push(url);
    if (url.includes('oauth2')) {
      const jwt = new URLSearchParams(init.body).get('assertion');
      scopes = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url')).scope.split(' ').sort();
      return Response.json({ access_token: 'shared' });
    }
    assert.equal(init.headers.Authorization, 'Bearer shared');
    if (url.includes('analyticsdata')) return Response.json({ rows: [] });
    assert.match(url, /\/sites\/sc-domain%3Afeestate.com\/searchAnalytics\/query$/);
    const { dimensions, startDate, endDate, rowLimit, dataState } = JSON.parse(init.body);
    dates.push([startDate, endDate, dimensions]);
    assert.equal(rowLimit, 5000); assert.equal(dataState, 'final');
    const row = { keys: ['first'], clicks: 2, impressions: 10, position: 2.5, ctr: 0.2 };
    if (dimensions.length === 1) return Response.json({ rows: [row] });
    return Response.json({ rows: [
      { ...row, keys: ['first', 'https://feestate.com/il/?test=1#anything'] },
      { ...row, keys: ['second', 'https://feestate.com/il/pet-fee/'], impressions: 50 },
    ] });
  };
  const app = createApp({ dataDir: dir, clock: () => now, http, accessVerifier: async () => ({ email: 'owner@example.com' }),
    env: { ...appEnv, GA4_PROPERTY_ID: '123', GSC_SITE_URL: 'sc-domain:feestate.com', GA4_CREDENTIALS_FILE: file } });
  t.after(() => app.close());
  const call = path => callApi(app.server, '/api/admin/' + path);
  const [traffic, search] = await Promise.all([call('traffic'), call('search')]);
  assert.equal(traffic.status, 200); assert.equal(search.status, 200);
  assert.equal(calls.filter(url => url.includes('oauth2')).length, 1);
  assert.deepEqual(scopes, ['https://www.googleapis.com/auth/analytics.readonly', 'https://www.googleapis.com/auth/webmasters.readonly']);
  assert.deepEqual(search.body.google.previous, [{ query: 'first', clicks: 2, impressions: 10, position: 2.5 }]);
  assert.deepEqual(search.body.google.rows.map(row => row.page), ['/il/pet-fee/', '/il/']);
  assert.equal(search.body.google.dataThrough, '2026-11-17');
  assert.deepEqual(dates, [['2026-10-21', '2026-11-17', ['query', 'page']], ['2026-09-23', '2026-10-20', ['query']]]);
  assert.deepEqual(search.body.bing, { configured: false });
  assert.equal((await call('settings')).body.gscConfigured, true);
  assert.equal((await call('settings')).body.bingConfigured, false);
  now += 6 * 3600000 - 1;
  assert.deepEqual((await call('search?range=28d')).body, search.body);
  assert.equal(dates.length, 2);
  now++;
  assert.notEqual((await call('search')).body.fetchedAt, search.body.fetchedAt);
  assert.equal(dates.length, 4);
  await call('search?range=90d');
  assert.deepEqual(dates[4], ['2026-08-20', '2026-11-17', ['query', 'page']]);
  assert.equal((await call('search?range=7d')).status, 400);
});

test('landing reports filter the three events, merge on all three dimensions and retain event-only rows', async () => {
  const row = (keys, n) => ({ dimensionValues: keys.map(value => ({ value })), metricValues: [{ value: String(n) }] });
  const google = ['/il/', 'google', 'organic'], bing = ['/il/', 'bing', 'organic'], other = ['(not set)', '(direct)', '(none)'];
  let full = false;
  const http = async (_, init) => {
    const report = JSON.parse(init.body), names = report.dimensions.map(d => d.name);
    if (names[0] !== 'landingPage') return Response.json({});
    assert.deepEqual(names.slice(0, 3), ['landingPage', 'sessionSource', 'sessionMedium']);
    if (names.length === 3) {
      assert.deepEqual(report.orderBys, [{ metric: { metricName: 'sessions' }, desc: true }]);
      assert.equal(report.limit, '200');
      return Response.json({ rows: full ? Array.from({ length: 200 }, (_, i) => row(['/page/' + i, 'google', 'organic'], 200 - i)) : [row(bing, 1), row(google, 5)] });
    }
    assert.equal(names[3], 'eventName');
    assert.deepEqual(report.dimensionFilter.filter, { fieldName: 'eventName', inListFilter: { values: ['check_started', 'checkout_started', 'purchase_completed'], caseSensitive: true } });
    const rows = report.offset === '0' ? [row([...google, 'check_started'], 2), row([...bing, 'checkout_started'], 1)] : [row([...other, 'purchase_completed'], 3)];
    return Response.json({ rows, rowCount: 3 });
  };
  const traffic = createTraffic({ env: { GA4_PROPERTY_ID: 'x', GA4_CREDENTIALS_FILE: 'x' }, clock: () => initial, accessToken: () => 'token', http });
  assert.deepEqual((await traffic('28d')).landingPages, [
    { path: '/il/', source: 'google', medium: 'organic', sessions: 5, checks: 2, checkouts: 0, purchases: 0 },
    { path: '/il/', source: 'bing', medium: 'organic', sessions: 1, checks: 0, checkouts: 1, purchases: 0 },
    { path: '(not set)', source: '(direct)', medium: '(none)', sessions: 0, checks: 0, checkouts: 0, purchases: 3 },
  ]);
  full = true;
  const pages = (await traffic('7d')).landingPages;
  assert.equal(pages.length, 200); assert.equal(pages.at(-1).sessions, 1);
});

test('search isolates failures, aggregates Bing weeks with valid impression weights and redacts upstream errors', async t => {
  let failed = false, calls = 0, now = initial;
  const dir = directory(t), errors = t.mock.method(console, 'error', () => {});
  const http = async raw => {
    calls++;
    const url = new URL(raw);
    assert.equal(url.pathname, '/webmaster/api.svc/json/GetQueryStats');
    assert.equal(url.searchParams.get('siteUrl'), bingEnv.BING_SITE_URL);
    assert.equal(url.searchParams.get('apikey'), bingEnv.BING_WEBMASTER_API_KEY);
    if (failed) throw new Error(raw);
    const stat = (date, Query, Clicks, Impressions, AvgImpressionPosition) => ({ Date: wcf(date), Query, Clicks, Impressions, AvgImpressionPosition });
    return Response.json({ d: [
      stat('2026-10-23', 'old', 1, 80, 10), stat('2026-10-24', 'fee', 2, 20, 3),
      stat('2026-10-31', 'fee', 6, 60, 5), stat('2026-11-07', 'fee', 1, 10, -1),
      stat('2026-11-14', 'fee', 3, 100, null), stat('2026-11-14', 'other', 1, 10),
    ] });
  };
  const app = createApp({ env: { ...appEnv, ...bingEnv, GSC_SITE_URL: 'https://feestate.com/', GA4_CREDENTIALS_FILE: '/missing/private-json' },
    dataDir: dir, http, clock: () => now, accessVerifier: async () => ({ email: 'admin@example.com' }) });
  t.after(() => app.close());
  const get = path => callApi(app.server, '/api/admin/' + path);
  assert.equal((await get('settings')).body.bingConfigured, true);
  const report = await get('search');
  assert.equal(report.status, 200);
  assert.deepEqual(report.body.google, { configured: true, error: 'upstream_error' });
  assert.deepEqual(report.body.bing, { configured: true, dataThrough: '2026-11-14', rows: [
    { query: 'fee', clicks: 12, impressions: 190, position: 4.5 }, { query: 'other', clicks: 1, impressions: 10, position: null },
  ] });
  failed = true;
  await get('search'); assert.equal(calls, 1);
  now += 6 * 3600000;
  const bad = await get('search');
  assert.equal(bad.status, 200); assert.deepEqual(bad.body.bing, { configured: true, error: 'upstream_error' });
  assert.doesNotMatch(JSON.stringify(bad.body), /private|apikey/i);
  assert.equal(errors.mock.calls.length, 0);
});

test('keywords normalize, serialize, cap misses, cache successes for seven days and retry failures', async t => {
  const db = openStore(directory(t)); t.after(() => db.close());
  const errors = t.mock.method(console, 'error', () => {});
  let now = initial, fail = false;
  const calls = [];
  const http = async raw => {
    const url = new URL(raw), method = url.pathname.split('/').at(-1);
    const params = url.searchParams;
    calls.push(now);
    assert.equal(params.get('country'), 'us'); assert.equal(params.get('language'), 'en-US');
    assert.equal(params.get('apikey'), bingEnv.BING_WEBMASTER_API_KEY);
    if (fail) throw new Error(raw);
    if (method === 'GetKeywordStats') return Response.json({ d: [
      { Date: wcf('2026-11-01'), Impressions: 4 }, { Date: wcf('2026-11-08'), Impressions: 12 },
    ] });
    assert.equal(method, 'GetRelatedKeywords');
    assert.equal(params.get('startDate'), '2026-11-01T00:00:00');
    assert.equal(params.get('endDate'), '2026-11-14T00:00:00');
    return Response.json({ d: Array.from({ length: 22 }, (_, i) => ({ Query: params.get('q') + i, Impressions: i })) });
  };
  const bing = createBing({ db, env: bingEnv, http, clock: () => now, wait: async ms => { now += ms; } });
  const terms = Array.from({ length: 21 }, (_, i) => 'term ' + i);
  const [first, second] = await Promise.all([bing.keywords({ keywords: [' TERM 0 ', ...terms] }), bing.keywords({ keywords: terms })]);
  assert.equal(first.results.length, 21);
  assert.deepEqual(first.results.at(-1), { keyword: 'term 20', impressions: null, weeks: 0, related: [], fetchedAt: null, pending: true, error: null });
  assert.equal(second.results.at(-1).pending, false);
  assert.equal(calls.length, 42);
  assert.ok(calls.slice(1).every((time, i) => time - calls[i] >= 300));
  const row = first.results[0]; assert.equal(row.impressions, 16); assert.equal(row.weeks, 2); assert.equal(row.related.length, 20);
  assert.deepEqual(row.related[0], { keyword: 'term 00', impressions: 0 });
  const restarted = createBing({ db, env: bingEnv, http, clock: () => now, wait: async ms => { now += ms; } });
  now = Date.parse(row.fetchedAt) + 7 * day - 1;
  assert.deepEqual((await restarted.keywords({ keywords: ['TERM 0'] })).results, [row]);
  assert.equal(calls.length, 42);
  now++; fail = true;
  const error = (await restarted.keywords({ keywords: ['TERM 0'] })).results[0];
  assert.equal(error.error, 'upstream_error'); assert.doesNotMatch(JSON.stringify(error), /private-key/);
  assert.deepEqual(errors.mock.calls.map(call => call.arguments), [['bing keyword failed', 'GetKeywordStats', 'network', '-', '-']]);
  fail = false; assert.equal((await restarted.keywords({ keywords: ['term 0'] })).results[0].error, null);
  assert.equal(calls.length, 45);
});

test('keyword research sums exact impressions for the latest four distinct weeks and caps the range at today', async t => {
  const db = openStore(directory(t)); t.after(() => db.close());
  const stat = (date, Impressions) => ({ Date: '/Date(' + Date.parse(date) + ')/', Impressions, BroadImpressions: 1000 });
  let range;
  const http = async raw => {
    const url = new URL(raw);
    if (url.pathname.endsWith('/GetKeywordStats')) return Response.json({ d: [
      stat('2026-11-11', 4), stat('2026-10-21', 100), stat('2026-11-18', 8), stat('2026-11-04', 2),
      stat('2026-11-11', 3), stat('2026-10-14', 200), stat('2026-10-28', 1),
    ] });
    range = [url.searchParams.get('startDate'), url.searchParams.get('endDate')];
    return Response.json({ d: [] });
  };
  const bing = createBing({ db, env: bingEnv, http, clock: () => initial, wait: async () => {} });
  const { results: [row] } = await bing.keywords({ keywords: ['landlord'] });
  assert.equal(row.error, null);
  assert.equal(row.weeks, 4);
  assert.equal(row.impressions, 18);
  assert.deepEqual(range, ['2026-10-28T00:00:00', '2026-11-20T00:00:00']);
});

test('null keyword data uses the 28-day fallback and is cached for seven days', async t => {
  const db = openStore(directory(t)); t.after(() => db.close());
  let now = Date.parse('2026-11-23T12:00:00Z');
  const calls = [];
  const http = async raw => {
    const url = new URL(raw);
    calls.push([url.pathname.split('/').at(-1), url.searchParams.get('startDate'), url.searchParams.get('endDate')]);
    return Response.json({ d: null });
  };
  const bing = createBing({ db, env: bingEnv, http, clock: () => now, wait: async ms => { now += ms; } });
  const lookup = () => bing.keywords({ keywords: ['rare term'] });
  const { results: [row] } = await lookup();
  assert.deepEqual(row, {
    keyword: 'rare term', impressions: 0, weeks: 0, related: [],
    fetchedAt: new Date(now).toISOString(), pending: false, error: null,
  });
  now += 7 * day - 1;
  assert.deepEqual((await lookup()).results, [row]);
  assert.deepEqual(calls, [
    ['GetKeywordStats', null, null], ['GetRelatedKeywords', '2026-10-27T00:00:00', '2026-11-23T00:00:00'],
  ]);
  now++;
  assert.notEqual((await lookup()).results[0].fetchedAt, row.fetchedAt);
  assert.equal(calls.length, 4);
});

test('a Bing HTTP failure logs one redacted diagnostic and the keyword can be retried', async t => {
  const db = openStore(directory(t)); t.after(() => db.close());
  const errors = t.mock.method(console, 'error', () => {});
  const message = "ERROR!!! Specified argument was out of the range of valid values. (Parameter 'country')";
  let calls = 0;
  const http = async raw => {
    calls++;
    if (calls === 1) return Response.json({
      ErrorCode: 8, Message: message + '\n' + raw + ' ' + bingEnv.BING_WEBMASTER_API_KEY + ' ' + 'x'.repeat(250),
    }, { status: 400 });
    return Response.json({ d: [] });
  };
  const bing = createBing({ db, env: bingEnv, http, clock: () => initial, wait: async () => {} });
  const lookup = () => bing.keywords({ keywords: ['landlord'] });
  const { results: [row] } = await lookup();
  assert.equal(row.error, 'upstream_error');
  assert.equal(row.fetchedAt, null);
  assert.equal((await lookup()).results[0].error, null);
  assert.equal(calls, 3);
  assert.equal(errors.mock.calls.length, 1);
  const args = errors.mock.calls[0].arguments;
  assert.deepEqual(args.slice(0, 4), ['bing keyword failed', 'GetKeywordStats', 400, 8]);
  assert.ok(args[4].includes(message) && args[4].length <= 200);
  assert.doesNotMatch(args.join(' '), /private-key|ssl\.bing\.com|[\r\n]/);
});

test('malformed Bing keyword responses log the failing method and are retried', async t => {
  const db = openStore(directory(t)); t.after(() => db.close());
  const errors = t.mock.method(console, 'error', () => {});
  const responses = [
    {}, { d: [{ Date: 'invalid', Impressions: 4 }] },
    { d: [] }, { d: [{ Impressions: 3 }] },
    { d: [] }, { d: [] },
  ];
  const bing = createBing({ db, env: bingEnv, clock: () => initial, wait: async () => {},
    http: async () => Response.json(responses.shift()) });
  const lookup = async () => (await bing.keywords({ keywords: ['landlord'] })).results[0].error;
  assert.equal(await lookup(), 'upstream_error');
  assert.equal(await lookup(), 'upstream_error');
  assert.equal(await lookup(), 'upstream_error');
  assert.equal(await lookup(), null);
  assert.deepEqual(errors.mock.calls.map(call => call.arguments), [
    ['bing keyword failed', 'GetKeywordStats', 'shape', '-', '-'],
    ['bing keyword failed', 'GetKeywordStats', 'shape', '-', '-'],
    ['bing keyword failed', 'GetRelatedKeywords', 'shape', '-', '-'],
  ]);
});

test('keywords stop starting misses after 15 seconds, including time spent in the queue', async t => {
  const db = openStore(directory(t)); t.after(() => db.close());
  let now = initial;
  const calls = [];
  const http = async raw => {
    const url = new URL(raw);
    calls.push([url.pathname.split('/').at(-1), url.searchParams.get('q')]);
    now += 8000;
    return Response.json({ d: [] });
  };
  const bing = createBing({ db, env: bingEnv, http, clock: () => now });
  const [first, queued] = await Promise.all([
    bing.keywords({ keywords: ['slow', 'later'] }),
    bing.keywords({ keywords: ['queued', 'slow'] }),
  ]);
  assert.deepEqual(calls, [['GetKeywordStats', 'slow'], ['GetRelatedKeywords', 'slow']]);
  assert.equal(first.results[0].fetchedAt, new Date(initial + 16000).toISOString());
  assert.equal(first.results[1].pending, true);
  assert.equal(queued.results[0].pending, true);
  assert.deepEqual(queued.results[1], first.results[0]);
});

test('an in-flight keyword uses one response deadline for both upstream calls', async t => {
  const db = openStore(directory(t)); t.after(() => db.close());
  const errors = t.mock.method(console, 'error', () => {});
  let now = initial;
  const deadline = new AbortController(), waiting = Promise.withResolvers();
  const timeout = t.mock.method(AbortSignal, 'timeout', () => deadline.signal);
  const http = async (raw, { signal }) => {
    if (new URL(raw).pathname.endsWith('/GetKeywordStats')) {
      now += 12000;
      return Response.json({ d: [] });
    }
    waiting.resolve();
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
  };
  const bing = createBing({ db, env: bingEnv, http, clock: () => now });
  const result = bing.keywords({ keywords: ['slow', 'later'] });
  await waiting.promise;
  assert.deepEqual(timeout.mock.calls.map(call => call.arguments[0]), [25000]);
  now = initial + 25000;
  deadline.abort();
  const { results } = await result;
  assert.equal(results[0].error, 'upstream_error');
  assert.equal(results[1].pending, true);
  assert.deepEqual(errors.mock.calls.map(call => call.arguments), [['bing keyword failed', 'GetRelatedKeywords', 'network', '-', '-']]);
});

test('a URL-prefix property works independently of GA4 and remains available when Bing fails or has no weeks', async t => {
  const db = openStore(directory(t)); t.after(() => db.close());
  let failing = true, googleCalls = 0;
  const env = { ...bingEnv, GSC_SITE_URL: 'https://feestate.com/il/', GA4_CREDENTIALS_FILE: 'test' };
  const http = async raw => {
    if (raw.startsWith('https://ssl.bing.com/')) {
      if (failing) return new Response('private details', { status: 403 });
      return Response.json({ d: [] });
    }
    assert.match(raw, /sites\/https%3A%2F%2Ffeestate.com%2Fil%2F\/searchAnalytics\/query$/);
    googleCalls++;
    return Response.json({});
  };
  const bing = createBing({ db, env, http, clock: () => initial });
  const search = createSearch({ env, http, clock: () => initial, accessToken: () => 'token', bing });
  const first = await search.report('28d');
  assert.deepEqual(first.google, { configured: true, rows: [], previous: [], dataThrough: '2026-11-17' });
  assert.deepEqual(first.bing, { configured: true, error: 'upstream_error' });
  failing = false;
  const second = await search.report('28d');
  assert.deepEqual(second.google, first.google); assert.equal(googleCalls, 2);
  assert.deepEqual(second.bing, { configured: true, dataThrough: null, rows: [] });
});
