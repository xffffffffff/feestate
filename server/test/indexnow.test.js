import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { openStore } from '../src/storage.js';
import { createIndexNow } from '../src/indexnow.js';
import { createApp } from '../src/app.js';
import { callApi } from './http.js';

const siteUrl = new URL('https://www.example.test/');
const key = 'test-key123', keyLocation = siteUrl.href + key + '.txt';
const endpoint = 'https://api.indexnow.org/indexnow';
const at = '2026-11-20T12:00:00.000Z', day = 86400000;
const entry = (url, lastmod) => `<url><loc>${url}</loc>${lastmod ? '<lastmod>' + lastmod + '</lastmod>' : ''}</url>`;

function fixture(t, options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'feestate-indexnow-')), db = openStore(dir);
  const upstream = {
    xml: entry(siteUrl.href),
    keyFile: () => new Response(key),
    post: () => new Response(null, { status: 200 }),
  };
  const requests = [];
  const http = async (url, init) => {
    requests.push({ url, init });
    if (url === siteUrl.href + 'sitemap.xml') return new Response('<urlset>' + upstream.xml + '</urlset>');
    if (url === keyLocation) return upstream.keyFile();
    if (url === endpoint) return upstream.post();
    throw new Error('Unexpected request');
  };
  const service = createIndexNow({ db, siteUrl, key, http, clock: () => Date.parse(at), ...options });
  t.after(() => { service.close(); db.close(); rmSync(dir, { recursive: true, force: true }); });
  return { ...service, upstream, db, requests };
}

test('first submission decodes XML, deduplicates and filters hosts, then compares lastmod against each success', async t => {
  const f = fixture(t), a = siteUrl.href + '?x=1&y=2', b = siteUrl.href + 'b';
  const xmlA = entry(siteUrl.href + '?x=1&amp;y=2', '2026-11-&#x32;0');
  f.upstream.xml = xmlA + entry(siteUrl.href + '&#98;') + entry(b)
    + entry('https://other.test/') + entry('https://www.example.test.other.test/')
    + entry('https://www.example.test:8000/') + entry('/relative') + '<!--' + entry(siteUrl.href + 'hidden') + '-->';
  f.upstream.keyFile = () => new Response(' ' + key + '\n');
  const first = await f.submit();
  const run = { at, status: 'submitted', submitted: 2, urls: [a, b], error: null };
  assert.deepEqual(first, { configured: true, keyLocation, tracked: 2, runs: [run] });
  assert.deepEqual(f.requests.map(r => r.url), [siteUrl.href + 'sitemap.xml', keyLocation, endpoint]);
  const { init } = f.requests.at(-1);
  assert.equal(init.method, 'POST');
  assert.equal(init.headers['Content-Type'], 'application/json; charset=utf-8');
  assert.deepEqual(JSON.parse(init.body), { host: siteUrl.host, key, keyLocation, urlList: [a, b] });
  assert.deepEqual(f.db.prepare('SELECT lastmod,submitted_at FROM indexnow_urls ORDER BY url').all().map(r => ({ ...r })),
    [{ lastmod: '2026-11-20', submitted_at: at }, { lastmod: null, submitted_at: at }]);
  f.requests.length = 0;
  assert.deepEqual((await f.submit()).runs[0], { at, status: 'nothing_due', submitted: 0, urls: [], error: null });
  assert.deepEqual(f.requests.map(r => r.url), [siteUrl.href + 'sitemap.xml']);
  f.upstream.xml = xmlA + entry(b, '2026-11-21');
  assert.deepEqual((await f.submit()).runs[0].urls, [b]);
  f.upstream.xml = xmlA + entry(b, '2026-11-22');
  assert.deepEqual((await f.submit()).runs[0].urls, [b]);
  f.upstream.xml = xmlA + entry(b);
  assert.deepEqual((await f.submit()).runs[0].urls, [b]);
});

test('unreachable, non-200 or mismatched key file prevents the POST and leaves the URL due', async t => {
  const f = fixture(t);
  for (const keyFile of [() => { throw new Error('private error'); },
    () => new Response(key, { status: 404 }), () => new Response('incorrect')]) {
    f.upstream.keyFile = keyFile;
    const report = await f.submit();
    assert.deepEqual(report.runs[0], { at, status: 'error', submitted: 0, urls: [], error: 'key_unreachable' });
    assert.equal(report.tracked, 0);
  }
  assert.equal(f.requests.filter(r => r.url === endpoint).length, 0);
  f.upstream.keyFile = () => new Response(key);
  assert.equal((await f.submit()).tracked, 1);
});

