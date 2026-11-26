import { createPageReader, decodeEntities, domainOf, FetchError, normalizedUrl, visibleHtml } from './page-fetch.js';

function href(attributes) {
  for (const attr of attributes.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
    if (attr[1].toLowerCase() === 'href') return decodeEntities(attr[2] ?? attr[3] ?? attr[4] ?? '');
  }
}

function inspectPage(html, finalUrl, ownHost) {
  const links = [];
  let base;
  const text = visibleHtml(html).replace(/<(\/?)([a-z][\w:-]*)(?=[\s/>])((?:[^<>"']|"[^"]*"|'[^']*')*)>/gi,
    (_, closing, name, attrs) => {
      name = name.toLowerCase();
      if (!closing && name === 'a') {
        const value = href(attrs);
        if (value !== undefined) links.push(value);
      }
      if (!closing && name === 'base' && !base) base = normalizedUrl(href(attrs), finalUrl);
      return /^(br|div|p|li|h[1-6]|section|article|td|tr)$/.test(name) ? ' ' : '';
    });
  return { mentions: /feestate/i.test(decodeEntities(text)), links: links.some(link => {
    const target = normalizedUrl(link, base ?? finalUrl);
    return target && domainOf(target.host) === ownHost;
  }) };
}

export function createCitedPages({ db, http, siteUrl, clock }) {
  const ownHost = domainOf(siteUrl.host);
  const due = db.prepare(`SELECT DISTINCT citation.value ->> 'url' AS url
    FROM ai_answers, json_each(ai_answers.citations) citation
    LEFT JOIN ai_cited_pages p ON p.url = citation.value ->> 'url'
    WHERE run_id=? AND citation.value ->> 'url' IS NOT NULL AND citation.value ->> 'domain' <> ?
    AND coalesce(p.error_at, p.checked_at, '') <= ?
    ORDER BY coalesce(p.error_at, p.checked_at, ''), url LIMIT 200`);
  const success = db.prepare(`INSERT INTO ai_cited_pages(url,checked_at,mentions,links) VALUES (?,?,?,?)
    ON CONFLICT(url) DO UPDATE SET checked_at=excluded.checked_at,mentions=excluded.mentions,links=excluded.links,error=NULL,error_at=NULL`);
  const failure = db.prepare(`INSERT INTO ai_cited_pages(url,error,error_at) VALUES (?,?,?)
    ON CONFLICT(url) DO UPDATE SET error=excluded.error,error_at=excluded.error_at`);
  return async function check(runId, signal) {
    const urls = due.all(runId, ownHost, new Date(clock() - 7 * 86400000).toISOString()).values();
    const readPage = createPageReader(http, ownHost);
    async function worker() {
      for (const { url } of urls) {
        signal.throwIfAborted();
        let values;
        try {
          const page = await readPage(url, signal);
          values = inspectPage(page.html, page.url, ownHost);
        } catch (error) {
          signal.throwIfAborted();
          failure.run(url, error instanceof FetchError ? error.message : 'upstream_error', new Date(clock()).toISOString());
          continue;
        }
        signal.throwIfAborted();
        success.run(url, new Date(clock()).toISOString(), Number(values.mentions), Number(values.links));
      }
    }
    await Promise.all(Array.from({ length: 4 }, worker));
  };
}
