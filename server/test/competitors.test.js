import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { openStore } from '../src/storage.js';
import { createCompetitors } from '../src/competitors.js';
import { createApp } from '../src/app.js';
import { callApi } from './http.js';

const day = 86400000, initial = Date.parse('2026-11-20T12:00:00Z');
const source = path => ({ id: path, label: 'Article ' + path, url: 'https://news.example/' + path });
const html = body => new Response(body, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
const redirect = location => new Response(null, { status: 302, headers: { location } });
function fixture(t, ids, http) {
  const dir = mkdtempSync(join(tmpdir(), 'feestate-competitors-')), db = openStore(dir);
  let now = initial;
  const service = createCompetitors({ db, http, sources: ids.map(source), clock: () => now });
  t.after(() => { service.close(); db.close(); rmSync(dir, { recursive: true, force: true }); });
  return { ...service, db, advance: ms => { now += ms; } };
}

test('outline extracts HTML and FAQ metadata, excludes body and retains the last good result on failure', async t => {
  let failing = false;
  const f = fixture(t, ['article'], async url => {
    if (url.endsWith('/robots.txt')) return new Response(null, { status: 404 });
    if (failing) throw new Error('private transport details');
    return html(`<title>Rent &amp; fees</title><h1> Rental   fees </h1><p>Secret body only</p>
      <H2>Which <i>fee</i>?</H2><h3>${'a'.repeat(205)}</h3><h4>ignored?</h4>
      <summary> Which fee? </summary><summary>Who pays&#63;</summary>
      <script>"<h1>Fake heading?</h1>"</script><script type="application/ld+json">not JSON</script>
      <script type="application/ld+json">{"@graph":[{"@type":"FAQPage","mainEntity":[{"@id":"#faq"}]},
      {"@id":"#faq","@type":"Question","name":"Rent &amp; deposits?","acceptedAnswer":{"text":"secret answer"}},
      {"@type":"Question","name":"Outside the FAQ?"}]}</script>`);
  });
  assert.deepEqual(f.state().sources[0], { ...source('article'), fetchedAt: null, title: null, error: null, headings: [], questions: [] });
  const [row] = (await f.check()).sources;
  assert.deepEqual(row.headings, [{ level: 1, text: 'Rental fees' }, { level: 2, text: 'Which fee?' }, { level: 3, text: 'a'.repeat(200) }]);
  assert.deepEqual(row.questions, ['Which fee?', 'Who pays?', 'Rent & deposits?']);
  assert.equal(row.title, 'Rent & fees');
  failing = true; f.advance(day);
  assert.deepEqual((await f.check()).sources, [{ ...row, error: 'upstream_error' }]);
  const stored = f.db.prepare('SELECT * FROM competitor_pages').get();
  assert.equal(stored.error_at, new Date(initial + day).toISOString());
  assert.doesNotMatch(JSON.stringify(stored), /secret|private|Outside|Fake heading/i);
  failing = false; assert.equal((await f.check()).sources[0].error, null);
});

test('robots rules apply per agent, to query strings and redirect targets, with one read per origin per run', async t => {
  const hits = [];
  const f = fixture(t, ['private/permit', 'private/other', 'private/permit?hide=1', 'elsewhere', 'go'], async (url, options) => {
    assert.match(options.headers['User-Agent'], /FeeStateBot/);
    assert.doesNotMatch(options.headers['User-Agent'], /@/); assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'manual'); assert.ok(options.signal);
    hits.push(url);
    if (url === 'https://news.example/robots.txt') return new Response(`User-agent: *
Disallow: /private
Allow: /private/permit
User-agent: Unrelated
Disallow: /
User-agent: FeeStateBot
Disallow: /*?hide=*$
User-agent: *
Disallow: /unused`);
    if (url.endsWith('go') || url.endsWith('elsewhere')) return redirect('https://other.example/private');
    if (url === 'https://other.example/robots.txt') return new Response('User-agent: *\nDisallow: /');
    return html('<h1>Allowed</h1>');
  });
  for (let i = 0; i < 2; i++) {
    hits.length = 0;
    assert.deepEqual((await f.check()).sources.map(s => s.error), [null, ...Array(4).fill('robots_disallowed')]);
    assert.deepEqual(hits.sort(), ['https://news.example/elsewhere', 'https://news.example/go',
      'https://news.example/private/permit', 'https://news.example/robots.txt', 'https://other.example/robots.txt']);
  }
});

