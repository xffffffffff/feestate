import { openStore, revokeOrderAccess } from './storage.js';

const db = openStore(process.env.DATA_DIR || '/data');
const [command, argument] = process.argv.slice(2);
const showEmail = process.argv.includes('--show-email');
function mask(email) {
  const [local, domain] = email.split('@');
  return `${local.slice(0, 1)}***@${domain}`;
}
try {
  if (command === 'list') {
    const emailFilter = argument && argument !== '--show-email';
    const query = db.prepare(`SELECT id,product,email,status,created_at,paid_at,
      access_revoked_at,revoke_reason,refunded_cents,refunded_at,disputed_at FROM orders
      ${emailFilter ? 'WHERE email_norm=?' : ''} ORDER BY created_at DESC`);
    const rows = emailFilter ? query.all(argument.trim().toLowerCase()) : query.all();
    for (const row of rows) console.log({ ...row, email: showEmail ? row.email : mask(row.email) });
  } else if (command === 'revoke' && argument) {
    const changed = revokeOrderAccess(db, argument, new Date().toISOString());
    if (!changed) { console.error('A paid order with active access is required'); process.exitCode = 1; }
    else console.log(`Revoked ${argument}`);
  } else {
    console.error('Usage: node server/src/cli.js list [email] [--show-email] | revoke <orderId>');
    process.exitCode = 2;
  }
} finally { db.close(); }
