import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createApp } from '@site-kit/server';
import config from '../site.config.js';
import { callApi } from '../scripts/http.js';
import { rehearse } from '../scripts/rehearse.js';
import { createLegacyFixture, packBuyer, testSecret } from './fixtures/legacy-db.js';
import { readSettings } from './fixtures/legacy/settings.js';
import { openStore } from './fixtures/legacy/storage.js';

const noNetwork = async () => { throw new Error('Unexpected network request'); };
const adminHeaders = { 'CF-Access-JWT-Assertion': 'fixture-admin' };
const apiEnv = {
  LICENSE_SIGNING_SECRET: testSecret,
  STRIPE_SECRET_KEY: 'sk_test_fixture',
  CF_ACCESS_TEAM_DOMAIN: 'fixture.example.test',
  CF_ACCESS_AUD: 'fixture',
  BACKUP_KEEP: '0',
};

function directory(t) {
  const path = mkdtempSync(join(tmpdir(), 'feestate-test-'));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  return path;
}

function startApp(t, options = {}) {
  const app = createApp({
    config,
    dataDir: options.dataDir ?? directory(t),
    env: { ...apiEnv, ...options.env },
    accessVerifier: token => token === 'fixture-admin' ? { email: 'admin@example.test' } : null,
    http: noNetwork,
    fetchSource: noNetwork,
    ...options.dependencies,
  });
  t.after(() => app.close());
  return app;
}

test('FeeState configuration loads and the service token can read the hub manifest', async t => {
  const app = startApp(t, {
    env: { SITE_RELEASE: 'fixture-release', ADMIN_SERVICE_TOKENS: 'fixture-client', ADMIN_EMAILS: 'admin@example.test' },
    dependencies: { accessVerifier: token => token === 'fixture-service' ? { commonName: 'fixture-client' } : null },
  });
  const service = { 'CF-Access-JWT-Assertion': 'fixture-service' };
  const denied = await callApi(app.server, '/api/admin/manifest', 'GET', undefined, service);
  assert.equal(denied.status, 401);
  const result = await callApi(app.server, '/api/admin/manifest', 'GET', undefined, { ...service, 'X-Site-Kit-Actor': 'admin@example.test' });
  assert.equal(result.status, 200);
  const manifest = result.body;
  assert.deepEqual(manifest.site, { name: 'FeeState', url: 'https://feestate.com', currency: 'usd' });
  assert.equal(manifest.kit.server, '0.7.0');
  assert.equal(manifest.release, 'fixture-release');
  assert.equal(manifest.features.monitor, true);
  assert.equal(manifest.features.ops, true);
  assert.deepEqual(manifest.modules, []);
  assert.equal(manifest.console.locale, 'en-US');
  assert.equal(manifest.console.timeZone, 'America/Chicago');
  assert.equal(manifest.console.timeZoneLabel, 'Chicago time');
  assert.deepEqual(manifest.console.primaryAction, {
    event: 'check_started', label: 'start a check',
    advice: 'Make the way into the checker easier to find on this page.', skipPaths: ['/il/'],
  });
  assert.deepEqual(manifest.console.officialHosts, ['amlegal.com', 'municode.com', 'ecode360.com', 'codepublishing.com']);
  assert.equal(config.monitor.sources.length, 7);
  assert.equal(config.competitors.sources.length, 6);
  assert.equal(config.aiCitations.questions.length, 58);
  assert.equal(config.analytics.events.length, 10);
  assert.deepEqual(config.aiCitations.location, { country: 'US', region: 'Illinois' });
});

test('public config matches the old default shape with portfolioVisible under flags', async t => {
  const { server } = startApp(t, { env: { LINK_WAITLIST_URL: 'https://forms.example.test/waitlist' } });
  const result = await callApi(server, '/api/config');
  assert.equal(result.status, 200);
  assert.equal(result.headers.get('cache-control'), 'public, max-age=60');
  assert.deepEqual(result.body, {
    paymentsEnabled: true,
    restoreEnabled: false,
    paymentMethodConfiguration: null,
    products: [{ id: 'pack', name: 'Landlord Pack', currency: 'usd', amount: 3900, regularAmount: 3900, promo: null }],
    site: {
      flags: { portfolioVisible: false },
      banner: { enabled: false, text: '', tone: 'info', linkUrl: null, linkLabel: null, endsAt: null },
      links: { waitlist: 'https://forms.example.test/waitlist', alerts: null, feedback: null },
    },
  });
  const offSale = await callApi(server, '/api/checkout/intent', 'POST', { product: 'portfolio', email: packBuyer });
  assert.equal(offSale.status, 400);
  assert.equal(offSale.body.error, 'product_unavailable');
});

test('checkout uses the server prices, receipt text and FeeState statement suffix', async t => {
  const payments = [];
  const stripe = {
    paymentIntents: {
      async create(params, options) {
        payments.push({ params, options });
        return { id: `pi_fixture_${payments.length}`, client_secret: 'fixture-client-secret' };
      },
    },
  };
  const { server } = startApp(t, {
    env: { PRODUCTS_ON_SALE: 'pack,portfolio', STRIPE_PAYMENT_METHOD_CONFIGURATION: 'pmc_Fixture' },
    dependencies: { stripe },
  });
  for (const [product, amount, name] of [['pack', 3900, 'Landlord Pack'], ['portfolio', 9900, 'Portfolio']]) {
    const { status, body } = await callApi(server, '/api/checkout/intent', 'POST', { product, email: packBuyer, amount: 1 });
    assert.equal(status, 200);
    const { params, options } = payments.at(-1);
    assert.deepEqual(body, {
      orderId: body.orderId, product, amount, currency: 'usd', paymentIntentId: `pi_fixture_${payments.length}`, clientSecret: 'fixture-client-secret',
    });
    assert.equal(params.amount, amount);
    assert.equal(params.currency, 'usd');
    assert.equal(params.description, `FeeState ${name}`);
    assert.equal(params.statement_descriptor_suffix, 'FEESTATE');
    assert.equal(params.payment_method_configuration, 'pmc_Fixture');
    assert.equal(options.idempotencyKey, body.orderId);
  }
});

