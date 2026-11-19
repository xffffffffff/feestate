import { readFileSync } from 'node:fs';
import { createSign } from 'node:crypto';

const events = new Set(['checker_first_input','check_started','report_generated','report_copied','report_printed','listing_checked','draft_printed','checkout_started','checkout_payable','purchase_completed']);
const base64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const metric = (row, i) => Number(row?.metricValues?.[i]?.value || 0);
const dimension = (row, i) => row?.dimensionValues?.[i]?.value || '';
const day = value => /^\d{8}$/.test(value) ? `${value.slice(0,4)}-${value.slice(4,6)}-${value.slice(6)}` : value;
export function createTraffic({ env, clock = () => Date.now(), http = fetch }) {
  const configured = Boolean(env.GA4_PROPERTY_ID && env.GA4_CREDENTIALS_FILE);
  const cache = new Map(); let token = null, tokenExpiry = 0, pendingToken = null;
  async function json(url, options) {
    const response = await http(url, { ...options, signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error('Analytics upstream failed');
    return response.json();
  }
  async function accessToken() {
    if (token && clock() < tokenExpiry - 60000) return token;
    if (pendingToken) return pendingToken;
    pendingToken = exchangeToken();
    try { return await pendingToken; } finally { pendingToken = null; }
  }
  async function exchangeToken() {
    const credentials = JSON.parse(readFileSync(env.GA4_CREDENTIALS_FILE, 'utf8'));
    const now = Math.floor(clock() / 1000);
    const message = `${base64({ alg: 'RS256', typ: 'JWT' })}.${base64({ iss: credentials.client_email, scope: 'https://www.googleapis.com/auth/analytics.readonly', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
    const signer = createSign('RSA-SHA256'); signer.update(message); signer.end();
    const assertion = `${message}.${signer.sign(credentials.private_key).toString('base64url')}`;
    const result = await json('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString() });
    if (!result.access_token) throw new Error('Analytics token unavailable');
    token = result.access_token; tokenExpiry = clock() + Number(result.expires_in || 3600) * 1000;
    return token;
  }
  async function report(range, dimensions, metrics, limit) {
    return json(`https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(env.GA4_PROPERTY_ID)}:runReport`, {
      method: 'POST', headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ dateRanges: [{ startDate: range, endDate: 'today' }], dimensions: dimensions.map(name => ({ name })), metrics: metrics.map(name => ({ name })), ...(limit ? { limit: String(limit) } : {}) }),
    });
  }
  return async range => {
    if (!configured) return { configured: false };
    if (cache.has(range) && clock() - cache.get(range).time < 600000) return cache.get(range).value;
    const start = range === '7d' ? '6daysAgo' : range === '28d' ? '27daysAgo' : '89daysAgo';
    const [totals, byDay, topPages, sources, eventRows] = await Promise.all([
      report(start, [], ['screenPageViews','sessions','totalUsers']),
      report(start, ['date'], ['screenPageViews','sessions']),
      report(start, ['pagePath'], ['screenPageViews'], 20),
      report(start, ['sessionSource','sessionMedium'], ['sessions'], 20),
      report(start, ['eventName'], ['eventCount'], 1000),
    ]);
    const value = { configured: true, range,
      totals: { pageViews: metric(totals.rows?.[0], 0), sessions: metric(totals.rows?.[0], 1), users: metric(totals.rows?.[0], 2) },
      byDay: (byDay.rows || []).map(row => ({ date: day(dimension(row, 0)), pageViews: metric(row, 0), sessions: metric(row, 1) })).sort((a,b) => a.date.localeCompare(b.date)),
      topPages: (topPages.rows || []).slice(0,20).map(row => ({ path: dimension(row, 0), pageViews: metric(row, 0) })),
      sources: (sources.rows || []).slice(0,20).map(row => ({ source: dimension(row, 0), medium: dimension(row, 1), sessions: metric(row, 0) })),
      events: (eventRows.rows || []).filter(row => events.has(dimension(row, 0))).map(row => ({ name: dimension(row, 0), count: metric(row, 0) })),
    };
    cache.set(range, { time: clock(), value }); return value;
  };
}