test('upstream responses expose only contract error codes and only 200/202 advance lastmod', async t => {
  const f = fixture(t);
  await f.submit();
  f.upstream.xml = entry(siteUrl.href, '2026-11-20');
  for (const [code, error] of [[400, 'bad_request'], [403, 'key_invalid'], [422, 'url_mismatch'],
    [429, 'too_many_requests'], [201, 'upstream_error'], [503, 'upstream_error'], [0, 'upstream_error']]) {
    f.upstream.post = () => {
      if (!code) throw new Error('private network detail');
      return new Response('private response', { status: code });
    };
    const report = await f.submit();
    assert.deepEqual(report.runs[0], { at, status: 'error', submitted: 0, urls: [siteUrl.href], error });
    assert.equal(f.db.prepare('SELECT lastmod FROM indexnow_urls').get().lastmod, null);
  }
  f.upstream.post = () => new Response(null, { status: 202 });
  assert.equal((await f.submit()).runs[0].submitted, 1);
  assert.equal((await f.submit()).runs[0].status, 'nothing_due');
});

test('sitemap fetch has a 30s deadline and checks declared and streamed sizes', async t => {
  const limit = 5 * 1024 * 1024;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(AbortSignal, 'timeout', ms => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), ms);
    return controller.signal;
  });
  let fetchSitemap = () => new Response('', { headers: { 'content-length': limit + 1 } });
  const http = t.mock.fn((url, init) => fetchSitemap(init.signal));
  const f = fixture(t, { http });
  assert.equal((await f.submit()).runs[0].error, 'upstream_error');
  fetchSitemap = () => new Response(new Uint8Array(limit + 1));
  assert.equal((await f.submit()).runs[0].error, 'upstream_error');
  let signal;
  fetchSitemap = s => {
    signal = s;
    return new Promise((_, reject) => s.addEventListener('abort', () => reject(s.reason), { once: true }));
  };
  const job = f.submit();
  t.mock.timers.tick(29999); assert.equal(signal.aborted, false);
  t.mock.timers.tick(1); assert.equal(signal.aborted, true);
  assert.equal((await job).runs[0].error, 'upstream_error');
  assert.equal(http.mock.callCount(), 3);
});

test('one POST per run, at most 10,000 URLs per POST and 50 listed per run', async t => {
  const f = fixture(t);
  f.upstream.xml = Array.from({ length: 10001 }, (_, i) => entry(siteUrl.href + i)).join('');
  const first = await f.submit();
  assert.equal(first.runs[0].submitted, 10000);
  assert.equal(first.runs[0].urls.length, 50);
  const second = await f.submit();
  assert.deepEqual(second.runs[0].urls, [siteUrl.href + '10000']);
  assert.equal(second.tracked, 10001);
  const batches = f.requests.filter(r => r.url === endpoint).map(r => JSON.parse(r.init.body).urlList.length);
  assert.deepEqual(batches, [10000, 1]);
  assert.equal(f.db.prepare('SELECT json_array_length(urls) n FROM indexnow_runs WHERE id=1').get().n, 10000);
});

test('stores the newest 50 runs and returns the newest 20, including empty runs', async t => {
  let now = Date.parse(at);
  const f = fixture(t, { clock: () => now });
  for (let i = 0; i < 52; i++) { now++; await f.submit(); }
  assert.deepEqual({ ...f.db.prepare('SELECT count(*) n,min(id) oldest,max(id) newest FROM indexnow_runs').get() },
    { n: 50, oldest: 3, newest: 52 });
  assert.deepEqual(f.state().runs.map(run => run.at), Array.from({ length: 20 }, (_, i) => new Date(now - i).toISOString()));
});

