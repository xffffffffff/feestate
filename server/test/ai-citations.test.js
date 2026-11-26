import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { openStore } from '../src/storage.js';
import { createAiCitations } from '../src/ai-citations.js';
import { aiQuestions } from '../src/ai-questions.js';
import { createApp } from '../src/app.js';
import { callApi } from './http.js';

const hour = 3600000, week = 7 * 24 * hour;
const initial = Date.parse('2026-11-26T14:00:00Z');
const iso = time => new Date(time).toISOString();
const siteUrl = new URL('https://www.owner.test');
const env = { PERPLEXITY_API_KEY: randomUUID() };
const sonar = () => Response.json({ choices: [{ message: { content: 'private answer' } }] });
function store(t) {
  const dir = mkdtempSync(join(tmpdir(), 'feestate-ai-runs-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function fixture(t, options = {}, seed = () => {}) {
  const db = openStore(store(t));
  let now = initial;
  seed(db);
  const service = createAiCitations({ db, env, siteUrl, clock: () => now, http: sonar, wait: async () => {}, ...options });
  t.after(() => { service.close(); db.close(); });
  return { ...service, db, advance: ms => { now += ms; } };
}
const run = (db, status, started) => db.prepare(
  "INSERT INTO ai_runs(started_at,status,trigger,total) VALUES (?,?,'schedule',?) RETURNING id").get(iso(started), status, aiQuestions.length).id;
const seedAnswer = (db, runId, citations) => db.prepare(`INSERT INTO ai_answers(run_id,question_id,question,engine,asked_at,text,citations)
  VALUES (?,'old','Old wording','perplexity',?,'private answer',?) RETURNING id`).get(runId, iso(initial), JSON.stringify(citations)).id;

test('AI questions have unique valid ids, question text and optional Illinois target paths', () => {
  assert.equal(new Set(aiQuestions.map(q => q.id)).size, aiQuestions.length);
  for (const { id, text, target } of aiQuestions) {
    assert.match(id, /^[a-z0-9-]{1,40}$/);
    assert.ok(text.endsWith('?'), id);
    assert.ok(target === null || (target.startsWith('/il/') && target.endsWith('/')), id);
  }
});

test('all engines start together, ask the fixed questions serially, and retain only answer metadata in history', async t => {
  const release = Promise.withResolvers(), calls = new Map(), delays = [];
  const engineCount = 3;
  const total = engineCount * aiQuestions.length;
  const f = fixture(t, { env: { ...env, OPENAI_API_KEY: randomUUID(), GEMINI_API_KEY: randomUUID(), AI_CITATIONS_OPENAI_MODEL: 'custom-model' },
    wait: async (ms, _, { signal }) => { assert.equal(signal.aborted, false); delays.push(ms); },
    http: async (url, init) => {
      const host = new URL(url).host, body = JSON.parse(init.body);
      if (!calls.has(host)) calls.set(host, []);
      const questions = calls.get(host);
      questions.push(body.input ?? body.messages?.[0].content ?? body.contents?.[0].parts[0].text);
      if (questions.length === 1) await release.promise;
      if (host === 'api.openai.com') {
        assert.equal(body.model, 'custom-model');
        return Response.json({ output: [{ type: 'message', content: [{ type: 'output_text', text: 'named FeeState' }] }] });
      }
      if (host === 'api.perplexity.ai') return sonar();
      return Response.json({ candidates: [{ content: { parts: [{ text: 'gemini answer' }] } }] });
    } });
  const started = f.start();
  assert.deepEqual(started.running, { id: 1, startedAt: iso(initial), trigger: 'manual', done: 0, total });
  assert.deepEqual([...calls.values()], Array.from({ length: engineCount }, () => [aiQuestions[0].text]));
  assert.deepEqual(f.state().runs, []);
  assert.deepEqual(f.start(), { error: 'busy' });
  release.resolve();
  await nextTurn();
  const state = f.state();
  assert.equal(state.running, null);
  assert.equal(state.runs[0].status, 'done');
  assert.deepEqual(state.engines.find(e => e.id === 'openai'), { id: 'openai', configured: true, model: 'custom-model' });
  assert.equal(state.nextDueAt, iso(initial + week));
  assert.deepEqual(state.questions, aiQuestions);
  assert.equal(state.questions.find(q => q.id === 'parking-fee').target, null);
  for (const texts of calls.values()) assert.deepEqual(texts, aiQuestions.map(q => q.text));
  assert.deepEqual(delays, Array(engineCount * (aiQuestions.length - 1)).fill(2000));
  const answers = state.runs[0].answers;
  assert.equal(answers.length, total);
  assert.ok(answers.every(a => !('text' in a)));
  assert.ok(answers.filter(a => a.engine === 'openai').every(a => a.model === 'custom-model' && a.named));
  assert.deepEqual(f.answer(answers[0].id), { ...answers[0], runId: 1, text: 'private answer' });
  f.advance(20 * hour - 1); assert.deepEqual(f.start(), { error: 'too_soon' });
  f.advance(1); assert.equal(f.start().running.id, 2);
  await nextTurn();
});

test('startup preserves partial answers, excludes interrupted starts from due dates and checks weekly eligibility hourly', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let partial;
  const f = fixture(t, {}, db => {
    const id = run(db, 'running', initial - 1);
    partial = seedAnswer(db, id, []);
  });
  assert.equal(f.state().nextDueAt, iso(initial));
  assert.deepEqual(f.state().runs.map(r => [r.status, r.finishedAt]), [['interrupted', null]]);
  assert.equal(f.answer(partial).question, 'Old wording');
  async function tick(ms) { f.advance(ms); t.mock.timers.tick(ms); await nextTurn(); }
  await tick(299999); assert.equal(f.state().runs.length, 1);
  await tick(1); assert.equal(f.state().runs[0].trigger, 'schedule');
  await tick(week - hour); assert.equal(f.state().runs.length, 2);
  await tick(hour - 1); assert.equal(f.state().runs.length, 2);
  await tick(1); assert.equal(f.state().runs.length, 3);
  f.close(); await tick(week); assert.equal(f.state().runs.length, 3);
});

test('a manual run and the scheduled check share the lock; closing during a paid request aborts without late writes', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const release = Promise.withResolvers();
  let captured;
  const f = fixture(t, { http: (_url, { signal }) => { captured = signal; return release.promise; } });
  f.start();
  t.mock.timers.tick(300000); await nextTurn();
  assert.equal(f.db.prepare('SELECT count(*) n FROM ai_runs').get().n, 1);
  f.close();
  assert.equal(captured.aborted, true);
  release.resolve(sonar());
  await nextTurn();
  assert.deepEqual(f.state().runs.map(r => [r.status, r.answers.length]), [['interrupted', 0]]);
  t.mock.timers.tick(week); await nextTurn();
  assert.equal(f.state().runs.length, 1);
});

