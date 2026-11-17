import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export function openStore(dataDir) {
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, 'feestate.db'));
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON');
  const version = db.prepare('PRAGMA user_version').get().user_version;
  if (version > 1) throw new Error('Unsupported database version');
  if (version === 0) {
    db.exec(`BEGIN;
      CREATE TABLE orders (id TEXT PRIMARY KEY, product TEXT NOT NULL, email TEXT NOT NULL, email_norm TEXT NOT NULL, amount INTEGER NOT NULL, currency TEXT NOT NULL, payment_intent_id TEXT UNIQUE, status TEXT NOT NULL CHECK(status IN ('pending','paid','refunded','failed')), created_at TEXT NOT NULL, paid_at TEXT);
      CREATE INDEX orders_email_norm_idx ON orders(email_norm);
      CREATE TABLE restore_tokens (token_hash TEXT PRIMARY KEY, email_norm TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT);
      CREATE INDEX restore_tokens_expiry_idx ON restore_tokens(expires_at);
      CREATE TABLE webhook_events (id TEXT PRIMARY KEY, created_at TEXT NOT NULL);
      PRAGMA user_version=1; COMMIT;`);
  }
  return db;
}
