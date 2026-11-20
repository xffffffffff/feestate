import { createGoogleAuth } from './google-auth.js';

const events = new Set(['checker_first_input','check_started','report_generated','report_copied','report_printed','listing_checked','draft_printed','checkout_started','checkout_payable','purchase_completed']);
const landingDimensions = ['landingPage', 'sessionSource', 'sessionMedium'];
const conversions = new Map([['check_started', 'checks'], ['checkout_started', 'checkouts'], ['purchase_completed', 'purchases']]);
const metric = (row, i) => Number(row?.metricValues?.[i]?.value || 0);
const dimension = (row, i) => row?.dimensionValues?.[i]?.value || '';
const day = value => /^\d{8}$/.test(value) ? `${value.slice(0,4)}-${value.slice(4,6)}-${value.slice(6)}` : value;
function landingPages(sessions, events) {
  const pages = new Map();
  function page(row) {
    const [path, source, medium] = landingDimensions.map((_, i) => dimension(row, i));
    const key = JSON.stringify([path, source, medium]);
    if (!pages.has(key)) pages.set(key, { path, source, medium, sessions: 0, checks: 0, checkouts: 0, purchases: 0 });
    return pages.get(key);
  }
  for (const row of sessions.rows ?? []) page(row).sessions += metric(row, 0);
  for (const row of events) {
    const field = conversions.get(dimension(row, 3));
    if (field) page(row)[field] += metric(row, 0);
  }
  return [...pages.values()].sort((a, b) => b.sessions - a.sessions).slice(0, 200);
}

export function createTraffic({ env, clock = Date.now, http = fetch, accessToken = createGoogleAuth({ env, clock, http }) }) {
  const configured = Boolean(env.GA4_PROPERTY_ID && env.GA4_CREDENTIALS_FILE);
  const cache = new Map();
  async function json(url, options) {
    const response = await http(url, { ...options, signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error('Analytics upstream failed');
    return response.json();
  }
  async function report(range, dimensions, metrics, limit, options = {}) {
    return json(`https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(env.GA4_PROPERTY_ID)}:runReport`, {
      method: 'POST', headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ dateRanges: [{ startDate: range, endDate: 'today' }], dimensions: dimensions.map(name => ({ name })), metrics: metrics.map(name => ({ name })), ...(limit ? { limit: String(limit) } : {}), ...options }),
    });
  }
  async function landingEvents(start) {
    const rows = [];
    const dimensions = [...landingDimensions, 'eventName'];
    const options = {
      dimensionFilter: { filter: { fieldName: 'eventName', inListFilter: { values: [...conversions.keys()], caseSensitive: true } } },
      orderBys: dimensions.map(dimensionName => ({ dimension: { dimensionName } })),
    };
    // Event-only landing pages can appear anywhere in this report.
    let result;
    do {
      result = await report(start, dimensions, ['eventCount'], 10000, { ...options, offset: String(rows.length) });
      if (!result.rows?.length) break;
      rows.push(...result.rows);
    } while (rows.length < result.rowCount);
    return rows;
  }
  return async range => {
    if (!configured) return { configured: false };
    if (cache.has(range) && clock() - cache.get(range).time < 600000) return cache.get(range).value;
    const start = range === '7d' ? '6daysAgo' : range === '28d' ? '27daysAgo' : '89daysAgo';
    const [totals, byDay, topPages, sources, eventRows, landingSessions, landingConversions] = await Promise.all([
      report(start, [], ['screenPageViews','sessions','totalUsers']),
      report(start, ['date'], ['screenPageViews','sessions']),
      report(start, ['pagePath'], ['screenPageViews'], 20),
      report(start, ['sessionSource','sessionMedium'], ['sessions'], 20),
      report(start, ['eventName'], ['eventCount'], 1000),
      report(start, landingDimensions, ['sessions'], 200, { orderBys: [{ metric: { metricName: 'sessions' }, desc: true }] }),
      landingEvents(start),
    ]);
    const value = { configured: true, range,
      totals: { pageViews: metric(totals.rows?.[0], 0), sessions: metric(totals.rows?.[0], 1), users: metric(totals.rows?.[0], 2) },
      byDay: (byDay.rows || []).map(row => ({ date: day(dimension(row, 0)), pageViews: metric(row, 0), sessions: metric(row, 1) })).sort((a,b) => a.date.localeCompare(b.date)),
      topPages: (topPages.rows || []).slice(0,20).map(row => ({ path: dimension(row, 0), pageViews: metric(row, 0) })),
      sources: (sources.rows || []).slice(0,20).map(row => ({ source: dimension(row, 0), medium: dimension(row, 1), sessions: metric(row, 0) })),
      landingPages: landingPages(landingSessions, landingConversions),
      events: (eventRows.rows || []).filter(row => events.has(dimension(row, 0))).map(row => ({ name: dimension(row, 0), count: metric(row, 0) })),
    };
    cache.set(range, { time: clock(), value }); return value;
  };
}
