import { createHash } from 'node:crypto';
import { join } from 'node:path';
import config from '../../site.config.js';
import { seedSettings, updateSettings } from './legacy/settings.js';
import { openStore } from './legacy/storage.js';

export const testSecret = 'local-fixture-signing-secret-not-for-production';
export const packBuyer = 'pack-buyer@example.test';
export const fixtureOrderId = number => 'ord_' + number.toString(16).padStart(32, '0');

export function createLegacyFixture(dataDir, now = Date.now()) {
  const db = openStore(dataDir);
  const at = offset => new Date(now + offset).toISOString();
  const created = at(-120_000), paid = at(-90_000), changed = at(-60_000);
  const ids = new Set(['pack', 'portfolio']);
  try {
    seedSettings(db, {
      PRODUCTS_ON_SALE: 'pack,portfolio',
      PRICE_PACK_CENTS: '5100',
      PRICE_PORTFOLIO_CENTS: '12500',
      NEXT_PUBLIC_WAITLIST_URL: 'https://forms.example.test/waitlist',
      NEXT_PUBLIC_FEEDBACK_URL: 'https://forms.example.test/feedback',
    }, ids);
    updateSettings(db, {
      portfolioVisible: true,
      banner: { enabled: true, text: 'Fixture banner', tone: 'info', linkUrl: '/il/', linkLabel: 'Check', endsAt: at(3600_000) },
      promo: { enabled: true, label: 'Fixture offer', priceCents: 3400, products: ['pack'], startsAt: created, endsAt: at(3600_000) },
    }, ids, now);
    const insert = db.prepare(`INSERT INTO orders (id, product, email, email_norm, amount, currency,
      payment_intent_id, status, created_at, paid_at, access_revoked_at, revoke_reason, refunded_cents, refunded_at, disputed_at)
      VALUES (?, ?, ?, ?, ?, 'usd', ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const orders = [
      ['pack', 'paid', paid, null],
      ['portfolio', 'paid', paid, null],
      ['pack', 'pending', null, null],
      ['pack', 'failed', null, null],
      ['pack', 'paid', paid, 'admin'],
      ['portfolio', 'paid', paid, 'refund'],
      ['pack', 'paid', paid, 'dispute'],
      ['pack', 'paid', paid, 'legacy'],
      ['pack', 'failed', null, 'legacy'],
      ['pack', 'refunded', paid, 'legacy'],
    ];
    for (const [index, [product, status, paidAt, reason]] of orders.entries()) {
      const email = index === 0 ? packBuyer : `buyer-${index}@example.test`;
      insert.run(fixtureOrderId(index + 1), product, email, email, product === 'pack' ? 3900 : 9900,
        `pi_fixture_${index}`, status, created, paidAt, reason && changed, reason,
        reason === 'refund' ? 2000 : 0, reason === 'refund' ? changed : null, reason === 'dispute' ? changed : null);
    }
    db.prepare('INSERT INTO restore_tokens VALUES (?, ?, ?, ?, NULL)')
      .run(createHash('sha256').update('fixture-only-restore').digest('hex'), packBuyer, created, at(1800_000));
    db.prepare('INSERT INTO webhook_events VALUES (?, ?)').run('evt_fixture', paid);

    const sourceId = config.monitor.sources[0].id;
    const source = db.prepare('INSERT INTO monitor_sources (id) VALUES (?)');
    for (const { id } of config.monitor.sources) source.run(id);
    db.prepare(`UPDATE monitor_sources SET hash='hash-after', content='changed text', size=12,
      last_checked_at=?, last_changed_at=?, last_error='HTTP 503', last_error_at=?, failures=1 WHERE id=?`)
      .run(changed, paid, changed, sourceId);
    const event = db.prepare(`INSERT INTO monitor_events
      (source_id, detected_at, status, note, reviewed_at, diff, old_hash, new_hash) VALUES (?,?,?,?,?,?,?,?)`);
    event.run(sourceId, paid, 'reviewed', 'Fixture review', changed, '+changed text', 'hash-before', 'hash-after');
    event.run(sourceId, changed, 'new', null, null, '+more text', 'hash-after', 'hash-latest');

    const competitor = db.prepare('INSERT INTO competitor_pages (id) VALUES (?)');
    for (const { id } of config.competitors.sources) competitor.run(id);
    db.prepare('INSERT INTO competitor_added VALUES (?, ?, ?, ?)').run('fixture-competitor', 'Fixture competitor', 'https://example.test/article', changed);
    competitor.run('fixture-competitor');
    db.prepare('INSERT INTO keyword_stats VALUES (?, ?, ?)').run('fixture keyword', '{}', changed);
    const { lastInsertRowid } = db.prepare(`INSERT INTO ai_runs (started_at, finished_at, status, trigger, total)
      VALUES (?, ?, 'done', 'manual', 1)`).run(paid, changed);
    db.prepare(`INSERT INTO ai_answers (run_id, question_id, question, engine, asked_at, text) VALUES (?, ?, ?, ?, ?, ?)`)
      .run(lastInsertRowid, config.aiCitations.questions[0].id, config.aiCitations.questions[0].text, 'openai', paid, 'Fixture answer');
    db.prepare('INSERT INTO ai_cited_pages (url, checked_at, mentions, links) VALUES (?, ?, 1, 0)')
      .run('https://example.test/citation', changed);
    db.prepare('INSERT INTO idea_decisions VALUES (?, ?, ?, ?)').run('fixture:idea', 'planned', 'Fixture note', changed);
    db.prepare('INSERT INTO url_inspections VALUES (?, ?, ?)').run('/il/', '{}', changed);
    db.prepare('INSERT INTO indexnow_urls VALUES (?, ?, ?)').run('https://feestate.com/il/', changed, changed);
    db.prepare('INSERT INTO indexnow_runs (at, status, submitted, urls) VALUES (?, ?, ?, ?)')
      .run(changed, 'ok', 1, '["https://feestate.com/il/"]');
  } finally {
    db.close();
  }
  return join(dataDir, 'feestate.db');
}