test('retains 26 runs with cascade; orphan pages are pruned and the report contains only pages cited by its eight runs', async t => {
  const page = name => ({ url: 'https://' + name + '.test/', domain: name + '.test', title: null });
  const old = page('discard'), kept = page('older'), recent = page('latest');
  const f = fixture(t, {}, db => {
    for (const p of [old, kept, recent]) db.prepare('INSERT INTO ai_cited_pages(url,mentions,links) VALUES (?,NULL,0)').run(p.url);
    for (let i = 0; i < 26; i++) {
      const id = run(db, i % 2 ? 'interrupted' : 'done', initial - (30 - i) * week);
      seedAnswer(db, id, i === 0 ? [old, recent] : i === 1 ? [kept] : i === 25 ? [recent] : []);
    }
  });
  f.start(); await nextTurn();
  assert.deepEqual({ ...f.db.prepare('SELECT count(*) n,min(id) first,max(id) last FROM ai_runs').get() }, { n: 26, first: 2, last: 27 });
  assert.equal(f.answer(1), null);
  assert.deepEqual(f.db.prepare('SELECT url FROM ai_cited_pages ORDER BY url').all().map(r => r.url), [recent.url, kept.url]);
  const state = f.state();
  assert.deepEqual(state.runs.map(r => r.id), [27,26,25,24,23,22,21,20]);
  assert.deepEqual(state.pages, [{ url: recent.url, checkedAt: null, mentions: null, links: false, error: null }]);
});

test('authenticated routes return 202 immediately, 409 reasons, answer detail and sanitized write logs', async t => {
  const log = t.mock.method(console, 'info', () => {}), release = Promise.withResolvers();
  const app = createApp({ dataDir: store(t), env: { ...env, CF_ACCESS_AUD: 'test', CF_ACCESS_TEAM_DOMAIN: 'team.test' },
    http: () => release.promise, clock: () => initial, accessVerifier: async token => token ? { email: 'owner@test.example' } : null });
  t.after(() => app.close());
  const path = '/api/admin/ai-citations', call = (suffix = '', method = 'GET', auth = true) =>
    callApi(app.server, path + suffix, method, undefined, auth ? { 'cf-access-jwt-assertion': 'test' } : {});
  const latest = run(app.db, 'done', initial - hour), id = seedAnswer(app.db, latest, []);
  for (const [suffix, method] of [['', 'GET'], ['/run', 'POST'], ['/answers/' + id, 'GET']])
    assert.equal((await call(suffix, method, false)).status, 401);
  const early = await call('/run', 'POST'); assert.equal(early.status, 409); assert.equal(early.body.error, 'too_soon');
  const state = (await call()).body;
  const summary = state.runs[0].answers[0];
  assert.deepEqual((await call('/answers/' + id)).body, { ...summary, text: 'private answer', runId: latest });
  for (const arg of ['0', '-1', 'NaN', '9999999999999999999999', '3']) assert.equal((await call('/answers/' + arg)).body.error, 'not_found');
  assert.ok(!JSON.stringify(state).includes(env.PERPLEXITY_API_KEY));
  assert.ok(!('text' in summary));
  app.db.prepare("UPDATE ai_runs SET status='interrupted'").run();
  const started = await call('/run', 'POST');
  assert.equal(started.status, 202);
  assert.deepEqual((await call()).body.running, started.body.running);
  const busy = await call('/run', 'POST'); assert.equal(busy.status, 409); assert.equal(busy.body.error, 'busy');
  release.resolve(sonar()); await nextTurn();
  assert.equal((await call()).body.running.done, 1);
  assert.deepEqual(log.mock.calls.map(c => c.arguments), [['admin write', 'ai citations run', 'owner@test.example', iso(initial)]]);
});