test('concurrent sources share robots and a slow page times out 20 seconds after robots started', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(AbortSignal, 'timeout', ms => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), ms);
    return controller.signal;
  });
  const robots = Promise.withResolvers(), hits = [];
  let slowSignal;
  const f = fixture(t, ['slow', 'fast'], async (raw, { signal }) => {
    const path = new URL(raw).pathname;
    hits.push(path);
    if (path === '/robots.txt') return robots.promise;
    if (path === '/fast') return html('<title>Fast</title>');
    slowSignal = signal;
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
  });
  const check = f.check();
  assert.deepEqual(hits, ['/robots.txt']);
  t.mock.timers.tick(12000);
  robots.resolve(new Response(''));
  await nextTurn();
  assert.deepEqual(hits.sort(), ['/fast', '/robots.txt', '/slow']);
  assert.equal(f.state().sources[1].title, 'Fast');
  t.mock.timers.tick(7999);
  assert.equal(slowSignal.aborted, false);
  t.mock.timers.tick(1);
  assert.equal(slowSignal.aborted, true);
  const [slow, fast] = (await check).sources;
  assert.equal(slow.error, 'upstream_error');
  assert.equal(fast.error, null);
  assert.equal(fast.title, 'Fast');
});

test('enforces HTML, byte limits (including streams), redirect and outline limits', async t => {
  const ids = ['pdf', 'length', 'chunked', 'loop', 'hop0', 'outline'];
  const hits = [];
  const f = fixture(t, ids, async raw => {
    const path = new URL(raw).pathname;
    hits.push(path);
    if (path === '/robots.txt') return new Response('');
    if (path === '/pdf') return new Response('pdf', { headers: { 'Content-Type': 'application/pdf' } });
    if (path === '/length') return new Response('tiny', { headers: { 'Content-Type': 'text/html', 'Content-Length': 2 * 1024 * 1024 + 1 } });
    if (path === '/chunked') return html(new Uint8Array(2 * 1024 * 1024 + 1));
    if (path === '/loop') return redirect('/loop');
    if (/^\/hop[012]$/.test(path)) return redirect('/hop' + (Number(path.at(-1)) + 1));
    if (path === '/hop3') return html('<title>Three hops</title>');
    return html(Array.from({ length: 230 }, (_, i) => '<h3>Question ' + i + '?</h3>').join(''));
  });
  const { sources } = await f.check();
  assert.deepEqual(sources.map(s => s.error), ['not_html', 'too_large', 'too_large', 'upstream_error', null, null]);
  assert.equal(hits.filter(p => p === '/loop').length, 4);
  assert.equal(sources[4].title, 'Three hops');
  assert.equal(sources[5].headings.length, 200); assert.equal(sources[5].questions.length, 100);
});

test('startup check runs after a minute, then checks due pages daily until closed', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let pages = 0;
  const f = fixture(t, ['one'], async url => {
    if (url.endsWith('/robots.txt')) return new Response('');
    pages++; return pages === 2 ? new Response(null, { status: 503 }) : html('<title>OK</title>');
  });
  async function tick(days) {
    for (let i = 0; i < days; i++) { f.advance(day); t.mock.timers.tick(day); await nextTurn(); }
  }
  f.advance(59999); t.mock.timers.tick(59999); await nextTurn(); assert.equal(pages, 0);
  f.advance(1); t.mock.timers.tick(1); await nextTurn(); assert.equal(pages, 1);
  await tick(6); assert.equal(pages, 1);
  await tick(1); assert.equal(pages, 2); assert.equal(f.state().sources[0].error, 'upstream_error');
  await tick(6); assert.equal(pages, 2);
  await tick(1); assert.equal(pages, 3);
  await f.check(); assert.equal(pages, 4);
  f.close(); await tick(8); assert.equal(pages, 4);
});

test('closing before the startup check skips the initial and daily fetches', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const http = t.mock.fn(() => new Response(''));
  const f = fixture(t, ['one'], http);
  f.close();
  t.mock.timers.tick(60000); await nextTurn();
  t.mock.timers.tick(day); await nextTurn();
  assert.equal(http.mock.callCount(), 0);
});

test('competitor admin routes serialize manual runs, log the write, and expose the same outline', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'feestate-competitors-api-'));
  const entered = Promise.withResolvers(), release = Promise.withResolvers();
  const logs = t.mock.method(console, 'info', () => {});
  const app = createApp({ dataDir: dir, env: { CF_ACCESS_TEAM_DOMAIN: 'example.com', CF_ACCESS_AUD: 'test' },
    accessVerifier: async () => ({ email: 'owner@example.com' }), clock: () => initial,
    fetchSource: async url => {
      entered.resolve(); await release.promise;
      return url.endsWith('/robots.txt') ? new Response('') : html('<title>Headline</title>');
    },
  });
  t.after(async () => { release.resolve(); await app.close(); rmSync(dir, { recursive: true, force: true }); });
  const check = () => callApi(app.server, '/api/admin/competitors/check', 'POST');
  const pending = check(); await entered.promise;
  const busy = await check(); assert.equal(busy.status, 409); assert.equal(busy.body.error, 'busy');
  release.resolve(); const result = await pending; assert.equal(result.status, 200);
  assert.deepEqual((await callApi(app.server, '/api/admin/competitors')).body, result.body);
  assert.equal(result.body.sources.every(s => s.title === 'Headline'), true);
  assert.equal(logs.mock.calls.length, 1); assert.equal(logs.mock.calls[0].arguments[1], 'competitors check');
});

