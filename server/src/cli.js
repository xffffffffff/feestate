import { openStore } from './storage.js';

const db = openStore(process.env.DATA_DIR || '/data');
const [command, argument] = process.argv.slice(2);
const showEmail = process.argv.includes('--show-email');
function mask(email) {
  const [local, domain] = email.split('@');
  return `${local.slice(0, 1)}***@${domain}`;
}
try {
  if (command === 'list') {
    const rows = argument && argument !== '--show-email'
      ? db.prepare('SELECT id,product,email,status,created_at,paid_at FROM orders WHERE email_norm=? ORDER BY created_at DESC').all(argument.trim().toLowerCase())
      : db.prepare('SELECT id,product,email,status,created_at,paid_at FROM orders ORDER BY created_at DESC').all();
    for (const row of rows) console.log({ ...row, email: showEmail ? row.email : mask(row.email) });
  } else if (command === 'revoke' && argument) {
    const changed = db.prepare("UPDATE orders SET status='refunded' WHERE id=? AND status='paid'").run(argument).changes;
    if (changed !== 1) { console.error('Paid order not found'); process.exitCode = 1; }
    else console.log(`Revoked ${argument}`);
  } else {
    console.error('Usage: node server/src/cli.js list [email] [--show-email] | revoke <orderId>');
    process.exitCode = 2;
  }
} finally { db.close(); }
