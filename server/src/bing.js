import { setTimeout as sleep } from 'node:timers/promises';

const day = 86400000;
const isoDay = time => new Date(time).toISOString().slice(0, 10);

function weekDate(value) {
  // WCF serializes the instant as epoch milliseconds, followed by an optional local offset.
  const match = /^\/Date\((-?\d+)(?:([+-])(\d{2})(\d{2}))?\)\/$/.exec(value);
  if (!match) throw new Error('Invalid Bing date');
  const offset = match[2] ? (match[2] === '-' ? -1 : 1) * (Number(match[3]) * 60 + Number(match[4])) : 0;
  return isoDay(Number(match[1]) + offset * 60000);
}

function count(value) {
  if (!Number.isFinite(value) || value < 0) throw new Error('Invalid Bing count');
  return value;
}

function keywordHistory(rows) {
  const byWeek = new Map();
  for (const row of rows) {
    if (typeof row.Date !== 'string') throw new Error('Invalid Bing date');
    const date = weekDate(row.Date);
    byWeek.set(date, (byWeek.get(date) ?? 0) + count(row.Impressions));
  }
  const dates = [...byWeek.keys()].sort().slice(-4);
  return { dates, impressions: dates.reduce((sum, date) => sum + byWeek.get(date), 0) };
}

function relatedKeywords(rows) {
  return rows.map(row => {
    if (typeof row.Query !== 'string') throw new Error('Invalid related keyword');
    return { keyword: row.Query, impressions: count(row.Impressions) };
  }).slice(0, 20);
}

function logDetail(value, apiKey) {
  if (typeof value !== 'string') return '-';
  return value.replace(/https?:\/\/\S+/gi, '[redacted]').replaceAll(apiKey, '[redacted]')
    .replace(/[\r\n\u2028\u2029]+/g, ' ').trim().slice(0, 200) || '-';
}