test('first automatic run at 60 seconds shares the manual lock, daily checks stop on close', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const f = fixture(t), release = Promise.withResolvers();
  f.upstream.post = () => release.promise;
  t.mock.timers.tick(59999); assert.equal(f.requests.length, 0);
  t.mock.timers.tick(1); await nextTurn();
  await assert.rejects(f.submit(), { code: 'busy' });
  release.resolve(new Response(null, { status: 202 })); await nextTurn();
  t.mock.timers.tick(day - 1); assert.equal(f.state().runs.length, 1);
  t.mock.timers.tick(1); await nextTurn(); assert.equal(f.state().runs[0].status, 'nothing_due');
  f.close(); t.mock.timers.tick(day); await nextTurn(); assert.equal(f.state().runs.length, 2);
});

test('closing during key verification aborts the fetch and skips the POST and database writes', async t => {
  const entered = Promise.withResolvers(), release = Promise.withResolvers();
  const requests = [];
  const f = fixture(t, { http: async (url, { signal }) => {
    requests.push(url);
    if (url === siteUrl.href + 'sitemap.xml') return new Response('<urlset>' + entry(siteUrl.href) + '</urlset>');
    entered.resolve(signal);
    return release.promise;
  } });
  const job = f.submit();
  const signal = await entered.promise;
  f.close();
  assert.equal(signal.aborted, true);
  release.resolve(new Response(key));
  await job;
  assert.deepEqual(requests, [siteUrl.href + 'sitemap.xml', keyLocation]);
  assert.deepEqual(f.state().runs, []);
});

test('missing or invalid key disables both scheduled and manual submissions', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  for (const value of [undefined, '', 'short', 'invalid/key', 'a'.repeat(129)]) {
    const f = fixture(t, { key: value });
    assert.deepEqual(f.state(), { configured: false });
    assert.deepEqual(await f.submit(), { configured: false });
    t.mock.timers.tick(day); await nextTurn();
    assert.deepEqual(f.requests, []);
    assert.equal(f.db.prepare('SELECT count(*) n FROM indexnow_runs').get().n, 0);
  }
});

test('admin endpoints expose configuration, return 409 during a run and log the completed write', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'feestate-indexnow-api-'));
  const release = Promise.withResolvers(), entered = Promise.withResolvers();
  const log = t.mock.method(console, 'info', () => {});
  const app = createApp({ dataDir: dir, clock: () => Date.parse(at),
    env: { PUBLIC_SITE_URL: siteUrl.href, INDEXNOW_KEY: key, CF_ACCESS_TEAM_DOMAIN: 'example.test', CF_ACCESS_AUD: 'test' },
    accessVerifier: async () => ({ email: 'owner@example.test' }),
    http: async url => {
      if (url === siteUrl.href + 'sitemap.xml') { entered.resolve(); return release.promise; }
      if (url === keyLocation) return new Response(key);
      if (url === endpoint) return new Response(null, { status: 202 });
      throw new Error('Unexpected request');
    } });
  t.after(async () => { release.resolve(); await app.close(); rmSync(dir, { recursive: true, force: true }); });
  assert.equal((await callApi(app.server, '/api/admin/settings')).body.indexNowConfigured, true);
  const path = '/api/admin/indexnow', submit = () => callApi(app.server, path + '/submit', 'POST');
  const job = submit(); await entered.promise;
  const busy = await submit();
  assert.equal(busy.status, 409); assert.equal(busy.body.error, 'busy');
  release.resolve(new Response('<urlset>' + entry(siteUrl.href) + '</urlset>'));
  const result = await job;
  assert.equal(result.status, 200); assert.equal(result.body.tracked, 1);
  assert.deepEqual((await callApi(app.server, path)).body, result.body);
  assert.deepEqual(log.mock.calls.map(c => c.arguments), [['admin write', 'indexnow submit', 'owner@example.test', at]]);
});

test('reopening an existing v3 database adds the IndexNow tables without changing the version', t => {
  const dir = mkdtempSync(join(tmpdir(), 'feestate-indexnow-v3-'));
  const original = openStore(dir);
  original.exec('DROP TABLE indexnow_runs; DROP TABLE indexnow_urls');
  original.close();
  const db = openStore(dir);
  t.after(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });
  assert.equal(db.prepare('PRAGMA user_version').get().user_version, 3);
  assert.deepEqual(db.prepare('PRAGMA table_info(indexnow_urls)').all().map(r => r.name), ['url', 'lastmod', 'submitted_at']);
  assert.deepEqual(db.prepare('PRAGMA table_info(indexnow_runs)').all().map(r => r.name),
    ['id', 'at', 'status', 'submitted', 'urls', 'error']);
});
