import { competitorSources } from './competitor-sources.js';

const day = 86400000, maxBytes = 2 * 1024 * 1024;
const bot = 'FeeStateBot';
const userAgent = bot + ' (https://feestate.com)';
const namedEntities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', reg: '®' };

function plain(html) {
  return html.replace(/<br\b[^>]*>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (raw, name) => {
    if (!name.startsWith('#')) return Object.hasOwn(namedEntities, name.toLowerCase()) ? namedEntities[name.toLowerCase()] : raw;
    const n = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
  }).replace(/\s+/g, ' ').trim();
}

function schemaType(node, type) {
  return [node['@type']].flat().some(value => value === type || value === 'https://schema.org/' + type || value === 'http://schema.org/' + type);
}

function faqQuestions(json, questions) {
  let root;
  try { root = JSON.parse(json); } catch { return; }
  const stack = [root], faqs = [], byId = new Map();
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (node['@id'] && node['@type']) byId.set(node['@id'], node);
    if (schemaType(node, 'FAQPage')) faqs.push(node);
    for (const value of Object.values(node)) if (value && typeof value === 'object') stack.push(value);
  }
  for (const faq of faqs) {
    for (const entry of [faq.mainEntity ?? []].flat()) {
      if (questions.size >= 100) return;
      if (!entry) continue;
      const question = byId.get(entry['@id'] ?? entry) ?? entry;
      if (schemaType(question, 'Question') && typeof question.name === 'string') {
        const text = plain(question.name);
        if (text) questions.add(text);
      }
    }
  }
}

