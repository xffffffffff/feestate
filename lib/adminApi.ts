'use client';

import { API_BASE } from './site';

// Client for the admin console endpoints. Contract: docs/admin-api.md.
// Access is enforced by Cloudflare Access in front of /admin and /api/admin; the browser sends
// the Access cookie automatically on same-origin requests, the backend checks the JWT.

export class AdminError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/admin${path}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new AdminError(0, 'network', 'The server could not be reached.');
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
  if (!res.ok) throw new AdminError(res.status, data.error ?? 'server_error', data.message ?? `Request failed (${res.status}).`);
  return data as T;
}

export interface Banner {
  enabled: boolean;
  text: string;
  tone: 'info' | 'warn';
  linkUrl: string | null;
  linkLabel: string | null;
  /** v1.2: ISO instant the banner stops showing, or null. */
  endsAt: string | null;
}
export interface Links {
  waitlist: string | null;
  alerts: string | null;
  feedback: string | null;
}
export interface Promo {
  enabled: boolean;
  label: string;
  priceCents: number;
  products: string[];
  startsAt: string | null;
  endsAt: string | null;
}
export interface Settings {
  prices: { pack: number; portfolio: number };
  promo: Promo;
  salesEnabled: boolean;
  restoreEnabled: boolean;
  productsOnSale: string[];
  portfolioVisible: boolean;
  banner: Banner;
  links: Links;
  stripeConfigured: boolean;
  resendConfigured: boolean;
  gaConfigured: boolean;
  /** v1.3 */
  gscConfigured?: boolean;
  bingConfigured?: boolean;
  /** v1.5 */
  indexNowConfigured?: boolean;
  monitorAlertsTo: string | null;
}
export type SettingsPatch = Partial<
  Pick<Settings, 'salesEnabled' | 'restoreEnabled' | 'productsOnSale' | 'portfolioVisible' | 'banner' | 'links' | 'prices' | 'promo'>
>;

export interface Sales {
  range: { from: string; to: string };
  /** v1.2: refunds are what Stripe reported, by refund date; a revoke is not a refund. */
  totals: {
    paidOrders: number;
    grossCents: number;
    refundedOrders: number;
    refundedCents: number;
    netCents?: number;
    revokedOrders?: number;
    disputedOrders?: number;
  };
  byProduct: { product: string; paidOrders: number; grossCents: number }[];
  byDay: { date: string; paidOrders: number; grossCents: number }[];
  allTime: { paidOrders: number; paidOrdersLast12Months: number };
}

export interface Order {
  id: string;
  product: string;
  email: string;
  status: string;
  amountCents: number;
  currency: string;
  createdAt: string;
  paidAt: string | null;
  /** v1.2 */
  accessRevokedAt?: string | null;
  revokeReason?: 'admin' | 'refund' | 'dispute' | 'legacy' | null;
  refundedCents?: number;
  refundedAt?: string | null;
  disputedAt?: string | null;
}

export type TrafficRange = '7d' | '28d' | '90d';
export type Traffic =
  | { configured: false }
  | {
      configured: true;
      range: TrafficRange;
      totals: { pageViews: number; sessions: number; users: number };
      byDay: { date: string; pageViews: number; sessions: number }[];
      topPages: { path: string; pageViews: number }[];
      sources: { source: string; medium: string; sessions: number }[];
      events: { name: string; count: number }[];
      /** v1.3: landing page × source × medium, GA4 counts (purchases undercount real orders). */
      landingPages?: LandingPageRow[];
    };

export interface LandingPageRow {
  path: string;
  source: string;
  medium: string;
  sessions: number;
  checks: number;
  checkouts: number;
  purchases: number;
}

// ---- v1.3: search data, competitor pages and page ideas (docs/admin-api.md)

export type SearchRange = '28d' | '90d';
type SourceState = { configured: false } | { configured: true; error: 'upstream_error' };
export interface GoogleRow {
  query: string;
  /** URL path only. */
  page: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}
