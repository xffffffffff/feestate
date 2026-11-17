import { createHash } from 'node:crypto';
import { monitorSources } from './monitor-sources.js';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
function htmlText(html) {
  const main = /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(html)?.[1] || /<article\b[^>]*>([\s\S]*?)<\/article>/i.exec(html)?.[1] || html;
  return main.replace(/<(script|style|nav|header|footer|aside|form|svg|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\s*br\s*\/?\s*>|<\/(?:p|div|li|tr|h[1-6]|section)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (_, n) => { const cp = n[0].toLowerCase() === 'x' ? parseInt(n.slice(1),16) : Number(n); return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ''; })
    .replace(/&(amp|lt|gt|quot|apos|nbsp);/gi, (_, n) => ({ amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ' })[n.toLowerCase()])
    .split('\n').map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
}
function diff(oldText, newText) {
  const a = oldText.split('\n'), b = newText.split('\n');
  const lines = ['--- previous', '+++ current'];
  let i = 0, j = 0;
  while (i < a.length && j < b.length && a[i] === b[j]) { i++; j++; }
  const context = Math.max(0, i - 3);
  lines.push(`@@ -${context+1},${a.length-context} +${context+1},${b.length-context} @@`);
  for (let k=context; k<i && lines.length<200; k++) lines.push(` ${a[k]}`);
  while ((i < a.length || j < b.length) && lines.length < 200) {
    if (a[i] === b[j]) { lines.push(` ${a[i]}`); i++; j++; continue; }
    if (i < a.length && (j >= b.length || a[i+1] === b[j])) lines.push(`-${a[i++]}`);
    else if (j < b.length && (i >= a.length || a[i] === b[j+1])) lines.push(`+${b[j++]}`);
    else { if (i < a.length) lines.push(`-${a[i++]}`); if (j < b.length) lines.push(`+${b[j++]}`); }
  }
  let result = lines.slice(0,200).join('\n');
  while (Buffer.byteLength(result) > 20480) result = result.slice(0, -100);
  return result;
}
export function createMonitor({ db, env, clock = () => Date.now(), fetchSource = fetch, mailer, sources = monitorSources }) {
  const insert = db.prepare('INSERT OR IGNORE INTO monitor_sources (id) VALUES (?)');
  for (const source of sources) insert.run(source.id);
  let running = false, timer;
  const now = () => new Date(clock()).toISOString();
  function state() {
    const rows = new Map(db.prepare('SELECT * FROM monitor_sources').all().map(row => [row.id,row]));
    return { sources: sources.map(source => { const row = rows.get(source.id); return { ...source, lastCheckedAt: row.last_checked_at, lastChangedAt: row.last_changed_at, lastError: row.last_error, failures: row.failures, openEvents: db.prepare("SELECT count(*) n FROM monitor_events WHERE source_id=? AND status='new'").get(source.id).n }; }), events: db.prepare('SELECT id,source_id sourceId,detected_at detectedAt,status,note,reviewed_at reviewedAt FROM monitor_events ORDER BY id DESC LIMIT 100').all() };
  }
  async function check() {
    if (running) { const error = new Error('Monitor check is running'); error.code = 'busy'; throw error; }
    running = true;
    try {
      for (const source of sources) {
        try {
          const response = await fetchSource(source.url, { headers: { 'User-Agent': 'FeeState law monitor (https://feestate.com)' }, signal: AbortSignal.timeout(30000) });
          if (!response.ok) throw new Error('fetch failed');
          const bytes = Buffer.from(await response.arrayBuffer());
          const content = source.kind === 'html' ? htmlText(bytes.toString('utf8')) : null;
          const value = hash(source.kind === 'html' ? content : bytes);
          const previous = db.prepare('SELECT hash,content,size FROM monitor_sources WHERE id=?').get(source.id);
          const changed = previous.hash !== null && previous.hash !== value;
          const time = now();
          db.prepare('UPDATE monitor_sources SET hash=?,content=?,size=?,last_checked_at=?,last_changed_at=CASE WHEN ? THEN ? ELSE last_changed_at END,last_error=NULL,last_error_at=NULL,failures=0 WHERE id=?').run(value,content,bytes.length,time,changed?1:0,time,source.id);
          if (changed) {
            const details = source.kind === 'pdf' ? `PDF size: ${previous.size} → ${bytes.length} bytes\nSHA-256: ${previous.hash} → ${value}` : diff(previous.content || '', content);
            db.prepare("INSERT INTO monitor_events (source_id,detected_at,status,note,reviewed_at,diff,old_hash,new_hash) VALUES (?,?,'new',NULL,NULL,?,?,?)").run(source.id,time,details,previous.hash,value);
            if (env.MONITOR_ALERT_EMAIL && mailer) {
              const link = `${(env.PUBLIC_SITE_URL || 'https://feestate.com').replace(/\/$/, '')}/admin/#monitor`;
              try { await mailer.send({ to: env.MONITOR_ALERT_EMAIL, subject: `FeeState monitor: ${source.label}`, text: `${source.label}\n${link}`, html: `<p>${source.label}</p><p><a href="${link}">Review in admin</a></p>` }); }
              catch (error) { console.error('monitor alert failed', Number.isInteger(error?.status) ? error.status : 'unknown'); }
            }
          }
        } catch {
          db.prepare('UPDATE monitor_sources SET last_checked_at=?,last_error=?,last_error_at=?,failures=failures+1 WHERE id=?').run(now(),'Source fetch failed',now(),source.id);
        }
      }
      return state();
    } finally { running = false; }
  }
  function schedule() {
    const hour = Number(env.MONITOR_HOUR_UTC ?? 14);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) throw new Error('Invalid MONITOR_HOUR_UTC');
    const next = new Date(clock()); next.setUTCHours(hour,0,0,0); if (next.getTime() <= clock()) next.setUTCDate(next.getUTCDate()+1);
    timer = setTimeout(async () => { try { await check(); } catch {} schedule(); }, next.getTime()-clock()); timer.unref();
  }
  schedule();
  return { state, check, close: () => clearTimeout(timer), event(id) { return db.prepare('SELECT id,source_id sourceId,detected_at detectedAt,status,note,reviewed_at reviewedAt,diff,old_hash oldHash,new_hash newHash FROM monitor_events WHERE id=?').get(id); }, review(id,note) { const changed = db.prepare("UPDATE monitor_events SET status='reviewed',note=?,reviewed_at=? WHERE id=?").run(note,now(),id).changes; return changed === 1; } };
}
