import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { createApp } from '../src/app.js';
import { createInspect } from '../src/inspect.js';
import { openStore } from '../src/storage.js';
import { callApi } from './http.js';

const initial = Date.parse('2026-11-20T04:00:00Z');
const siteUrl = new URL('https://www.example.test/');
const property = 'sc-domain:example.test';
const adminEnv = { CF_ACCESS_TEAM_DOMAIN: 'test.cloudflareaccess.com', CF_ACCESS_AUD: 'test' };
const status = {
  verdict: 'PASS', coverageState: 'Submitted and indexed', indexingState: 'INDEXING_ALLOWED',
  robotsTxtState: 'ALLOWED', pageFetchState: 'SUCCESSFUL', lastCrawlTime: '2026-11-19T01:02:03.123456789Z',
  googleCanonical: siteUrl.href + 'canonical/', userCanonical: siteUrl.href + 'page/',
};
const response = (fields = {}) => Response.json({ inspectionResult: { indexStatusResult: fields } });
const empty = {
  verdict: null, coverageState: null, indexingState: null, robotsTxtState: null, pageFetchState: null,
  lastCrawlTime: null, googleCanonical: null, userCanonical: null, inspectedAt: null, pending: false, error: null,
};
function inspector(t, options) {
  const dir = mkdtempSync(join(tmpdir(), 'feestate-inspect-'));
  const db = openStore(dir);
  t.after(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });
  const inspect = createInspect({ db, siteUrl, property, configured: true, clock: () => initial,
    accessToken: () => 'offline-token', ...options });
  return { db, inspect };
}
function appFixture(t, env, http, options = {}) {
  const dataDir = mkdtempSync(join(tmpdir(), 'feestate-inspect-app-'));
  const app = createApp({ dataDir, env: { ...adminEnv, ...env }, http, clock: () => initial,
    accessVerifier: async () => ({ email: 'owner@example.test' }), ...options });
  t.after(async () => { await app.close(); rmSync(dataDir, { recursive: true, force: true }); });
  return input => callApi(app.server, '/api/admin/inspect', 'POST', input);
}

test('POST validates the original list before deduplication or checking GSC configuration', async t => {
  const http = t.mock.fn(), post = appFixture(t, { GSC_SITE_URL: property }, http);
  for (const input of [null, {}, { paths: '/' }, { paths: [] }, { paths: Array(61).fill('/') },
    ...[1, null, {}, '', 'page/', 'https://other.test/', '/a?q', '/a#b', '/a b', '/%2F', '/a\\b',
      '/a\n', '/é', '/' + 'x'.repeat(200)].map(path => ({ paths: ['/', path] }))]) {
    const result = await post(input);
    assert.equal(result.status, 400);
    assert.equal(result.body.error, 'bad_request');
  }
  const result = await post({ paths: ['/' + 'x'.repeat(199), '/A-1._~/', ...Array(58).fill('/')] });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { configured: false });
  const noProperty = appFixture(t, { GA4_CREDENTIALS_FILE: 'unused' }, http);
  assert.deepEqual((await noProperty({ paths: ['/'] })).body, { configured: false });
  assert.equal(http.mock.callCount(), 0);
});