export interface BingRow {
  query: string;
  clicks: number;
  impressions: number;
  position: number | null;
}
export interface Search {
  range: SearchRange;
  fetchedAt: string;
  google:
    | SourceState
    | {
        configured: true;
        error?: undefined;
        dataThrough: string;
        rows: GoogleRow[];
        previous: { query: string; clicks: number; impressions: number; position: number }[];
      };
  /** `dataThrough` is null when Bing has no weeks yet. */
  bing: SourceState | { configured: true; error?: undefined; dataThrough: string | null; rows: BingRow[] };
}

export interface KeywordResult {
  keyword: string;
  impressions: number | null;
  weeks: number;
  related: { keyword: string; impressions: number }[];
  fetchedAt: string | null;
  pending: boolean;
  error: null | 'upstream_error';
}
export type Keywords = { configured: false } | { configured: true; results: KeywordResult[] };

export interface CompetitorSource {
  id: string;
  label: string;
  url: string;
  fetchedAt: string | null;
  error: string | null;
  title: string | null;
  headings: { level: 1 | 2 | 3; text: string }[];
  questions: string[];
  /** v1.7: added by the owner (can be removed), not one of the fixed sources. */
  added?: boolean;
}

// ---- v1.7: AI citations (docs/admin-api.md "AI citations")

export type AiEngine = 'perplexity' | 'openai' | 'gemini';
export interface AiCitation {
  /** Null when Gemini's redirect could not be resolved; `domain` then comes from Gemini's title. */
  url: string | null;
  /** Lower case, without a leading `www.`. */
  domain: string;
  title: string | null;
}
export interface AiAnswer {
  id: number;
  questionId: string;
  /** The text actually asked (compare runs only on the same text). */
  question: string;
  engine: AiEngine;
  model: string | null;
  askedAt: string;
  error: null | 'upstream_error' | 'timeout' | 'empty';
  /** The answer text names FeeState. */
  named: boolean;
  citations: AiCitation[];
  searches: string[];
}
export interface AiAnswerDetail extends AiAnswer {
  runId: number;
  text: string | null;
}
export interface AiRun {
  id: number;
  startedAt: string;
  finishedAt: string | null;
  status: 'done' | 'interrupted';
  trigger: 'schedule' | 'manual';
  answers: AiAnswer[];
}
export interface AiRunning {
  id: number;
  startedAt: string;
  trigger: 'schedule' | 'manual';
  done: number;
  total: number;
}
export interface AiQuestion {
  id: string;
  text: string;
  /** Site path of the page meant to answer it, or null when the site has none. */
  target: string | null;
}
export interface AiCitedPage {
  url: string;
  checkedAt: string | null;
  mentions: boolean | null;
  links: boolean | null;
  error: string | null;
}
export interface AiCitations {
  engines: { id: AiEngine; configured: boolean; model: string }[];
  questions: AiQuestion[];
  running: AiRunning | null;
  nextDueAt: string | null;
  /** Newest first, at most 8. */
  runs: AiRun[];
  pages: AiCitedPage[];
}

/** v1.4: Search Console URL Inspection for one site path. */
export interface InspectionResult {
  path: string;
  verdict: 'PASS' | 'PARTIAL' | 'FAIL' | 'NEUTRAL' | 'VERDICT_UNSPECIFIED' | null;
  coverageState: string | null;
  indexingState: string | null;
  robotsTxtState: string | null;
  pageFetchState: string | null;
  lastCrawlTime: string | null;
  googleCanonical: string | null;
  userCanonical: string | null;
  inspectedAt: string | null;
  pending: boolean;
  error: null | 'upstream_error';
}
export type Inspections = { configured: false } | { configured: true; results: InspectionResult[] };

/** v1.5: IndexNow submissions of new or changed sitemap URLs. */
export interface IndexNowRun {
  at: string;
  status: 'submitted' | 'nothing_due' | 'error';
  submitted: number;
  urls: string[];
  error: string | null;
}
export type IndexNow = { configured: false } | { configured: true; keyLocation: string; tracked: number; runs: IndexNowRun[] };

