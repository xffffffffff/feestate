const day = 86400000;
const isoDay = time => new Date(time).toISOString().slice(0, 10);

export function createSearch({ env, clock = Date.now, http = fetch, accessToken, bing }) {
  const gscConfigured = Boolean(env.GSC_SITE_URL && env.GA4_CREDENTIALS_FILE);
  const cache = new Map();

  async function googleRows(startDate, endDate, withPage) {
    const url = 'https://www.googleapis.com/webmasters/v3/sites/' + encodeURIComponent(env.GSC_SITE_URL) + '/searchAnalytics/query';
    const response = await http(url, {
      method: 'POST', headers: { Authorization: 'Bearer ' + await accessToken(), 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(30000), redirect: 'error',
      body: JSON.stringify({ startDate, endDate, dimensions: withPage ? ['query', 'page'] : ['query'], dataState: 'final', rowLimit: 5000 }),
    });
    if (!response.ok) throw new Error('Search Console upstream failed');
    const { rows = [] } = await response.json();
    return rows.map(({ keys, clicks, impressions, ctr, position }) => {
      if (typeof keys?.[0] !== 'string' || ![clicks, impressions, position].every(Number.isFinite)) throw new Error('Invalid Google row');
      if (!withPage) return { query: keys[0], clicks, impressions, position };
      if (!Number.isFinite(ctr)) throw new Error('Invalid Google CTR');
      return { query: keys[0], page: new URL(keys[1]).pathname, clicks, impressions, ctr, position };
    }).sort((a, b) => b.impressions - a.impressions);
  }

  async function googleStats(now, days) {
    const end = now - 3 * day;
    const start = end - (days - 1) * day;
    const dataThrough = isoDay(end);
    const [rows, previous] = await Promise.all([
      googleRows(isoDay(start), dataThrough, true),
      googleRows(isoDay(start - days * day), isoDay(start - day), false),
    ]);
    return { rows, previous, dataThrough };
  }

  // Cache each provider separately to allow immediate retries after a partial failure.
  function source(key, configured, load) {
    const existing = cache.get(key);
    if (existing && clock() < existing.expires) return existing.promise;
    const entry = { expires: Infinity };
    entry.promise = Promise.resolve().then(async () => {
      const value = configured ? { configured, ...await load() } : { configured };
      const time = clock();
      entry.expires = time + 6 * 3600000;
      return { time, value };
    }).catch(() => {
      cache.delete(key);
      return { time: clock(), value: { configured, error: 'upstream_error' } };
    });
    cache.set(key, entry);
    return entry.promise;
  }

  async function report(range) {
    const now = clock(), days = range === '28d' ? 28 : 90;
    const [google, bingData] = await Promise.all([
      source('google' + range, gscConfigured, () => googleStats(now, days)),
      source('bing' + range, bing.configured, () => bing.queryStats(isoDay(now - (days - 1) * day), isoDay(now))),
    ]);
    return { range, fetchedAt: new Date(Math.max(google.time, bingData.time)).toISOString(),
      google: google.value, bing: bingData.value };
  }
  return { gscConfigured, report };
}