export function createBing({ db, env, clock = Date.now, http = fetch, wait = sleep }) {
  const configured = Boolean(env.BING_WEBMASTER_API_KEY && env.BING_SITE_URL);
  const read = db.prepare('SELECT data, fetched_at FROM keyword_stats WHERE keyword=?');
  const save = db.prepare(`INSERT INTO keyword_stats(keyword,data,fetched_at) VALUES (?,?,?)
    ON CONFLICT(keyword) DO UPDATE SET data=excluded.data, fetched_at=excluded.fetched_at`);
  let queue = Promise.resolve(), lastCall = -Infinity;

  async function request(method, params, signal = AbortSignal.timeout(30000), parseKeywordRows) {
    const apiKey = env.BING_WEBMASTER_API_KEY;
    function failure(reason, body) {
      if (parseKeywordRows) {
        const code = body?.ErrorCode;
        console.error('bing keyword failed', method, reason,
          Number.isFinite(code) ? code : logDetail(code, apiKey), logDetail(body?.Message, apiKey));
      }
      return new Error('Bing upstream failed');
    }

    let res;
    try {
      const url = new URL('https://ssl.bing.com/webmaster/api.svc/json/' + method);
      url.search = new URLSearchParams({ ...params, apikey: apiKey });
      res = await http(url.href, { headers: { Accept: 'application/json' }, signal, redirect: 'error' });
    } catch { throw failure('network'); }
    let body;
    if (res.ok || parseKeywordRows) {
      try { body = await res.json(); }
      catch (error) {
        if (res.ok) throw failure(error instanceof SyntaxError ? 'shape' : 'network');
      }
    }
    if (!res.ok) throw failure(res.status, body);
    const rows = parseKeywordRows && body?.d === null ? [] : body?.d;
    if (!Array.isArray(rows)) throw failure('shape', body);
    if (!parseKeywordRows) return rows;
    try { return parseKeywordRows(rows); }
    catch { throw failure('shape', body); }
  }

  async function queryStats(start, end) {
    const stats = await request('GetQueryStats', { siteUrl: env.BING_SITE_URL });
    const queries = new Map();
    let dataThrough = null;
    for (const stat of stats) {
      const date = weekDate(stat.Date);
      if (date > end) continue;
      if (dataThrough === null || date > dataThrough) dataThrough = date;
      if (date < start) continue;
      const query = stat.Query;
      if (typeof query !== 'string') throw new Error('Invalid Bing query');
      const row = queries.get(query) ?? { query, clicks: 0, impressions: 0, weight: 0, weightedPosition: 0 };
      row.clicks += count(stat.Clicks);
      const impressions = count(stat.Impressions);
      row.impressions += impressions;
      if (Number.isFinite(stat.AvgImpressionPosition) && stat.AvgImpressionPosition >= 0) {
        row.weight += impressions;
        row.weightedPosition += impressions * stat.AvgImpressionPosition;
      }
      queries.set(query, row);
    }
    const rows = [...queries.values()].map(({ weight, weightedPosition, ...row }) => ({
      ...row, position: weight ? weightedPosition / weight : null,
    })).sort((a, b) => b.impressions - a.impressions);
    return { dataThrough, rows };
  }

  async function researchRequest(method, params, signal, parseRows, startBefore = Infinity) {
    const delay = lastCall + 300 - clock();
    if (delay > 0) await wait(delay);
    const now = clock();
    if (now >= startBefore) return null;
    lastCall = now;
    return request(method, params, signal, parseRows);
  }

  async function research(keyword, startBefore, signal) {
    const params = { q: keyword, country: 'us', language: 'en-US' };
    const history = await researchRequest('GetKeywordStats', params, signal, keywordHistory, startBefore);
    if (history === null) return null;
    const { dates, impressions } = history;
    const now = clock();
    const start = dates[0] ?? isoDay(now - 27 * day);
    const end = dates.length ? isoDay(Math.min(now, Date.parse(dates.at(-1)) + 6 * day)) : isoDay(now);
    const related = await researchRequest('GetRelatedKeywords', {
      ...params, startDate: start + 'T00:00:00', endDate: end + 'T00:00:00',
    }, signal, relatedKeywords);
    return { weeks: dates.length, impressions, related };
  }

  async function resolveKeywords(terms, startBefore, signal) {
    const results = [];
    let fetched = 0;
    for (const keyword of terms) {
      const cached = read.get(keyword);
      const row = { keyword, impressions: null, weeks: 0, related: [], fetchedAt: null, pending: false, error: null };
      if (cached && clock() - Date.parse(cached.fetched_at) < 7 * day) {
        Object.assign(row, JSON.parse(cached.data), { fetchedAt: cached.fetched_at });
      } else if (fetched >= 20 || clock() >= startBefore) {
        row.pending = true;
      } else {
        fetched++;
        let stats;
        try {
          stats = await research(keyword, startBefore, signal);
          row.pending = stats === null;
        } catch { row.error = 'upstream_error'; }
        if (stats) {
          row.fetchedAt = new Date(clock()).toISOString();
          save.run(keyword, JSON.stringify(stats), row.fetchedAt);
          Object.assign(row, stats);
        }
      }
      results.push(row);
    }
    return { configured, results };
  }

  function keywords(input) {
    const startBefore = clock() + 15000;
    const terms = input?.keywords;
    const normalize = term => typeof term === 'string' ? term.trim().toLowerCase() : '';
    if (!Array.isArray(terms) || terms.length < 1 || terms.length > 50 ||
        terms.some(term => !/^[a-z0-9][a-z0-9 .'/§-]{1,79}$/.test(normalize(term)))) {
      throw Object.assign(new Error('Invalid keywords'), { code: 'bad_request' });
    }
    if (!configured) return { configured };
    const unique = [...new Set(terms.map(normalize))];
    // An in-flight keyword can finish after the start budget, within nginx's 30-second timeout.
    const signal = AbortSignal.timeout(25000);
    // Serialize requests as well as terms so two tabs cannot miss the same cache entry.
    const result = queue.then(() => resolveKeywords(unique, startBefore, signal));
    queue = result.catch(() => {});
    return result;
  }
  return { configured, queryStats, keywords };
}
