import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { openStore } from '../src/storage.js';
import { createCitedPages } from '../src/ai-cited-pages.js';
import { createAiCitations } from '../src/ai-citations.js';
import { aiQuestions } from '../src/ai-questions.js';
import { createPageReader } from '../src/page-fetch.js';

const origin = 'https://news.test', siteUrl = new URL('https://www.owner.test/');
const day = 86400000, initial = Date.parse('2026-11-26T14:00:00Z');
const html = text => new Response(text, { headers: { 'Content-Type': 'text/html' } });
function fixture(t, http) {
  const dir = mkdtempSync(join(tmpdir(), 'feestate-ai-pages-')), db = openStore(dir);
  let now = initial;
  const check = createCitedPages({ db, siteUrl, http, clock: () => now });
  t.after(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });
  function run(urls) {
    const { id } = db.prepare("INSERT INTO ai_runs(started_at,status,trigger,total) VALUES (?,'done','manual',?) RETURNING id")
      .get(new Date(now).toISOString(), aiQuestions.length);
    for (let i = 0; i < urls.length; i += 30) {
      const citations = urls.slice(i, i + 30).map(url => ({ url, title: null, domain: url ? new URL(url).host.replace(/^www\./, '') : 'missing.test' }));
      db.prepare("INSERT INTO ai_answers(run_id,question_id,question,engine,asked_at,citations) VALUES (?,'q','Q','gemini',?,?)")
        .run(id, new Date(now).toISOString(), JSON.stringify(citations));
    }
    return check(id, new AbortController().signal);
  }
  return { run, db, advance: ms => { now += ms; }, page: path => db.prepare('SELECT * FROM ai_cited_pages WHERE url=?').get(origin + path) };
}

test('cited URL checks skip own hosts, deduplicate, enforce robots on redirects and inspect visible text and actual anchor hrefs', async t => {
  const calls = [];
  const f = fixture(t, (url, init) => {
    calls.push(url);
    assert.equal(init.headers['User-Agent'], 'FeeStateBot (https://feestate.com)');
    assert.equal(init.credentials, 'omit'); assert.equal(init.redirect, 'manual');
    if (url.endsWith('/robots.txt')) return new Response('User-agent: *\nDisallow: /blocked\nUser-agent: FeeStateBot\nDisallow: /bot$');
    if (url.endsWith('/redirect')) return new Response(null, { status: 301, headers: { location: 'https://elsewhere.test/bot' } });
    if (url.endsWith('/self')) return new Response(null, { status: 302, headers: { location: siteUrl.href } });
    if (url.endsWith('/mentions')) return html('<p>FEE<span>Sta&#116;e</span></p><link href="https://owner.test">');
    if (url.endsWith('/links')) return html('<A data-note="href=irrelevant" HrEf=//OwNeR.teSt/a>vendor</A>');
    if (url.endsWith('/base')) return html('<base href="https://www.owner.test/articles/"><a href="next">article</a>');
    if (url.endsWith('/hidden')) return html(`<!-- Feestate <a href="https://owner.test"> -->
      <script>Feestate <a href='https://owner.test/'></script><style>/* FeeState */</style>
      <a title=" href='https://owner.test' " data-href="https://owner.test" href="https://owner.test.evil.test">brand</a>`);
    return html('<p>FEEstate</p><a href="https://www.owner.test/il/">Read</a>');
  });
  const paths = ['/both', '/both', '/mentions', '/links', '/base', '/hidden', '/blocked', '/bot', '/redirect', '/self'];
  await f.run([...paths.map(p => origin + p), null, siteUrl.href, 'http://owner.test/il/']);
  for (const [p, mentions, links] of [['/both',1,1], ['/mentions',1,0], ['/links',0,1], ['/base',0,1], ['/hidden',0,0]]) {
    assert.deepEqual({ ...f.page(p) }, { url: origin + p, checked_at: new Date(initial).toISOString(), mentions, links, error: null, error_at: null });
  }
  for (const p of ['/blocked', '/bot', '/redirect']) assert.equal(f.page(p).error, 'robots_disallowed');
  assert.equal(f.page('/self').error, 'upstream_error');
  assert.deepEqual(calls.sort(), [...['/robots.txt','/both','/mentions','/links','/base','/hidden','/redirect','/self']
    .map(p => origin + p), 'https://elsewhere.test/robots.txt'].sort());
});

