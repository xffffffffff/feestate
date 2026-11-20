import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app.js';
import { callApi } from './http.js';

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'feestate-ideas-'));
  let now = Date.parse('2026-11-20T00:00:00Z');
  const app = createApp({ dataDir: dir, clock: () => now,
    env: { CF_ACCESS_AUD: 'aud', CF_ACCESS_TEAM_DOMAIN: 'test.cloudflareaccess.com' },
    http: async () => { throw new Error('Unexpected external fetch'); },
    accessVerifier: async token => token ? { email: 'owner@example.com' } : null,
  });
  t.after(async () => { await app.close(); rmSync(dir, { recursive: true, force: true }); });
  return { db: app.db, tick: () => { now++; }, call: (route, method, data, auth = true) =>
    callApi(app.server, '/api/admin/' + route, method, data, auth ? { 'Cf-Access-Jwt-Assertion': 'test' } : {}) };
}

test('idea routes decode once, upsert, validate and limit audit logs to key and status', async t => {
  const { call, tick, db } = fixture(t), log = t.mock.method(console, 'info', () => {});
  const key = 'faq:/il/application-fee/:a1b2c3d4';
  const route = 'ideas/' + encodeURIComponent(key);
  const note = 'private owner note';
  assert.deepEqual((await call('ideas')).body, { decisions: [] });
  assert.equal((await call(route, 'PUT', { status: 'planned', note }, false)).status, 401);
  const plan = await call(route, 'PUT', { status: 'planned', note });
  assert.equal(plan.status, 200);
  assert.deepEqual(plan.body.decision, { key, status: 'planned', note, updatedAt: '2026-11-20T00:00:00.000Z' });
  tick(); await call('ideas/fee%3Apet-fee', 'PUT', { status: 'later' });
  tick(); const done = await call(route, 'PUT', { status: 'done' });
  const list = (await call('ideas')).body.decisions;
  assert.equal(list.length, 2); assert.deepEqual(list[0], done.body.decision); assert.equal(list[0].note, '');
  assert.deepEqual(log.mock.calls.map(c => c.arguments[1]), ['idea ' + key + ' planned', 'idea fee:pet-fee later', 'idea ' + key + ' done']);
  assert.doesNotMatch(JSON.stringify(log.mock.calls), /private owner note/);
  for (const suffix of ['', 'UPPER', '%', '%25', 'x'.repeat(161), 'fee%253Apet', '%0A']) {
    assert.equal((await call('ideas/' + suffix, 'PUT', { status: 'planned' })).status, 400, suffix);
  }
  for (const input of [{}, { status: 'new' }, { status: 'planned', note: null }, { status: 'done', note: 'a'.repeat(1001) }]) {
    assert.equal((await call(route, 'PUT', input)).status, 400);
  }
  assert.equal((await call('ideas/%2E%2E', 'PUT', { status: 'rejected' })).body.decision.key, '..');
  const bulk = db.prepare("INSERT INTO idea_decisions VALUES (?, 'done', '', ?)");
  for (let i = 0; i < 2001; i++) bulk.run('key-' + i, '2026-01-01');
  assert.equal((await call('ideas')).body.decisions.length, 2000);
});

test('unconfigured sources and keyword validation work through the authenticated endpoints', async t => {
  const { call } = fixture(t);
  const report = await call('search');
  assert.deepEqual(report.body, { range: '28d', fetchedAt: '2026-11-20T00:00:00.000Z', google: { configured: false }, bing: { configured: false } });
  for (const keywords of [null, 'term', [], Array(51).fill('term'), [null], ['a'], ['-fee'], ['a'.repeat(81)], ['a\nfee'], ['rent&fee']]) {
    assert.equal((await call('keywords', 'POST', { keywords })).status, 400);
  }
  assert.deepEqual((await call('keywords', 'POST', { keywords: [" A §-fee/2.5' "] })).body, { configured: false });
  for (const [path, method, data] of [['search'], ['keywords', 'POST', { keywords: ['fee'] }], ['competitors'], ['competitors/check', 'POST'], ['ideas']]) {
    assert.equal((await call(path, method, data, false)).status, 401);
  }
});
