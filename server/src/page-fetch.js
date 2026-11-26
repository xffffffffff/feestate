import { publicPageHttp } from './page-http.js';

const maxBytes = 2 * 1024 * 1024;
const bot = 'FeeStateBot';
const userAgent = bot + ' (https://feestate.com)';

export const domainOf = host => host.toLowerCase().replace(/^www\./, '');
export function normalizedUrl(value, base) {
  const url = typeof value === 'string' && URL.parse(value, base);
  if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
  url.hash = '';
  // Editing URL.searchParams would also re-encode unrelated query values.
  if (url.search) {
    const fields = url.search.slice(1).split('&');
    const kept = fields.filter(field => !/^utm_/i.test(new URLSearchParams(field).keys().next().value ?? ''));
    if (kept.length !== fields.length) url.search = kept.length ? '?' + kept.join('&') : '';
  }
  return url;
}

const namedEntities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', reg: '®' };

export function decodeEntities(value) {
  return value.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (raw, name) => {
    if (!name.startsWith('#')) return Object.hasOwn(namedEntities, name.toLowerCase()) ? namedEntities[name.toLowerCase()] : raw;
    const n = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
  });
}

export function plain(html) {
  return decodeEntities(html.replace(/<br\b[^>]*>/gi, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
}

export function visibleHtml(html, scripts) {
  return html.replace(/<!--[\s\S]*?(?:-->|$)/g, '').replace(/<script\b([^>]*)>([\s\S]*?)(?:<\/script\s*>|$)/gi, (_, attrs, body) => {
    if (scripts && /\btype\s*=\s*["']?application\/ld\+json\b/i.test(attrs)) scripts.push(body);
    return '';
  }).replace(/<(style|template|noscript)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, '');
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

export class FetchError extends Error {}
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

// One reader per batch so concurrent pages on the same origin share robots.txt.
export function createPageReader(http = publicPageHttp, skipHost) {
  const policies = new Map();
  async function get(url, signal, checkPath) {
    let target = new URL(url);
    for (let redirects = 0; redirects <= 3; redirects++) {
      if (!['https:', 'http:'].includes(target.protocol) || target.username || target.password) throw new FetchError('upstream_error');
      if (domainOf(target.host) === skipHost) throw new FetchError('upstream_error');
      if (checkPath) await checkPath(target);
      signal.throwIfAborted();
      const response = await http(target.href, { headers: { 'User-Agent': userAgent }, signal, credentials: 'omit', redirect: 'manual' });
      if (![301, 302, 303, 307, 308].includes(response.status)) return { response, url: target };
      const location = response.headers.get('location');
      await response.body?.cancel();
      if (!location) break;
      target = new URL(location, target);
    }
    throw new FetchError('upstream_error');
  }

  async function robots(origin, signal) {
    const { response: res } = await get(origin + '/robots.txt', signal);
    if (res.ok) return robotsGroups(await limitedText(res));
    await res.body?.cancel();
    if (res.status === 404 || res.status === 410) return [];
    throw new FetchError('upstream_error');
  }

  return async function readPage(url, shutdown) {
    const signal = AbortSignal.any([shutdown, AbortSignal.timeout(20000)]);
    const { response: res, url: finalUrl } = await get(url, signal, async target => {
      if (!policies.has(target.origin)) policies.set(target.origin, robots(target.origin, signal));
      if (!allowed(await policies.get(target.origin), target.pathname + target.search)) throw new FetchError('robots_disallowed');
    });
    if (!res.ok || !/^(text\/html|application\/xhtml\+xml)(?:\s*;|$)/i.test(res.headers.get('content-type') ?? '')) {
      await res.body?.cancel();
      throw new FetchError(res.ok ? 'not_html' : 'upstream_error');
    }
    const html = await limitedText(res);
    signal.throwIfAborted();
    return { html, url: finalUrl };
  };
}
