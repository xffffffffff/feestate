import { isDeepStrictEqual } from 'node:util';
import { createHash, createHmac } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { serialize } from 'node:v8';
import { createApp } from '@site-kit/server';
import config from '../site.config.js';
import { effectivePrice, readSettings } from '../test/fixtures/legacy/settings.js';
import { activeOrder } from '../test/fixtures/legacy/storage.js';
import { callApi } from './http.js';

const suffixes = ['', '-wal', '-shm'];
const legacyProducts = [{ id: 'pack', name: 'Landlord Pack' }, { id: 'portfolio', name: 'Portfolio' }];
const tableNames = [
  'orders', 'settings', 'restore_tokens', 'admin_tokens', 'webhook_events', 'monitor_sources', 'monitor_events',
  'keyword_stats', 'competitor_pages', 'competitor_added', 'ai_runs', 'ai_answers', 'ai_cited_pages',
  'idea_decisions', 'url_inspections', 'indexnow_urls', 'indexnow_runs', 'sqlite_sequence', 'kit_migrations',
];
const userVersion = db => db.prepare('PRAGMA user_version').get().user_version;

async function fileHash(path) {
  const hash = createHash('sha256');
  try {
    for await (const chunk of createReadStream(path)) hash.update(chunk);
    return hash.digest('hex');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

// SQLite settings store JSON. Ignore object-key order, but keep array order and every value.
function canonicalJson(value) {
  if (Array.isArray(value)) return value.map(canonicalJson);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonicalJson(value[key])]));
  }
  return value;
}

function snapshot(db, ignoreNewFlags = false) {
  const tables = db.prepare("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name").all();
  return new Map(tables.map(({ name }) => {
    const table = '"' + name.replaceAll('"', '""') + '"';
    const rows = db.prepare(`SELECT * FROM ${table} ORDER BY rowid`);
    rows.setReadBigInts(true);
    const hash = createHash('sha256');
    let count = 0;
    for (const row of rows.iterate()) {
      count++;
      if (name === 'settings') {
        if (ignoreNewFlags && row.key === 'flags') continue;
        hash.update(serialize([row.key, canonicalJson(JSON.parse(row.value))]));
      } else {
        hash.update(serialize(Object.values(row)));
      }
    }
    return [name, { count, digest: hash.digest('hex') }];
  }));
}

function legacyMonitor(db) {
  const readSource = db.prepare(`SELECT last_checked_at AS lastCheckedAt, last_changed_at AS lastChangedAt,
    last_error AS lastError, failures FROM monitor_sources WHERE id=?`);
  const countOpen = db.prepare("SELECT count(*) AS n FROM monitor_events WHERE source_id=? AND status='new'");
  return {
    configured: true,
    label: config.monitor.label,
    sources: config.monitor.sources.map(({ id, label, url, kind }) => ({
      id, label, url, kind, ...readSource.get(id), openEvents: countOpen.get(id).n,
    })),
    events: db.prepare(`SELECT id, source_id AS sourceId, detected_at AS detectedAt, status, note,
      reviewed_at AS reviewedAt FROM monitor_events ORDER BY id DESC LIMIT 100`).all().map(row => ({ ...row })),
  };
}