export type IdeaStatus = 'planned' | 'later' | 'rejected' | 'done';
export interface IdeaDecision {
  key: string;
  status: IdeaStatus;
  note: string;
  updatedAt: string;
}

export interface MonitorSource {
  id: string;
  label: string;
  url: string;
  kind: 'html' | 'pdf' | 'json';
  lastCheckedAt: string | null;
  lastChangedAt: string | null;
  lastError: string | null;
  failures: number;
  openEvents: number;
}
export interface MonitorEvent {
  id: string;
  sourceId: string;
  detectedAt: string;
  status: 'new' | 'reviewed';
  note: string | null;
  reviewedAt: string | null;
}
export interface Monitor {
  sources: MonitorSource[];
  events: MonitorEvent[];
}
export interface MonitorEventDetail extends MonitorEvent {
  diff: string | null;
  oldHash: string | null;
  newHash: string | null;
}

export const adminApi = {
  me: () => call<{ email: string }>('GET', '/me'),
  settings: () => call<Settings>('GET', '/settings'),
  saveSettings: (patch: SettingsPatch) => call<Settings>('PUT', '/settings', patch),
  sales: (from?: string, to?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    return call<Sales>('GET', `/sales${q.size ? `?${q}` : ''}`);
  },
  orders: (params: { status?: string; product?: string; q?: string; cursor?: string | null; limit?: number }) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') q.set(k, String(v));
    return call<{ orders: Order[]; nextCursor: string | null }>('GET', `/orders${q.size ? `?${q}` : ''}`);
  },
  revoke: (id: string) => call<{ order: Order }>('POST', `/orders/${encodeURIComponent(id)}/revoke`),
  traffic: (range: TrafficRange) => call<Traffic>('GET', `/traffic?range=${range}`),
  monitor: () => call<Monitor>('GET', '/monitor'),
  monitorEvent: (id: string) => call<MonitorEventDetail>('GET', `/monitor/events/${encodeURIComponent(id)}`),
  checkNow: () => call<Monitor>('POST', '/monitor/check'),
  review: (id: string, note: string) => call<MonitorEvent>('POST', `/monitor/events/${encodeURIComponent(id)}/review`, { note }),
  // v1.3
  search: (range: SearchRange) => call<Search>('GET', `/search?range=${range}`),
  keywords: (keywords: string[]) => call<Keywords>('POST', '/keywords', { keywords }),
  competitors: () => call<{ sources: CompetitorSource[] }>('GET', '/competitors'),
  checkCompetitors: () => call<{ sources: CompetitorSource[] }>('POST', '/competitors/check'),
  ideas: () => call<{ decisions: IdeaDecision[] }>('GET', '/ideas'),
  inspect: (paths: string[]) => call<Inspections>('POST', '/inspect', { paths }),
  indexNow: () => call<IndexNow>('GET', '/indexnow'),
  submitIndexNow: () => call<IndexNow>('POST', '/indexnow/submit'),
  decide: (key: string, status: IdeaStatus, note: string) =>
    call<{ decision: IdeaDecision }>('PUT', `/ideas/${encodeURIComponent(key)}`, { status, note }),
  // v1.7
  aiCitations: () => call<AiCitations>('GET', '/ai-citations'),
  aiAnswer: (id: number) => call<AiAnswerDetail>('GET', `/ai-citations/answers/${id}`),
  runAiCitations: () => call<{ running: AiRunning }>('POST', '/ai-citations/run'),
  addCompetitor: (url: string, label?: string) =>
    call<{ sources: CompetitorSource[] }>('POST', '/competitors/sources', label ? { url, label } : { url }),
  removeCompetitor: (id: string) => call<{ sources: CompetitorSource[] }>('DELETE', `/competitors/sources/${encodeURIComponent(id)}`),
};

export const usd = (cents: number) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : '—');