test('owners can add normalized sources in insertion order, validate limits, check outlines and delete only added pages', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'feestate-competitor-sources-'));
  const requests = [], logs = t.mock.method(console, 'info', () => {});
  const app = createApp({ dataDir: dir, env: { PUBLIC_SITE_URL: 'https://www.owner.test', CF_ACCESS_TEAM_DOMAIN: 'team.test', CF_ACCESS_AUD: 'test' },
    accessVerifier: async token => token && { email: 'owner@test.example' }, clock: () => initial,
    http: url => { requests.push(url); return url.endsWith('/robots.txt') ? new Response('') : html('<h1>Outline</h1>'); } });
  t.after(async () => { await app.close(); rmSync(dir, { recursive: true, force: true }); });
  const call = (path, method, data, auth = true) => callApi(app.server, '/api/admin/competitors' + path, method, data,
    auth ? { 'cf-access-jwt-assertion': 'test' } : {});
  const add = input => call('/sources', 'POST', input);
  const del = id => call('/sources/' + id, 'DELETE');
  const fixed = (await call('')).body.sources;
  assert.ok(fixed.length && fixed.every(s => s.added === false));
  assert.equal((await call('/sources', 'POST', { url: 'https://news.test/a' }, false)).status, 401);
  assert.equal((await call('/sources/unknown', 'DELETE', undefined, false)).status, 401);
  const first = await add({ url: 'https://NEWS.test:443/a?UTM_source=foo&id=42&utm_track=1#x', label: '  private owner label  ' });
  assert.equal(first.status, 200);
  const a = first.body.sources.at(-1);
  const normalized = 'https://news.test/a?id=42';
  const id = 'added-' + createHash('sha256').update(normalized).digest('hex').slice(0,10);
  assert.deepEqual(a, { id, url: normalized, label: 'private owner label', added: true, fetchedAt: null, title: null,
    error: null, headings: [], questions: [] });
  assert.deepEqual(first.body.sources.slice(0,-1), fixed);
  const second = await add({ url: 'http://article.test/path?x=1' });
  assert.equal(second.body.sources.at(-1).label, 'article.test/path');
  assert.equal(second.body.sources.at(-2).id, id);
  assert.deepEqual((await call('')).body, second.body);
  assert.deepEqual(requests, []);
  for (const input of [{}, { url: 7 }, { url: '//article.test' }, { url: 'bad' }, { url: 'file:///test' },
    { url: 'https://u@news.test/' }, { url: 'http://u:p@news.test/' }, { url: 'https://owner.test/' }, { url: 'http://www.owner.test/a' },
    { url: 'https://news.test/' + 'p'.repeat(490), label: 'short' }, { url: fixed[0].url + '?utm_source=x#x' },
    { url: normalized + '&utm_source=another#y' },
    ...[null, 3, '', '  ', 'a'.repeat(121)].map(label => ({ url: 'https://news.test/valid', label }))]) {
    const res = await add(input);
    assert.equal(res.status, 400); assert.equal(res.body.error, 'bad_request');
  }
  assert.equal((await del(fixed[0].id)).status, 400);
  assert.equal((await del('missing')).status, 404);
  const checked = (await call('/check', 'POST')).body.sources;
  assert.deepEqual(checked.at(-2).headings, [{ level: 1, text: 'Outline' }]);
  assert.ok(requests.includes(normalized));
  const deleted = await del(id);
  assert.equal(deleted.status, 200);
  assert.deepEqual(deleted.body.sources, checked.filter(s => s.id !== id));
  assert.equal(app.db.prepare('SELECT * FROM competitor_pages WHERE id=?').get(id), undefined);
  assert.equal((await del(id)).status, 404);
  assert.equal((await add({ url: normalized })).body.sources.at(-1).fetchedAt, null);
  for (let i = 2; i < 40; i++) assert.equal((await add({ url: 'https://new.test/' + i })).status, 200);
  assert.equal((await add({ url: 'https://new.test/overflow' })).status, 400);
  assert.ok(!(JSON.stringify(logs.mock.calls).includes('private owner label')));
  assert.deepEqual(logs.mock.calls.slice(0,4).map(c => c.arguments[1]),
    ['competitors add ' + normalized, 'competitors add http://article.test/path?x=1', 'competitors check', 'competitors delete ' + normalized]);
});

test('deleting and re-adding a source during a fetch discards the old outline; the new row is due at once', async t => {
  const entered = Promise.withResolvers(), release = Promise.withResolvers();
  let version = 'Stale';
  const f = fixture(t, [], async url => {
    if (url.endsWith('/robots.txt')) return new Response('');
    entered.resolve(); await release.promise;
    return html('<title>' + version + '</title>');
  });
  const input = { url: 'https://new.test/article' };
  f.add(input);
  const job = f.check(true); await entered.promise;
  f.remove(f.state().sources[0].id); f.add(input);
  release.resolve(); await job;
  assert.equal(f.state().sources[0].fetchedAt, null);
  version = 'Fresh'; assert.equal((await f.check(true)).sources[0].title, 'Fresh');
});