function legacyGrant({ id, product }, secret, iat) {
  const exp = iat + 90 * 86400;
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const claims = Buffer.from(JSON.stringify({ sub: id, ent: [product], iat, exp })).toString('base64url');
  const body = `${header}.${claims}`;
  return {
    token: `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

async function verifyGrants(server, orders, secret, now) {
  const counts = { active: 0, accepted: 0, inactive: 0, refused: 0, failures: [] };
  const iat = Math.floor(now / 1000);
  for (const [index, order] of orders.entries()) {
    const { token, expiresAt } = legacyGrant(order, secret, iat);
    const result = await callApi(server, '/api/entitlements', 'GET', undefined, {
      Authorization: 'Bearer ' + token,
      // The kit allows 120 checks/IP/minute. These documentation addresses stay inside the mock transport.
      'X-Forwarded-For': '2001:db8::' + Math.floor(index / 120).toString(16),
    });
    if (order.active) {
      counts.active++;
      if (result.status === 200 && isDeepStrictEqual(result.body, { entitlements: [order.product], expiresAt })) {
        counts.accepted++;
        continue;
      }
    } else {
      counts.inactive++;
      if (result.status === 403 && result.body?.error === 'license_revoked') {
        counts.refused++;
        continue;
      }
    }
    if (/^ord_[a-f0-9]{32}$/.test(order.id)) counts.failures.push(order.id);
  }
  return counts;
}

export async function rehearse(source, secret) {
  const report = { checks: [], tables: [], grants: null };
  const check = (name, ok) => report.checks.push({ name, ok });
  if (typeof secret !== 'string' || secret.length < 32) {
    check('LICENSE_SIGNING_SECRET must be set (at least 32 characters)', false);
    return report;
  }

  let initialHashes, dataDir, app;
  let stage = 'Read the input file and sidecars';
  try {
    initialHashes = await Promise.all(suffixes.map(suffix => fileHash(source + suffix)));
    if (initialHashes[0] === null) throw new Error();
    stage = 'Copy the input file and sidecars';
    dataDir = await mkdtemp(join(tmpdir(), 'feestate-rehearsal-'));
    const target = join(dataDir, config.dbFile);
    for (const [index, suffix] of suffixes.entries()) {
      if (initialHashes[index] !== null) await copyFile(source + suffix, target + suffix);
    }
    const copiedHashes = await Promise.all(suffixes.map(suffix => fileHash(target + suffix)));
    if (!isDeepStrictEqual(copiedHashes, initialHashes)) throw new Error();
    stage = 'Read the old FeeState database';
    const legacy = new DatabaseSync(target, { readOnly: true });
    let before, settings, orders, monitor, hadFlags, beforeVersion;
    try {
      beforeVersion = userVersion(legacy);
      check('Input user_version is 3', beforeVersion === 3);
      if (beforeVersion !== 3) return report;
      before = snapshot(legacy);
      hadFlags = Boolean(legacy.prepare("SELECT 1 FROM settings WHERE key='flags'").get());
      settings = readSettings(legacy);
      monitor = legacyMonitor(legacy);
      orders = legacy.prepare(`SELECT id, product, (${activeOrder}) AS active FROM orders ORDER BY id`).all();
    } finally {
      legacy.close();
    }

    stage = 'Start site-kit on the copy';
    const now = Date.now();
    const adminToken = 'local-rehearsal';
    const adminHeaders = { 'CF-Access-JWT-Assertion': adminToken };
    const offline = async () => { throw new Error('Rehearsal is offline'); };
    app = createApp({
      config,
      env: {
        DATA_DIR: dataDir, LICENSE_SIGNING_SECRET: secret, TRUST_PROXY: '1', BACKUP_KEEP: '0',
        CF_ACCESS_TEAM_DOMAIN: 'rehearsal.example.test', CF_ACCESS_AUD: 'local',
      },
      clock: () => now,
      http: offline,
      fetchSource: offline,
      accessVerifier: token => token === adminToken ? { email: 'rehearsal@example.test' } : null,
    });

    stage = 'Check the public and admin API answers';
    const publicConfig = await callApi(app.server, '/api/config');
    const admin = await callApi(app.server, '/api/admin/settings', 'GET', undefined, adminHeaders);
    const products = legacyProducts.filter(({ id }) => settings.productsOnSale.includes(id))
      .map(product => ({ ...product, currency: 'usd', ...effectivePrice(settings, product.id, now) }));
    const banner = { ...settings.banner };
    if (banner.endsAt !== null && Date.parse(banner.endsAt) <= now) banner.enabled = false;
    const { portfolioVisible, ...otherSettings } = settings;
    check('Public config, products and effective prices', publicConfig.status === 200 &&
      isDeepStrictEqual(publicConfig.body, {
        paymentsEnabled: false, restoreEnabled: false, paymentMethodConfiguration: null,
        products, site: { flags: { portfolioVisible }, links: settings.links, banner },
      }));
    check('Legacy portfolioVisible matches site.flags and admin flags',
      typeof portfolioVisible === 'boolean' && publicConfig.body?.site?.flags?.portfolioVisible === portfolioVisible &&
      admin.status === 200 && admin.body?.flags?.portfolioVisible === portfolioVisible);
    check('Admin settings and all regular prices', admin.status === 200 &&
      Object.keys(otherSettings).every(key => isDeepStrictEqual(admin.body[key], otherSettings[key])) &&
      !Object.hasOwn(admin.body, 'portfolioVisible'));

    const monitorResult = await callApi(app.server, '/api/admin/monitor', 'GET', undefined, adminHeaders);
    const openCount = monitor.sources.reduce((total, item) => total + item.openEvents, 0);
    check(`Monitor sources (${monitor.sources.length}), open counts (${openCount}), recent events (${monitor.events.length})`,
      monitorResult.status === 200 && isDeepStrictEqual(monitorResult.body, monitor));

    stage = 'Check all order grants';
    report.grants = await verifyGrants(app.server, orders, secret, now);
    const { active, accepted, inactive, refused } = report.grants;
    check('Legacy grants and revoked access', active === accepted && inactive === refused);

    stage = 'Compare the copied database before and after';
    check('Adopted user_version is still 3', userVersion(app.db) === 3);
    const after = snapshot(app.db, !hadFlags);
    const registry = app.db.prepare("SELECT version FROM kit_migrations WHERE module='core'").get();
    check('Core migration registry', registry?.version === 1);
    for (const name of new Set([...before.keys(), ...after.keys()])) {
      const previous = before.get(name);
      const current = after.get(name);
      const addedFlag = name === 'settings' && !hadFlags ? 1 : 0;
      const ok = previous
        ? Boolean(current && previous.count + addedFlag === current.count && previous.digest === current.digest)
        : (name === 'kit_migrations' && current?.count === 1) || (name === 'admin_tokens' && current?.count === 0);
      const label = tableNames.includes(name) ? name : 'extra table';
      report.tables.push({ label, before: previous?.count ?? 0, after: current?.count ?? 0, ok });
    }
  } catch {
    // Paths, SQLite errors and upstream responses can contain private data.
    check(stage, false);
  } finally {
    try {
      await app?.close();
    } catch {
      check('Close the temporary app', false);
    }
    try {
      if (dataDir) await rm(dataDir, { recursive: true, force: true });
    } catch {
      check('Clean the temporary copy', false);
    }
    if (initialHashes?.[0]) {
      let unchanged = false;
      try {
        const finalHashes = await Promise.all(suffixes.map(suffix => fileHash(source + suffix)));
        unchanged = isDeepStrictEqual(finalHashes, initialHashes);
      } catch {}
      check('Original DB and sidecars SHA-256 unchanged', unchanged);
    }
  }
  return report;
}

function printReport(report) {
  const ok = report.checks.every(result => result.ok) && report.tables.every(table => table.ok);
  const status = passed => passed ? 'OK' : 'FAIL';
  console.log('FeeState → site-kit rehearsal');
  for (const { label, before, after, ok } of report.tables) {
    console.log(`  ${label}  ${before} → ${after}  ${status(ok)}`);
  }
  const grants = report.grants;
  if (grants) {
    console.log(`  Grants: ${grants.accepted}/${grants.active} active accepted, ${grants.refused}/${grants.inactive} inactive refused`);
    for (const id of grants.failures) console.log('  Grant mismatch:', id);
  }
  for (const { name, ok } of report.checks) console.log(`  ${status(ok)}  ${name}`);
  console.log(status(ok));
  return ok;
}

if (import.meta.main) {
  if (process.argv.length !== 3) {
    console.error('Usage: LICENSE_SIGNING_SECRET=… node scripts/rehearse.js <path to a copy of feestate.db>');
    process.exitCode = 1;
  } else {
    const report = await rehearse(process.argv[2], process.env.LICENSE_SIGNING_SECRET);
    if (!printReport(report)) process.exitCode = 1;
  }
}