test('POST uses the validated site and GSC property, maps only Google fields and isolates errors', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'feestate-inspect-key-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'account.json'), token = 'private-test-token';
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  writeFileSync(file, JSON.stringify({ client_email: 'test@example.test', private_key: privateKey.export({ format: 'pem', type: 'pkcs8' }) }));
  const log = t.mock.method(console, 'info', () => {}), errors = t.mock.method(console, 'error', () => {});
  const calls = [];
  let fail = true;
  const http = async (url, init) => {
    if (url === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: token });
    const request = JSON.parse(init.body);
    calls.push({ url, method: init.method, headers: init.headers, redirect: init.redirect, request });
    if (fail && request.inspectionUrl.endsWith('/broken')) throw new Error(init.headers.Authorization);
    if (fail && request.inspectionUrl.endsWith('/denied')) return new Response(token, { status: 403 });
    return response(request.inspectionUrl.endsWith('/page/') ? { ...status, referringUrls: ['private'], crawledAs: 'MOBILE' } : {});
  };
  const post = appFixture(t, { PUBLIC_SITE_URL: siteUrl.href, GSC_SITE_URL: property, GA4_CREDENTIALS_FILE: file }, http);
  const paths = ['/page/', '/broken', '//other.test/empty', '/denied'];
  const result = await post({ paths: [paths[0], ...paths] });
  const inspectedAt = new Date(initial).toISOString();
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { configured: true, results: [
    { ...empty, path: paths[0], ...status, inspectedAt }, { ...empty, path: paths[1], error: 'upstream_error' },
    { ...empty, path: paths[2], inspectedAt }, { ...empty, path: paths[3], error: 'upstream_error' },
  ] });
  assert.deepEqual(calls, paths.map(path => ({
    url: 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', method: 'POST', redirect: 'error',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    request: { inspectionUrl: siteUrl.origin + path, siteUrl: property, languageCode: 'en-US' },
  })));
  assert.deepEqual(log.mock.calls.map(call => call.arguments), [['admin write', 'inspect', 'owner@example.test', inspectedAt]]);
  assert.equal(errors.mock.callCount(), 0);
  fail = false;
  const retry = await post({ paths });
  assert.ok(retry.body.results.every(row => row.inspectedAt === inspectedAt && row.error === null));
  assert.deepEqual(calls.slice(4).map(call => call.request.inspectionUrl), ['/broken', '/denied'].map(path => siteUrl.origin + path));
});

test('a URL-prefix property is passed verbatim and SQLite expires each success after exactly 24 hours', async t => {
  let now = initial, calls = 0;
  const requests = [];
  const { inspect, db } = inspector(t, { property: siteUrl.href + 'il/', clock: () => now,
    http: async (_, init) => {
      calls++;
      requests.push(JSON.parse(init.body));
      return response({ verdict: 'NEUTRAL', sitemap: ['unused'] });
    } });
  const path = '/il/page/';
  const first = await inspect({ paths: [path] });
  assert.deepEqual(requests[0], { inspectionUrl: siteUrl.origin + path, siteUrl: siteUrl.href + 'il/', languageCode: 'en-US' });
  const cached = db.prepare('SELECT * FROM url_inspections').get();
  const { path: firstPath, inspectedAt, error, pending, ...fields } = first.results[0];
  assert.equal(cached.path, firstPath);
  assert.equal(cached.inspected_at, inspectedAt);
  assert.deepEqual(JSON.parse(cached.data), fields);
  now += 86400000 - 1;
  assert.deepEqual(await inspect({ paths: [path] }), first);
  assert.equal(calls, 1);
  now++;
  assert.equal((await inspect({ paths: [path] })).results[0].inspectedAt, new Date(now).toISOString());
  assert.equal(calls, 2);
});

test('overlapping batches share four inspection slots and coalesce identical paths', async t => {
  let active = 0, peak = 0;
  const seen = [];
  const { inspect } = inspector(t, { http: async (_, init) => {
    seen.push(new URL(JSON.parse(init.body).inspectionUrl).pathname);
    peak = Math.max(peak, ++active);
    await setImmediate();
    active--;
    return response();
  } });
  const paths = Array.from({ length: 10 }, (_, i) => '/p' + i);
  const left = paths.slice(0, 2), right = [paths[1], ...paths.slice(2).reverse(), paths[0]];
  const reports = await Promise.all([inspect({ paths: left }), inspect({ paths: right })]);
  assert.equal(peak, 4);
  assert.deepEqual(seen.sort(), paths);
  assert.deepEqual(reports.map(report => report.results.map(row => row.path)), [left, right]);
  assert.ok(reports.every(report => report.results.every(row => !row.pending && !row.error)));
});