function outline(html) {
  const scripts = [];
  const visible = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi, (_, attrs, body) => {
    if (/\btype\s*=\s*["']?application\/ld\+json\b/i.test(attrs)) scripts.push(body);
    return '';
  }).replace(/<(style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
  const title = plain(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(visible)?.[1] ?? '') || null;
  const headings = [], questions = new Set();
  for (const match of visible.matchAll(/<(h[1-3]|summary)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)) {
    const text = plain(match[2]);
    if (!text) continue;
    if (match[1][0].toLowerCase() === 'h' && headings.length < 200) {
      headings.push({ level: Number(match[1][1]), text: text.slice(0, 200) });
    }
    if (text.endsWith('?') && questions.size < 100) questions.add(text);
  }
  for (const script of scripts) if (questions.size < 100) faqQuestions(script, questions);
  return { title, headings, questions: [...questions] };
}

function robotsGroups(text) {
  const groups = [];
  let group;
  for (const line of text.split(/\r\n|\r|\n/)) {
    const fields = /^\s*([\w-]+)\s*:\s*([^#]*)/.exec(line);
    if (!fields) continue;
    const field = fields[1].toLowerCase(), value = fields[2].trim();
    if (field === 'user-agent') {
      if (!group || group.hasRules) { group = { agents: [], rules: [], hasRules: false }; groups.push(group); }
      group.agents.push(value.toLowerCase());
    } else if (group && (field === 'allow' || field === 'disallow')) {
      group.hasRules = true;
      if (value) group.rules.push({ allow: field === 'allow', path: value });
    }
  }
  return groups;
}

function matchesPath(path, pattern) {
  const exact = pattern.endsWith('$');
  const parts = (exact ? pattern.slice(0, -1) : pattern).split('*');
  const prefix = parts.shift();
  if (!path.startsWith(prefix)) return false;
  if (!parts.length) return !exact || path === prefix;
  const suffix = exact ? parts.pop() : '';
  if (!path.endsWith(suffix)) return false;
  let from = prefix.length;
  for (const part of parts) {
    const index = path.indexOf(part, from);
    if (index === -1) return false;
    from = index + part.length;
  }
  return from <= path.length - suffix.length;
}

function allowed(groups, path) {
  return ['*', bot.toLowerCase()].every(agent => {
    let length = -1, allow = true;
    for (const group of groups) {
      if (!group.agents.includes(agent)) continue;
      for (const rule of group.rules) {
        if (!matchesPath(path, rule.path)) continue;
        const size = rule.path.replace(/\*|\$$/g, '').length;
        if (size > length || (size === length && rule.allow)) { length = size; allow = rule.allow; }
      }
    }
    return allow;
  });
}

class FetchError extends Error {}
async function limitedText(response) {
  if (Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel();
    throw new FetchError('too_large');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.length;
    if (size > maxBytes) throw new FetchError('too_large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export function createCompetitors({ db, http = fetch, clock = Date.now, sources = competitorSources }) {
  const insert = db.prepare('INSERT OR IGNORE INTO competitor_pages(id) VALUES (?)');
  for (const { id } of sources) insert.run(id);
  const read = db.prepare('SELECT * FROM competitor_pages WHERE id=?');
  const success = db.prepare('UPDATE competitor_pages SET fetched_at=?,title=?,headings=?,questions=?,error=NULL,error_at=NULL WHERE id=?');
  const failure = db.prepare('UPDATE competitor_pages SET error=?,error_at=? WHERE id=?');
  const shutdown = new AbortController();
  let running = false;
  function state() {
    return { sources: sources.map(source => {
      const row = read.get(source.id);
      return { ...source, fetchedAt: row.fetched_at, error: row.error, title: row.title,
        headings: JSON.parse(row.headings ?? '[]'), questions: JSON.parse(row.questions ?? '[]') };
    }) };
  }

  async function get(url, signal, checkPath) {
    let target = new URL(url);
    for (let redirects = 0; redirects <= 3; redirects++) {
      if (!['https:', 'http:'].includes(target.protocol) || target.username || target.password) throw new FetchError('upstream_error');
      if (checkPath) await checkPath(target);
      const response = await http(target.href, { headers: { 'User-Agent': userAgent }, signal, credentials: 'omit', redirect: 'manual' });
      if (![301, 302, 303, 307, 308].includes(response.status)) return response;
      const location = response.headers.get('location');
      await response.body?.cancel();
      if (!location) break;
      target = new URL(location, target);
    }
    throw new FetchError('upstream_error');
  }

  async function robots(origin, signal) {
    const res = await get(origin + '/robots.txt', signal);
    if (res.ok) return robotsGroups(await limitedText(res));
    await res.body?.cancel();
    if (res.status === 404 || res.status === 410) return [];
    throw new FetchError('upstream_error');
  }

  async function check(dueOnly = false) {
    if (running) throw Object.assign(new Error('Competitor check is running'), { code: 'busy' });
    running = true;
    const policies = new Map();
    try {
      // All sources start together and share one deadline across robots, redirects and bodies.
      const signal = AbortSignal.any([shutdown.signal, AbortSignal.timeout(20000)]);
      await Promise.all(sources.map(async ({ id, url }) => {
        if (shutdown.signal.aborted) return;
        const row = read.get(id);
        if (dueOnly && clock() - Date.parse(row.error_at ?? row.fetched_at) < 7 * day) return;
        try {
          const res = await get(url, signal, async target => {
            if (!policies.has(target.origin)) policies.set(target.origin, robots(target.origin, signal));
            if (!allowed(await policies.get(target.origin), target.pathname + target.search)) throw new FetchError('robots_disallowed');
          });
          if (!res.ok || !/^(text\/html|application\/xhtml\+xml)(?:\s*;|$)/i.test(res.headers.get('content-type') ?? '')) {
            await res.body?.cancel();
            throw new FetchError(res.ok ? 'not_html' : 'upstream_error');
          }
          const { title, headings, questions } = outline(await limitedText(res));
          if (!shutdown.signal.aborted) success.run(new Date(clock()).toISOString(), title, JSON.stringify(headings), JSON.stringify(questions), id);
        } catch (error) {
          if (!shutdown.signal.aborted) failure.run(error instanceof FetchError ? error.message : 'upstream_error', new Date(clock()).toISOString(), id);
        }
      }));
      if (!shutdown.signal.aborted) return state();
    } finally { running = false; }
  }
  const checkDue = () => { check(true).catch(() => {}); };
  let dailyTimer;
  const firstTimer = setTimeout(() => {
    dailyTimer = setInterval(checkDue, day).unref();
    checkDue();
  }, 60000).unref();
  return { state, check, close() { clearTimeout(firstTimer); clearInterval(dailyTimer); shutdown.abort(); } };
}