test('checks are due after seven days from a success or a failure, and errors retain last good values', async t => {
  let response = () => html('<p>FeeState</p>');
  const calls = [];
  const f = fixture(t, url => { calls.push(url); return url.endsWith('/robots.txt') ? new Response('') : response(); });
  const target = origin + '/article';
  await f.run([target]);
  const baseline = f.page('/article');
  for (const [get, code] of [[() => new Response('pdf'), 'not_html'], [() => html('x'.repeat(2 * 1024 * 1024 + 1)), 'too_large'],
    [() => { throw new Error('offline'); }, 'upstream_error']]) {
    response = get;
    calls.length = 0;
    f.advance(7 * day - 1); await f.run([target]); assert.deepEqual(calls, []);
    f.advance(1); await f.run([target]); assert.deepEqual(calls, [origin + '/robots.txt', target]);
    const row = f.page('/article');
    assert.equal(row.mentions, baseline.mentions); assert.equal(row.links, baseline.links);
    assert.equal(row.checked_at, baseline.checked_at); assert.equal(row.error, code); assert.ok(row.error_at > row.checked_at);
  }
  response = () => html('<a href="https://owner.test">owner</a>');
  f.advance(7 * day); await f.run([target]);
  const latest = f.page('/article');
  assert.deepEqual([latest.mentions, latest.links, latest.error, latest.error_at], [0,1,null,null]);
});

test('at most 200 distinct due URLs per run with four concurrent page requests', async t => {
  const release = Promise.withResolvers(), seen = new Set();
  let active = 0, peak = 0;
  const f = fixture(t, async url => {
    if (url.endsWith('robots.txt')) return new Response('');
    active++; peak = Math.max(peak, active);
    seen.add(url);
    await release.promise; active--; return html('<p>article</p>');
  });
  const urls = Array.from({ length: 202 }, (_, i) => origin + '/' + i);
  const job = f.run(urls); await nextTurn();
  assert.equal(seen.size, 4); release.resolve(); await job;
  assert.equal(peak, 4); assert.equal(seen.size, 200);
  await f.run(urls); assert.equal(seen.size, 202);
});

test('shared default page transport rejects non-public literal addresses before opening a connection', async t => {
  const get = t.mock.method(http, 'get', () => { throw new Error('Unexpected socket'); });
  const read = createPageReader();
  for (const host of ['127.0.0.1', '10.0.0.1', '[::1]', '[::ffff:127.0.0.1]']) {
    await assert.rejects(read('http://' + host + '/article', new AbortController().signal), /upstream_error/);
  }
  assert.equal(get.mock.callCount(), 0);
});

test('cited checks start after all answers, stay busy through page reads and abort on shutdown', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'feestate-ai-check-close-')), db = openStore(dir);
  const release = Promise.withResolvers(), entered = Promise.withResolvers();
  let count = 0;
  const f = createAiCitations({ db, siteUrl, clock: () => initial, wait: async () => {}, env: { PERPLEXITY_API_KEY: 'fixture' },
    http: async (url, { signal, method }) => {
      if (method === 'POST') {
        count++;
        return Response.json({ choices: [{ message: { content: 'answer' } }], citations: [origin + '/article'] });
      }
      assert.equal(count, aiQuestions.length);
      if (url.endsWith('/robots.txt')) return new Response('');
      entered.resolve(signal); return release.promise;
    } });
  t.after(() => { f.close(); db.close(); rmSync(dir, { recursive: true, force: true }); });
  f.start(); const signal = await entered.promise;
  assert.equal(f.state().running.done, aiQuestions.length); assert.equal(f.start().error, 'busy');
  f.close(); assert.equal(signal.aborted, true); release.resolve(html('late')); await nextTurn();
  assert.equal(f.state().runs[0].status, 'interrupted');
  assert.equal(f.state().runs[0].answers.length, aiQuestions.length);
  assert.deepEqual(f.state().pages, []);
});
