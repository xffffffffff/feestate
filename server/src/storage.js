import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export function openStore(dataDir) {
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, 'feestate.db'));
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON');
  const version = db.prepare('PRAGMA user_version').get().user_version;
  if (version > 2) throw new Error('Unsupported database version');
  if (version === 0) {
    db.exec(`BEGIN;
      CREATE TABLE orders (id TEXT PRIMARY KEY, product TEXT NOT NULL, email TEXT NOT NULL, email_norm TEXT NOT NULL, amount INTEGER NOT NULL, currency TEXT NOT NULL, payment_intent_id TEXT UNIQUE, status TEXT NOT NULL CHECK(status IN ('pending','paid','refunded','failed')), created_at TEXT NOT NULL, paid_at TEXT);
      CREATE INDEX orders_email_norm_idx ON orders(email_norm);
      CREATE TABLE restore_tokens (token_hash TEXT PRIMARY KEY, email_norm TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT);
      CREATE INDEX restore_tokens_expiry_idx ON restore_tokens(expires_at);
      CREATE TABLE webhook_events (id TEXT PRIMARY KEY, created_at TEXT NOT NULL);
      PRAGMA user_version=1; COMMIT;`);
  }
  if (db.prepare('PRAGMA user_version').get().user_version === 1) {
    db.exec(`BEGIN;
      CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE INDEX orders_created_idx ON orders(created_at DESC,id DESC);
      CREATE INDEX orders_paid_idx ON orders(paid_at);
      CREATE TABLE monitor_sources (id TEXT PRIMARY KEY, hash TEXT, content TEXT, size INTEGER, last_checked_at TEXT, last_changed_at TEXT, last_error TEXT, last_error_at TEXT, failures INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE monitor_events (id INTEGER PRIMARY KEY AUTOINCREMENT, source_id TEXT NOT NULL, detected_at TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('new','reviewed')), note TEXT, reviewed_at TEXT, diff TEXT, old_hash TEXT, new_hash TEXT, FOREIGN KEY(source_id) REFERENCES monitor_sources(id));
      CREATE INDEX monitor_events_source_idx ON monitor_events(source_id,status);
      PRAGMA user_version=2; COMMIT;`);
  }
  return db;
}
