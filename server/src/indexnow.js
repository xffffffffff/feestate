const endpoint = 'https://api.indexnow.org/indexnow';
const maxBytes = 5 * 1024 * 1024;
const errors = { 400: 'bad_request', 403: 'key_invalid', 422: 'url_mismatch', 429: 'too_many_requests' };
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function xmlText(value) {
  return value?.trim().replace(/&(amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);/g, (match, name) => {
    if (name[0] !== '#') return entities[name];
    const point = name[1] === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : match;
  });
}

function parseSitemap(xml, host) {
  const pages = new Map();
  const content = xml.replace(/<!--[\s\S]*?-->/g, '');
  if (!/<urlset(?:\s|\/?>)/.test(content)) throw new Error('Invalid sitemap');
  for (const [, entry] of content.matchAll(/<url(?:\s[^>]*)?>([\s\S]*?)<\/url>/g)) {
    const loc = xmlText(/<loc>([^<]*)<\/loc>/.exec(entry)?.[1]);
    const url = URL.parse(loc);
    if (!url || url.host !== host || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) continue;
    pages.set(url.href, xmlText(/<lastmod>([^<]*)<\/lastmod>/.exec(entry)?.[1]) || null);
  }
  return pages;
}

export function createIndexNow({ db, siteUrl, key, http = fetch, clock = Date.now }) {
  const configured = typeof key === 'string' && /^[A-Za-z0-9-]{8,128}$/.test(key);
  if (!configured) {
    const state = () => ({ configured: false });
    return { configured, state, submit: state, close() {} };
  }
  const sitemap = siteUrl.href.replace(/\/$/, '') + '/sitemap.xml';
  const keyLocation = new URL('/' + key + '.txt', siteUrl).href;
  const shutdown = new AbortController();
  const read = db.prepare('SELECT lastmod FROM indexnow_urls WHERE url=?');
  const save = db.prepare(`INSERT INTO indexnow_urls(url,lastmod,submitted_at) VALUES (?,?,?)
    ON CONFLICT(url) DO UPDATE SET lastmod=excluded.lastmod, submitted_at=excluded.submitted_at`);
  const history = db.prepare('SELECT at,status,submitted,urls,error FROM indexnow_runs ORDER BY id DESC LIMIT 20');
  const tracked = db.prepare('SELECT count(*) AS n FROM indexnow_urls');
  const log = db.prepare('INSERT INTO indexnow_runs(at,status,submitted,urls,error) VALUES (?,?,?,?,?)');
  const prune = db.prepare('DELETE FROM indexnow_runs WHERE id NOT IN (SELECT id FROM indexnow_runs ORDER BY id DESC LIMIT 50)');
  let running = false;

  function state() {
    const runs = Array.from(history.iterate(), row => ({ ...row, urls: JSON.parse(row.urls ?? '[]').slice(0, 50) }));
    return { configured, keyLocation, tracked: tracked.get().n, runs };
  }

  function options() {
    return { redirect: 'error', signal: AbortSignal.any([shutdown.signal, AbortSignal.timeout(30000)]) };
  }

  async function fetchText(url) {
    const res = await http(url, options());
    if (res.status !== 200 || Number(res.headers.get('content-length')) > maxBytes) {
      await res.body?.cancel();
      throw new Error('Invalid response');
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of res.body ?? []) {
      size += chunk.length;
      if (size > maxBytes) throw new Error('Response too large');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString('utf8');
  }

  async function keyMatches() {
    try { return (await fetchText(keyLocation)).trim() === key; }
    catch { return false; }
  }

  async function post(urls) {
    try {
      const response = await http(endpoint, { ...options(), method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ host: siteUrl.host, key, keyLocation, urlList: urls }) });
      // Only the status is part of the acknowledgement.
      await response.body?.cancel().catch(() => {});
      if (response.status === 200 || response.status === 202) return null;
      return errors[response.status] ?? 'upstream_error';
    } catch { return 'upstream_error'; }
  }

  function record(status, due, urls, error) {
    const at = new Date(clock()).toISOString();
    const submitted = status === 'submitted' ? due.size : 0;
    db.exec('BEGIN');
    try {
      if (submitted) {
        for (const [url, lastmod] of due) save.run(url, lastmod, at);
      }
      log.run(at, status, submitted, JSON.stringify(urls), error);
      prune.run();
      db.exec('COMMIT');
    } catch (cause) { db.exec('ROLLBACK'); throw cause; }
    return state();
  }

  async function submit() {
    if (running) throw Object.assign(new Error('IndexNow submission is running'), { code: 'busy' });
    running = true;
    try {
      const due = new Map();
      let pages;
      try { pages = parseSitemap(await fetchText(sitemap), siteUrl.host); }
      catch {
        if (!shutdown.signal.aborted) return record('error', due, [], 'upstream_error');
        return;
      }
      if (shutdown.signal.aborted) return;
      for (const [url, lastmod] of pages) {
        if (read.get(url)?.lastmod !== lastmod) due.set(url, lastmod);
        if (due.size === 10000) break;
      }
      if (!due.size) return record('nothing_due', due, [], null);
      const verified = await keyMatches();
      if (shutdown.signal.aborted) return;
      if (!verified) return record('error', due, [], 'key_unreachable');
      const urls = [...due.keys()];
      const error = await post(urls);
      if (!shutdown.signal.aborted) return record(error ? 'error' : 'submitted', due, urls, error);
    } finally { running = false; }
  }

  const scheduled = () => { submit().catch(() => {}); };
  let dailyTimer;
  const firstTimer = setTimeout(() => {
    dailyTimer = setInterval(scheduled, 86400000).unref();
    scheduled();
  }, 60000).unref();
  return { configured, state, submit, close() { clearTimeout(firstTimer); clearInterval(dailyTimer); shutdown.abort(); } };
}