test('unconfigured engines perform no work across startup, hourly checks and a manual request', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const http = t.mock.fn(sonar);
  const f = fixture(t, { env: { GEMINI_API_KEY: '  ', AI_CITATIONS_GEMINI_MODEL: 'override' }, http });
  assert.equal(f.start().error, 'not_configured');
  t.mock.timers.tick(300000); await nextTurn();
  t.mock.timers.tick(week); await nextTurn();
  const state = f.state();
  assert.equal(state.nextDueAt, null); assert.equal(state.running, null); assert.deepEqual(state.runs, []);
  assert.deepEqual(state.engines.map(e => [e.id, e.configured, e.model]), [
    ['perplexity', false, 'sonar'], ['openai', false, 'gpt-6-luna'], ['gemini', false, 'override']]);
  assert.equal(http.mock.callCount(), 0);
  const app = createApp({ dataDir: store(t), env: { CF_ACCESS_AUD: 'test', CF_ACCESS_TEAM_DOMAIN: 'team.test' },
    accessVerifier: async () => ({ email: 'owner@test.example' }), http });
  t.after(() => app.close());
  const result = await callApi(app.server, '/api/admin/ai-citations/run', 'POST');
  assert.equal(result.status, 409); assert.equal(result.body.error, 'not_configured');
  assert.equal(http.mock.callCount(), 0);
});

test('an invalid OpenAI base logs once at startup and only the other configured engines receive questions', async t => {
  const log = t.mock.method(console, 'error', () => {});
  for (const base of ['http://relay.example/v1', 'https://relay.example/v1?secret', 'https://relay.example/v1?',
    'https://relay.example/v1#secret', 'https://relay.example/v1#', 'https://user:pass@relay.example/v1',
    'not a URL', 'https:relay.example/v1']) {
    const before = log.mock.callCount();
    const gemini = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent';
    const http = t.mock.fn(url => url === gemini
      ? Response.json({ candidates: [{ content: { parts: [{ text: 'answer' }] } }] }) : sonar());
    const f = fixture(t, { http, env: { ...env, OPENAI_API_KEY: randomUUID(), GEMINI_API_KEY: randomUUID(),
      AI_CITATIONS_OPENAI_BASE_URL: base } });
    assert.deepEqual(log.mock.calls.slice(before).map(c => c.arguments), [['ai citations invalid AI_CITATIONS_OPENAI_BASE_URL']]);
    assert.deepEqual(f.state().engines.map(e => [e.id, e.configured]), [['perplexity', true], ['openai', false], ['gemini', true]]);
    assert.equal(f.start().running.total, aiQuestions.length * 2);
    await nextTurn();
    assert.equal(f.state().runs[0].status, 'done');
    assert.deepEqual(new Set(http.mock.calls.map(c => c.arguments[0])), new Set(['https://api.perplexity.ai/v1/sonar', gemini]));
    assert.equal(log.mock.callCount(), before + 1);
  }
});

test('closing during retry backoff cancels the delay and prevents a second paid attempt', async t => {
  const log = t.mock.method(console, 'error', () => {});
  const http = t.mock.fn(() => new Response(null, { status: 429 }));
  const waiting = Promise.withResolvers();
  const f = fixture(t, { http, wait: (ms, _, { signal }) => {
    waiting.resolve({ ms, signal });
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
  } });
  f.start();
  const { ms, signal } = await waiting.promise;
  assert.equal(ms, 10000);
  f.close(); await nextTurn();
  assert.equal(signal.aborted, true); assert.equal(http.mock.callCount(), 1);
  assert.equal(f.state().runs[0].status, 'interrupted'); assert.deepEqual(f.state().runs[0].answers, []);
  assert.equal(log.mock.callCount(), 0);
});