test('the legacy v3 fixture is adopted losslessly and opens in the legacy storage after rollback', async t => {
  const dataDir = directory(t);
  const source = createLegacyFixture(dataDir);
  const report = await rehearse(source, testSecret);
  assert.deepEqual(report.checks.filter(result => !result.ok), []);
  assert.deepEqual(report.tables.filter(table => !table.ok), []);
  assert.deepEqual(report.grants, { active: 2, accepted: 2, inactive: 8, refused: 8, failures: [] });
  const app = startApp(t, { dataDir });
  assert.equal(app.db.prepare('PRAGMA user_version').get().user_version, 3);
  assert.equal(app.db.prepare('SELECT count(*) AS n FROM admin_tokens').get().n, 0);
  await app.close();

  const legacy = openStore(dataDir);
  try {
    assert.equal(legacy.prepare('PRAGMA user_version').get().user_version, 3);
    assert.equal(legacy.prepare('SELECT count(*) AS n FROM orders').get().n, 10);
    const settings = readSettings(legacy);
    assert.equal(settings.portfolioVisible, true);
    assert.deepEqual(settings.prices, { pack: 5100, portfolio: 12500 });
    assert.equal(settings.promo.priceCents, 3400);
  } finally {
    legacy.close();
  }
});

test('rehearsal command reads committed WAL rows without changing the source files or printing private data', t => {
  const dataDir = directory(t);
  const source = createLegacyFixture(dataDir);
  const legacy = openStore(dataDir);
  try {
    legacy.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    legacy.prepare("INSERT INTO webhook_events VALUES ('evt_wal_fixture', '2026-12-09T12:00:00Z')").run();
    assert.ok(existsSync(source + '-wal'));
    assert.ok(existsSync(source + '-shm'));
    const cli = fileURLToPath(new URL('../scripts/rehearse.js', import.meta.url));
    const { status, stdout, stderr } = spawnSync(process.execPath, [cli, source], {
      env: { ...process.env, LICENSE_SIGNING_SECRET: testSecret },
      encoding: 'utf8',
    });
    assert.equal(status, 0, stdout + stderr);
    assert.match(stdout, /webhook_events\s+2 → 2\s+OK/);
    assert.match(stdout, /Original DB and sidecars SHA-256 unchanged/);
    assert.doesNotMatch(stdout + stderr, /@example\.test|pi_fixture|local-rehearsal|local-fixture-signing-secret/);
    const missingSecret = spawnSync(process.execPath, [cli, source], {
      env: { ...process.env, LICENSE_SIGNING_SECRET: '' },
      encoding: 'utf8',
    });
    assert.equal(missingSecret.status, 1);
    assert.match(missingSecret.stdout, /FAIL/);
  } finally {
    legacy.close();
  }
});

test('restore and law-monitor emails keep their FeeState subjects and links', async t => {
  const sent = [];
  const dataDir = directory(t);
  createLegacyFixture(dataDir);
  const { server } = startApp(t, {
    dataDir,
    env: { RESEND_API_KEY: 'fixture-mail', MAIL_FROM: 'FeeState <access@example.test>', MONITOR_ALERT_EMAIL: 'monitor@example.test' },
    dependencies: {
      mailer: { send: async message => sent.push(message) },
      fetchSource: async (url, options) => {
        assert.equal(options.headers['User-Agent'], 'FeeStateBot (https://feestate.com)');
        if (url.includes('chicityclerkelms')) return Response.json({ data: [] });
        if (url.includes('legistar.com')) return Response.json([]);
        return new Response('<p>New monitored text</p>');
      },
    },
  });
  const restore = await callApi(server, '/api/restore/request', 'POST', { email: packBuyer });
  assert.equal(restore.status, 200);
  const message = sent[0];
  assert.equal(message.subject, 'Your FeeState access link');
  const link = message.text.match(/https:\/\/\S+/)?.[0];
  assert.match(link, /^https:\/\/feestate\.com\/unlock\/#restore=[A-Za-z0-9_-]{43}$/);
  assert.equal(message.text, `Your FeeState access link: ${link}\n\nThis link expires in 30 minutes and can be used once.\nIf you did not ask for it, you can ignore this email.`);
  assert.equal(message.html, `<p>Your FeeState access link: <a href="${link}">${link}</a></p><p>This link expires in 30 minutes and can be used once.</p><p>If you did not ask for it, you can ignore this email.</p>`);

  const monitor = await callApi(server, '/api/admin/monitor/check', 'POST', undefined, adminHeaders);
  assert.equal(monitor.status, 200);
  assert.equal(sent.length, 2);
  assert.equal(sent[1].subject, 'FeeState monitor: 765 ILCS 705/35 (rental fee section)');
  assert.match(sent[1].text, /https:\/\/feestate\.com\/admin\/#monitor$/);
});