test('the 15-second cutoff leaves misses pending, returns cached rows, and allows in-flight successes', async t => {
  let now = initial;
  const calls = [], fourStarted = Promise.withResolvers(), finish = Promise.withResolvers();
  const { inspect } = inspector(t, { clock: () => now, http: async (_, init) => {
    const path = new URL(JSON.parse(init.body).inspectionUrl).pathname;
    if (path !== '/cached') {
      calls.push(path);
      if (calls.length === 4) fourStarted.resolve();
      await finish.promise;
    }
    return response();
  } });
  const cached = (await inspect({ paths: ['/cached'] })).results[0];
  const first = ['/1', '/2', '/3', '/4'];
  const report = inspect({ paths: [...first, '/later', '/cached'] });
  await fourStarted.promise;
  now += 15000;
  finish.resolve();
  const { results } = await report;
  assert.deepEqual(calls, first);
  assert.ok(results.slice(0, 4).every(row => row.inspectedAt === new Date(now).toISOString()));
  assert.deepEqual(results.slice(4), [{ ...empty, path: '/later', pending: true }, cached]);
  assert.equal((await inspect({ paths: ['/later'] })).results[0].pending, false);
});

test('time spent in admin verification or waiting for a token counts towards the start budget', async t => {
  let now = initial;
  const http = t.mock.fn();
  const post = appFixture(t, { GA4_CREDENTIALS_FILE: 'unused', GSC_SITE_URL: property }, http,
    { clock: () => now, accessVerifier: async () => { now += 15000; return { email: 'owner@example.test' }; } });
  assert.deepEqual((await post({ paths: ['/'] })).body.results, [{ ...empty, path: '/', pending: true }]);
  const { inspect } = inspector(t, { clock: () => now, http, accessToken: async () => { now += 15000; return 'token'; } });
  assert.deepEqual((await inspect({ paths: ['/'] })).results, [{ ...empty, path: '/', pending: true }]);
  assert.equal(http.mock.callCount(), 0);
});

test('a newer request can inspect a shared path when the older request exhausts its start budget', async t => {
  let now = initial;
  const token = Promise.withResolvers(), http = t.mock.fn(() => response());
  const { inspect } = inspector(t, { clock: () => now, http, accessToken: () => token.promise });
  const input = { paths: ['/shared'] };
  const older = inspect(input);
  now += 10000;
  const newer = inspect(input);
  now += 5000;
  token.resolve('token');
  assert.deepEqual((await older).results, [{ ...empty, path: '/shared', pending: true }]);
  assert.deepEqual((await newer).results, [{ ...empty, path: '/shared', inspectedAt: new Date(now).toISOString() }]);
  assert.equal(http.mock.callCount(), 1);
});

test('one 25-second deadline abandons stalled HTTP and token calls without caching late completions', async t => {
  let now = initial, tokens = 0;
  const deadline = new AbortController(), started = Promise.withResolvers();
  const slowToken = Promise.withResolvers(), slowHttp = Promise.withResolvers(), signals = [];
  const timeout = t.mock.method(AbortSignal, 'timeout', () => deadline.signal);
  const { inspect, db } = inspector(t, { clock: () => now,
    accessToken: () => ++tokens === 1 ? slowToken.promise : 'token',
    http: async (_, { signal }) => {
      signals.push(signal);
      if (signals.length === 3) started.resolve();
      await slowHttp.promise;
      return response();
    } });
  const paths = ['/token', '/1', '/2', '/3', '/queued'];
  const report = inspect({ paths });
  await started.promise;
  assert.deepEqual(timeout.mock.calls.map(call => call.arguments), [[25000]]);
  now += 25000;
  deadline.abort();
  const { results } = await report;
  assert.deepEqual(results.slice(0, 4), paths.slice(0, 4).map(path => ({ ...empty, path, error: 'upstream_error' })));
  assert.deepEqual(results[4], { ...empty, path: '/queued', pending: true });
  slowToken.resolve('late-token');
  slowHttp.resolve();
  await setImmediate();
  assert.deepEqual(signals, Array(3).fill(deadline.signal));
  assert.equal(db.prepare('SELECT count(*) AS n FROM url_inspections').get().n, 0);
});
