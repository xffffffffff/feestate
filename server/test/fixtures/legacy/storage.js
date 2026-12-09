import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export const activeOrder = "status = 'paid' AND access_revoked_at IS NULL";

export function revokeOrderAccess(db, id, time) {
  return db.prepare(`UPDATE orders SET access_revoked_at=?, revoke_reason='admin'
    WHERE id=? AND ${activeOrder}`).run(time, id).changes === 1;
}

function migrate(db) {
  const version = db.prepare('PRAGMA user_version').get().user_version;
  if (version > 3) throw new Error('Unsupported database version');
  if (version === 0) {
    db.exec(`
      CREATE TABLE orders (id TEXT PRIMARY KEY, product TEXT NOT NULL, email TEXT NOT NULL, email_norm TEXT NOT NULL, amount INTEGER NOT NULL, currency TEXT NOT NULL, payment_intent_id TEXT UNIQUE, status TEXT NOT NULL CHECK(status IN ('pending','paid','refunded','failed')), created_at TEXT NOT NULL, paid_at TEXT);
      CREATE INDEX orders_email_norm_idx ON orders(email_norm);
      CREATE TABLE restore_tokens (token_hash TEXT PRIMARY KEY, email_norm TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT);
      CREATE INDEX restore_tokens_expiry_idx ON restore_tokens(expires_at);
      CREATE TABLE webhook_events (id TEXT PRIMARY KEY, created_at TEXT NOT NULL);`);
  }
  if (version < 2) {
    db.exec(`
      CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE INDEX orders_created_idx ON orders(created_at DESC,id DESC);
      CREATE INDEX orders_paid_idx ON orders(paid_at);
      CREATE TABLE monitor_sources (id TEXT PRIMARY KEY, hash TEXT, content TEXT, size INTEGER, last_checked_at TEXT, last_changed_at TEXT, last_error TEXT, last_error_at TEXT, failures INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE monitor_events (id INTEGER PRIMARY KEY AUTOINCREMENT, source_id TEXT NOT NULL, detected_at TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('new','reviewed')), note TEXT, reviewed_at TEXT, diff TEXT, old_hash TEXT, new_hash TEXT, FOREIGN KEY(source_id) REFERENCES monitor_sources(id));
      CREATE INDEX monitor_events_source_idx ON monitor_events(source_id,status);`);
  }
  if (version < 3) {
    db.exec(`
      ALTER TABLE orders ADD COLUMN access_revoked_at TEXT;
      ALTER TABLE orders ADD COLUMN revoke_reason TEXT CHECK(revoke_reason IN ('admin','refund','dispute','legacy'));
      ALTER TABLE orders ADD COLUMN refunded_cents INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE orders ADD COLUMN refunded_at TEXT;
      ALTER TABLE orders ADD COLUMN disputed_at TEXT;
      UPDATE orders SET status=CASE WHEN paid_at IS NULL THEN 'failed' ELSE 'paid' END,
        access_revoked_at=COALESCE(paid_at, created_at), revoke_reason='legacy'
        WHERE status='refunded';
      CREATE INDEX orders_refunded_idx ON orders(refunded_at) WHERE refunded_at IS NOT NULL;
      CREATE INDEX orders_revoked_idx ON orders(access_revoked_at) WHERE access_revoked_at IS NOT NULL;
      CREATE INDEX orders_disputed_idx ON orders(disputed_at) WHERE disputed_at IS NOT NULL;
      PRAGMA user_version=3;`);
  }
}

export function openStore(dataDir) {
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, 'feestate.db'), { timeout: 5000 });
  try {
    db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON');
    if (db.prepare('PRAGMA user_version').get().user_version !== 3) {
      db.exec('BEGIN IMMEDIATE');
      migrate(db);
      db.exec('COMMIT');
    }
    // Keep user_version at 3 so the previous image can reopen this volume after a rollback.
    db.exec(`
      CREATE TABLE IF NOT EXISTS keyword_stats (keyword TEXT PRIMARY KEY, data TEXT NOT NULL, fetched_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS competitor_pages (id TEXT PRIMARY KEY, fetched_at TEXT, title TEXT, headings TEXT, questions TEXT, error TEXT, error_at TEXT);
      CREATE TABLE IF NOT EXISTS competitor_added (id TEXT PRIMARY KEY, label TEXT NOT NULL, url TEXT NOT NULL UNIQUE, added_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS ai_runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT, started_at TEXT NOT NULL, finished_at TEXT,
        status TEXT NOT NULL CHECK(status IN ('running','done','interrupted')),
        trigger TEXT NOT NULL CHECK(trigger IN ('schedule','manual')), total INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS ai_answers (
        id INTEGER PRIMARY KEY AUTOINCREMENT, run_id INTEGER NOT NULL REFERENCES ai_runs(id) ON DELETE CASCADE,
        question_id TEXT NOT NULL, question TEXT NOT NULL, engine TEXT NOT NULL, model TEXT, asked_at TEXT NOT NULL,
        text TEXT, named INTEGER NOT NULL DEFAULT 0, citations TEXT NOT NULL DEFAULT '[]', searches TEXT NOT NULL DEFAULT '[]', error TEXT);
      CREATE INDEX IF NOT EXISTS ai_answers_run_idx ON ai_answers(run_id);
      CREATE TABLE IF NOT EXISTS ai_cited_pages (url TEXT PRIMARY KEY, checked_at TEXT, mentions INTEGER, links INTEGER, error TEXT, error_at TEXT);
      CREATE TABLE IF NOT EXISTS idea_decisions (key TEXT PRIMARY KEY, status TEXT NOT NULL CHECK(status IN ('planned','later','rejected','done')), note TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS url_inspections (path TEXT PRIMARY KEY, data TEXT NOT NULL, inspected_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS indexnow_urls (url TEXT PRIMARY KEY, lastmod TEXT, submitted_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS indexnow_runs (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, status TEXT NOT NULL, submitted INTEGER NOT NULL, urls TEXT, error TEXT);`);
    return db;
  } catch (error) {
    db.close(); // SQLite rolls back an open migration transaction.
    throw error;
  }
}
