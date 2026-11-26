import { createHash } from 'node:crypto';
import { competitorSources } from './competitor-sources.js';
import { createPageReader, domainOf, FetchError, normalizedUrl, plain, visibleHtml } from './page-fetch.js';

const day = 86400000;
const bad = () => { throw Object.assign(new Error('Invalid source'), { code: 'bad_request' }); };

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
  const visible = visibleHtml(html, scripts);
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

export function createCompetitors({ db, http, siteUrl = new URL('https://feestate.com'), clock = Date.now, sources = competitorSources }) {
  const insert = db.prepare('INSERT OR IGNORE INTO competitor_pages(id) VALUES (?)');
  for (const { id } of sources) insert.run(id);
  const read = db.prepare('SELECT * FROM competitor_pages WHERE id=?');
  const success = db.prepare('UPDATE competitor_pages SET fetched_at=?,title=?,headings=?,questions=?,error=NULL,error_at=NULL WHERE id=?');
  const failure = db.prepare('UPDATE competitor_pages SET error=?,error_at=? WHERE id=?');
  const shutdown = new AbortController();
  // A deleted source can be re-added with the same deterministic ID during a check.
  let removedDuringCheck = null;
  const added = db.prepare('SELECT id,label,url FROM competitor_added ORDER BY added_at,rowid');
  function allSources() {
    return [...sources, ...added.all().map(source => ({ ...source, added: true }))];
  }
  function state() {
    return { sources: allSources().map(source => {
      const row = read.get(source.id);
      return { ...source, fetchedAt: row.fetched_at, error: row.error, title: row.title,
        headings: JSON.parse(row.headings ?? '[]'), questions: JSON.parse(row.questions ?? '[]') };
    }) };
  }

  function add(input) {
    if (typeof input.url !== 'string' || input.url.length > 500) bad();
    const url = normalizedUrl(input.url);
    if (!url || domainOf(url.host) === domainOf(siteUrl.host)) bad();
    const label = input.label === undefined ? url.host + url.pathname : input.label;
    if (typeof label !== 'string' || !label.trim() || label.trim().length > 120) bad();
    const id = 'added-' + createHash('sha256').update(url.href).digest('hex').slice(0, 10);
    db.exec('BEGIN IMMEDIATE');
    try {
      const existing = allSources();
      if (existing.length - sources.length >= 40 || existing.some(source => source.id === id || normalizedUrl(source.url)?.href === url.href)) bad();
      db.prepare('INSERT INTO competitor_added(id,label,url,added_at) VALUES (?,?,?,?)')
        .run(id, label.trim(), url.href, new Date(clock()).toISOString());
      insert.run(id);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    return url.href;
  }

  function remove(id) {
    if (sources.some(source => source.id === id)) bad();
    db.exec('BEGIN');
    try {
      const removed = db.prepare('DELETE FROM competitor_added WHERE id=? RETURNING url').get(id);
      if (removed) db.prepare('DELETE FROM competitor_pages WHERE id=?').run(id);
      db.exec('COMMIT');
      if (removed) removedDuringCheck?.add(id);
      return removed?.url;
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }

  async function check(dueOnly = false) {
    if (removedDuringCheck) throw Object.assign(new Error('Competitor check is running'), { code: 'busy' });
    removedDuringCheck = new Set();
    const readPage = createPageReader(http);
    try {
      await Promise.all(allSources().map(async ({ id, url }) => {
        if (shutdown.signal.aborted) return;
        const row = read.get(id);
        if (dueOnly && clock() - Date.parse(row.error_at ?? row.fetched_at) < 7 * day) return;
        try {
          const { html } = await readPage(url, shutdown.signal);
          const { title, headings, questions } = outline(html);
          if (!shutdown.signal.aborted && !removedDuringCheck.has(id)) success.run(new Date(clock()).toISOString(), title, JSON.stringify(headings), JSON.stringify(questions), id);
        } catch (error) {
          if (!shutdown.signal.aborted && !removedDuringCheck.has(id)) failure.run(error instanceof FetchError ? error.message : 'upstream_error', new Date(clock()).toISOString(), id);
        }
      }));
      if (!shutdown.signal.aborted) return state();
    } finally { removedDuringCheck = null; }
  }
  const checkDue = () => { check(true).catch(() => {}); };
  let dailyTimer;
  const firstTimer = setTimeout(() => {
    dailyTimer = setInterval(checkDue, day).unref();
    checkDue();
  }, 60000).unref();
  return { state, add, remove, check, close() { clearTimeout(firstTimer); clearInterval(dailyTimer); shutdown.abort(); } };
}
