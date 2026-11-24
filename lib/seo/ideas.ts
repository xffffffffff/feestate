// Page ideas: turns search data, keyword research, competitor outlines and GA4 landing pages into
// a ranked list of pages to add or improve. Fixed rules, no AI model; every idea carries the
// numbers it was built from, and the score's parts are shown, so the owner can judge it.
// Ideas are suggestions only. A chosen idea goes through the normal content process (rules JSON,
// cases, changelog, menu, smoke list, review byline); nothing here writes or publishes content.
// Contract for the data: docs/admin-api.md, "Search data and page ideas (v1.3)".

import type { CompetitorSource, IdeaDecision, InspectionResult, KeywordResult, LandingPageRow, Search } from '@/lib/adminApi';
import { AUDIENCE_TERMS, DOMAIN_RE, FEE_TERMS, OTHER_SCOPES, PLACES, TOPIC_TERMS, classify, normalize, similarity, type Classified } from './terms';
import type { InventoryPage, SiteInventory } from './types';

export type IdeaKind = 'new-page' | 'new-local' | 'faq' | 'improve' | 'competitor' | 'other-state';
export type IdeaFlag = 'name-only' | 'legal-research' | 'partly-covered' | 'hidden-page' | 'tenant-audience' | 'out-of-scope' | 'competitor-only';
export type EvidenceSource = 'google' | 'bing' | 'bing-keyword' | 'competitor';

export interface Evidence {
  text: string;
  source: EvidenceSource;
  impressions: number | null;
  clicks: number | null;
  position: number | null;
  /** Google: the site page that showed for it. Competitor: the competitor's label. */
  where?: string;
  /** Google: impressions in the period before, when Google has data for it (v1.4). */
  previous?: number | null;
}

export interface Idea {
  key: string;
  kind: IdeaKind;
  title: string;
  /** Suggested slug for a new page. */
  slug?: string;
  /** The existing page the idea is about, or the page searchers land on today. */
  page?: string;
  /** Pages that already touch the subject. */
  coveredBy: string[];
  flags: IdeaFlag[];
  evidence: Evidence[];
  totals: { google: number; bing: number; keyword: number; competitors: number; clicks: number };
  /** trend: 1 + growth of Google impressions over the period before (1 when there is no earlier data). */
  parts: { demand: number; opportunity: number; value: number; trend: number; risk: number };
  score: number;
  /** Too little data to act on yet. */
  watch: boolean;
  /** For improve ideas: what is wrong, in one line. */
  note?: string;
  decision?: IdeaDecision;
}

export interface IdeasInput {
  inventory: SiteInventory;
  search?: Search | null;
  keywords?: KeywordResult[];
  competitors?: CompetitorSource[];
  landingPages?: LandingPageRow[];
  decisions?: IdeaDecision[];
  /** v1.4: Google's index status for the site's pages. */
  inspections?: InspectionResult[];
}

export interface RisingQuery {
  query: string;
  /** The site page Google showed most for it. */
  page?: string;
  now: number;
  before: number;
  position: number;
}

/** Where a query went: left out, into an idea, or onto a page the site already has. */
export type QueryRoute =
  | { kind: 'brand' }
  | { kind: 'unrelated' }
  /** Relevant words, but no fee, topic, place or audience the term lists know. */
  | { kind: 'no-subject' }
  | { kind: 'idea'; key: string }
  /** A question the page (or the FAQ) already answers. */
  | { kind: 'answered'; page?: string }
  /** The subject already has its own page. */
  | { kind: 'has-page'; page: string };

/** What a Google search says about the page it showed, for the Google searches tab. */
export type SearchVerdict = 'skip' | 'needs-page' | 'wrong-page' | 'little-data' | 'snippet' | 'fine' | 'page-two' | 'not-chosen';

/** One Google row (a search and the page Google showed for it), with where it went and what to do. */
export interface SearchRow {
  query: string;
  page: string;
  impressions: number;
  clicks: number;
  /** 0–1, as Google reports it. */
  ctr: number;
  position: number;
  route: QueryRoute;
  /** The page the site has for this search's subject, when it has one. */
  dedicated?: string;
  verdict: SearchVerdict;
  /** Why, in one line. */
  note: string;
}

export interface IdeasResult {
  ideas: Idea[];
  /** Every Google row, most impressions first (the console's Google searches tab). */
  searches: SearchRow[];
  /** Google queries new in this period, or with at least twice the impressions of the period before. */
  rising: RisingQuery[];
  /** False while Google has no data for the period before (the site is newer than two periods). */
  trendAvailable: boolean;
  stats: { queries: number; unrelated: number; brand: number; competitorItems: number };
}

export const KIND_LABEL: Record<IdeaKind, string> = {
  'new-page': 'New page',
  'new-local': 'New local page',
  faq: 'Add a question to a page',
  improve: 'Improve a page',
  competitor: 'Competitor covers it',
  'other-state': 'Outside Illinois',
};

export const FLAG_TEXT: Record<IdeaFlag, string> = {
  'name-only':
    'A fee’s name does not decide the result. The page has to explain the outcome by what the fee pays for, taken from the rules data.',
  'legal-research': 'Not researched yet. Check the local ordinance against its source before writing anything.',
  'partly-covered': 'Partly answered already on the pages listed.',
  'hidden-page': 'A page for this exists but is hidden from search (noindex).',
  'tenant-audience': 'Tenant searches. The site is written for landlords; consider the tenants page first.',
  'out-of-scope': 'Not about Illinois. Useful when choosing the next state.',
  'competitor-only': 'Seen only on competitor pages; no search data yet.',
};

// ---------------------------------------------------------------- helpers

/** FNV-1a, 8 hex digits: a short stable key part. */
export function hash8(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export function pathOf(page: string): string {
  let p = page;
  try {
    if (/^https?:/i.test(p)) p = new URL(p).pathname;
  } catch {
    // keep as is
  }
  p = p.split(/[?#]/)[0] || '/';
  if (!p.startsWith('/')) p = `/${p}`;
  if (!p.endsWith('/') && !/\.[a-z0-9]+$/i.test(p)) p = `${p}/`;
  return p;
}

const AI_SOURCE = /(chatgpt|openai|perplexity|copilot|gemini|claude\.ai|you\.com|phind)/i;
export const isAiSource = (source: string) => AI_SOURCE.test(source);

export interface LandingSummary {
  path: string;
  sessions: number;
  aiSessions: number;
  checks: number;
  checkouts: number;
  purchases: number;
}

/** GA4 landing-page rows summed per page, most sessions first. */
export function landingSummary(rows: LandingPageRow[] = []): LandingSummary[] {
  const by = new Map<string, LandingSummary>();
  for (const r of rows) {
    const path = r.path === '(not set)' ? r.path : pathOf(r.path);
    const s = by.get(path) ?? { path, sessions: 0, aiSessions: 0, checks: 0, checkouts: 0, purchases: 0 };
    s.sessions += r.sessions;
    if (isAiSource(r.source)) s.aiSessions += r.sessions;
    s.checks += r.checks;
    s.checkouts += r.checkouts;
    s.purchases += r.purchases;
    by.set(path, s);
  }
  return [...by.values()].sort((a, b) => b.sessions - a.sessions || a.path.localeCompare(b.path));
}

/** Rough click-through rate expected at an average position (organic results, no rich result). */
export function expectedCtr(position: number): number {
  if (position <= 1.5) return 0.28;
  if (position <= 2.5) return 0.15;
  if (position <= 3.5) return 0.1;
  if (position <= 4.5) return 0.07;
  if (position <= 5.5) return 0.05;
  if (position <= 10.5) return 0.03;
  return 0.01;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (label: string) => (label.endsWith('s') ? label : `${label}s`);

// ---------------------------------------------------------------- the query pool

interface Entry {
  text: string;
  cls: Classified;
  google: number;
  googleClicks: number;
  googlePosSum: number;
  bing: number;
  bingClicks: number;
  bingPosSum: number;
  bingPosImpr: number;
  keyword: number;
  competitors: Set<string>;
  pages: Map<string, number>;
  /** Google impressions in the period before. */
  prevGoogle: number;
}

function pool(input: IdeasInput) {
  const entries = new Map<string, Entry>();
  const get = (text: string) => {
    const n = normalize(text);
    if (!n) return null;
    let e = entries.get(n);
    if (!e) {
      e = {
        text: text.trim(),
        cls: classify(text),
        google: 0,
        googleClicks: 0,
        googlePosSum: 0,
        bing: 0,
        bingClicks: 0,
        bingPosSum: 0,
        bingPosImpr: 0,
        keyword: 0,
        competitors: new Set(),
        pages: new Map(),
        prevGoogle: 0,
      };
      entries.set(n, e);
    }
    return e;
  };
  const g = input.search?.google;
  let previousTotal = 0;
  if (g && g.configured && !g.error) {
    for (const r of g.rows) {
      const e = get(r.query);
      if (!e) continue;
      e.google += r.impressions;
      e.googleClicks += r.clicks;
      e.googlePosSum += r.position * r.impressions;
      const p = pathOf(r.page);
      e.pages.set(p, (e.pages.get(p) ?? 0) + r.impressions);
    }
    // The period before: only for queries seen now (a query that faded is not an idea).
    for (const r of g.previous) {
      previousTotal += r.impressions;
      const e = entries.get(normalize(r.query));
      if (e) e.prevGoogle += r.impressions;
    }
  }
  const b = input.search?.bing;
  if (b && b.configured && !b.error) {
    for (const r of b.rows) {
      const e = get(r.query);
      if (!e) continue;
      e.bing += r.impressions;
      e.bingClicks += r.clicks;
      if (r.position !== null && r.position > 0) {
        e.bingPosSum += r.position * r.impressions;
        e.bingPosImpr += r.impressions;
      }
    }
  }
  for (const k of input.keywords ?? []) {
    if (k.impressions) {
      const e = get(k.keyword);
      if (e) e.keyword = Math.max(e.keyword, k.impressions);
    }
    for (const r of k.related) {
      const e = get(r.keyword);
      if (e) e.keyword = Math.max(e.keyword, r.impressions);
    }
  }
  let competitorItems = 0;
  for (const c of input.competitors ?? []) {
    const items = [...c.headings.filter((h) => h.level > 1).map((h) => h.text), ...c.questions];
    for (const text of new Set(items)) {
      const cls = classify(text);
      // Competitor pages also carry site chrome ("Key takeaways", "How can we help you?", "What's
      // next?"): keep a heading only if it names a fee, topic, place or audience, or is a question
      // about rental fees.
      if (!(cls.fee || cls.topic || cls.place || cls.audience || (cls.question && DOMAIN_RE.test(cls.normalized)))) continue;
      const e = get(text);
      if (!e) continue;
      e.competitors.add(c.label);
      competitorItems += 1;
    }
  }
  return { entries: [...entries.values()], competitorItems, trendAvailable: previousTotal > 0 };
}

const googlePos = (e: Entry) => (e.google ? e.googlePosSum / e.google : null);
const bingPos = (e: Entry) => (e.bingPosImpr ? e.bingPosSum / e.bingPosImpr : null);

function evidenceOf(e: Entry, trendKnown: boolean): Evidence[] {
  const out: Evidence[] = [];
  if (e.google) {
    const top = [...e.pages.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    out.push({ text: e.text, source: 'google', impressions: e.google, clicks: e.googleClicks, position: round1(googlePos(e) ?? 0), where: top, previous: trendKnown ? e.prevGoogle : null });
  }
  if (e.bing) out.push({ text: e.text, source: 'bing', impressions: e.bing, clicks: e.bingClicks, position: bingPos(e) === null ? null : round1(bingPos(e)!) });
  if (e.keyword) out.push({ text: e.text, source: 'bing-keyword', impressions: e.keyword, clicks: null, position: null });
  for (const label of e.competitors) out.push({ text: e.text, source: 'competitor', impressions: null, clicks: null, position: null, where: label });
  return out;
}

// ---------------------------------------------------------------- building ideas

interface Draft {
  key: string;
  kind: IdeaKind;
  title: string;
  slug?: string;
  page?: string;
  coveredBy: string[];
  flags: IdeaFlag[];
  entries: Entry[];
  opportunity: number;
  risk: number;
  note?: string;
  /** Improve ideas use page totals instead of entries. */
  pageTotals?: { google: number; clicks: number };
  /** Index problems: a fixed demand, since an unindexed page gets no searches to measure. */
  fixedDemand?: number;
}

const ILLINOIS = /\b(illinois|il)\b/;

export function buildIdeas(input: IdeasInput): IdeasResult {
  const pages = input.inventory.pages;
  const byPath = new Map(pages.map((p) => [p.path, p]));
  const faqPage = pages.find((p) => p.path === '/il/faq/');
  const landing = new Map(landingSummary(input.landingPages).map((s) => [s.path, s]));
  const { entries, competitorItems, trendAvailable } = pool(input);
  const inspected = new Map(
    (input.inspections ?? []).filter((r) => !r.pending && !r.error && r.verdict).map((r) => [pathOf(r.path), r]),
  );
  const stats = { queries: 0, unrelated: 0, brand: 0, competitorItems };

  const dedicatedFor = (kind: keyof InventoryPage['dedicated'], id: string) =>
    pages.filter((p) => p.dedicated[kind].includes(id));
  const mentionedBy = (kind: keyof InventoryPage['mentions'], id: string) =>
    pages.filter((p) => p.mentions[kind].includes(id) && !p.noindex).map((p) => p.path);

  const groups = new Map<string, Draft>();
  const questionDrafts: Draft[] = [];
  // Where each query went, and the page its subject has (for the Google searches tab).
  const routes = new Map<Entry, QueryRoute>();
  const ownPage = new Map<Entry, string>();
  const addTo = (draft: Draft, e: Entry) => {
    const existing = groups.get(draft.key);
    if (existing) existing.entries.push(e);
    else groups.set(draft.key, { ...draft, entries: [e] });
  };

  for (const e of entries) {
    const searched = e.google + e.bing + e.keyword > 0;
    if (searched) stats.queries += 1;
    const c = e.cls;
    if (c.brand) {
      stats.brand += 1;
      routes.set(e, { kind: 'brand' });
      continue;
    }
    if (!c.relevant && e.competitors.size === 0) {
      stats.unrelated += 1;
      routes.set(e, { kind: 'unrelated' });
      continue;
    }
    if (c.other && !ILLINOIS.test(c.normalized)) {
      routes.set(e, { kind: 'idea', key: `state:${c.other.id}` });
      addTo(
        {
          key: `state:${c.other.id}`,
          kind: 'other-state',
          title: `Searches about ${c.other.label}`,
          coveredBy: [],
          flags: ['out-of-scope'],
          entries: [],
          opportunity: 0.3,
          risk: 1,
        },
        e,
      );
      continue;
    }

    // Which subject the query is about, and whether the site has the page for it.
    let subject: { kind: keyof InventoryPage['dedicated']; id: string; label: string } | null = null;
    if (c.place) subject = { kind: 'places', id: c.place.id, label: c.place.label };
    else if (c.fee) subject = { kind: 'fees', id: c.fee.id, label: c.fee.label };
    else if (c.topic) subject = { kind: 'topics', id: c.topic.id, label: c.topic.label };
    else if (c.audience) subject = { kind: 'audiences', id: c.audience.id, label: c.audience.label };

    const dedicated = subject ? dedicatedFor(subject.kind, subject.id) : [];
    const live = dedicated.find((p) => !p.noindex);
    if (live) ownPage.set(e, live.path);

    // Questions: add to the subject's own page, or else to the page searchers land on (Google).
    // A question about a subject without a page counts towards that new page instead.
    if (c.question && !(subject && !live)) {
      const top = [...e.pages.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
      const target = live || (top ? byPath.get(top) : undefined);
      if (target) {
        const known = [...target.questions, ...(faqPage?.questions ?? [])];
        const answered = known.some((q) => similarity(q, e.text) >= 0.5) || similarity(target.h1, e.text) >= 0.6;
        routes.set(e, answered ? { kind: 'answered', page: target.path } : { kind: 'idea', key: `faq:${target.path}:${hash8(c.normalized)}` });
        if (!answered) {
          questionDrafts.push({
            key: `faq:${target.path}:${hash8(c.normalized)}`,
            kind: e.google + e.bing + e.keyword > 0 ? 'faq' : 'competitor',
            title: cap(e.text.replace(/\?*$/, '?')),
            page: target.path,
            coveredBy: [],
            flags: e.google + e.bing + e.keyword > 0 ? [] : ['competitor-only'],
            entries: [e],
            opportunity: e.google + e.bing + e.keyword > 0 ? 0.8 : 0.5,
            risk: 1,
          });
        }
        continue;
      }
      if (!subject) {
        const known = [...(faqPage?.questions ?? []), ...pages.map((p) => p.h1)];
        const answeredSomewhere = known.some((q) => similarity(q, e.text) >= 0.5);
        routes.set(e, answeredSomewhere ? { kind: 'answered' } : { kind: 'idea', key: `cq:${hash8(c.normalized)}` });
        if (!answeredSomewhere) {
          questionDrafts.push({
            key: `cq:${hash8(c.normalized)}`,
            kind: e.google + e.bing + e.keyword > 0 ? 'faq' : 'competitor',
            title: cap(e.text.replace(/\?*$/, '?')),
            page: faqPage?.path,
            coveredBy: [],
            flags: e.google + e.bing + e.keyword > 0 ? [] : ['competitor-only'],
            entries: [e],
            opportunity: e.google + e.bing + e.keyword > 0 ? 0.8 : 0.5,
            risk: 1,
          });
        }
        continue;
      }
    }

    if (!subject || live) {
      // Nothing to add: no subject, or the page exists (see improve ideas and the Google searches tab).
      routes.set(e, live ? { kind: 'has-page', page: live.path } : { kind: 'no-subject' });
      continue;
    }

    const covered = mentionedBy(subject.kind, subject.id);
    const flags: IdeaFlag[] = [];
    if (dedicated.length) flags.push('hidden-page');
    if (covered.length) flags.push('partly-covered');
    if (subject.kind === 'places') {
      const place = PLACES.find((p) => p.id === subject!.id)!;
      routes.set(e, { kind: 'idea', key: `local:${place.id}` });
      addTo(
        {
          key: `local:${place.id}`,
          kind: 'new-local',
          title: `${place.label} landlord rules alongside the Illinois rental fee law`,
          slug: `${place.id}-landlord-fees`,
          page: place.cook ? '/il/cook-county-rtlo/' : undefined,
          coveredBy: covered,
          flags: ['legal-research', ...flags],
          entries: [],
          opportunity: 1,
          risk: 0.8,
        },
        e,
      );
      continue;
    }
    if (subject.kind === 'fees') {
      routes.set(e, { kind: 'idea', key: `fee:${subject.id}` });
      addTo(
        {
          key: `fee:${subject.id}`,
          kind: 'new-page',
          title: `Illinois ${plural(subject.label)}: what the 2027 rental fee law says`,
          slug: subject.id,
          coveredBy: covered,
          flags: ['name-only', ...flags],
          entries: [],
          opportunity: covered.length ? 0.7 : 1,
          risk: 1,
        },
        e,
      );
      continue;
    }
    const isAudience = subject.kind === 'audiences';
    routes.set(e, { kind: 'idea', key: `${isAudience ? 'audience' : 'topic'}:${subject.id}` });
    addTo(
      {
        key: `${isAudience ? 'audience' : 'topic'}:${subject.id}`,
        kind: 'new-page',
        title: isAudience
          ? `The Illinois 2027 rental fee law for ${subject.label}`
          : `Illinois rental fee law: ${subject.label}`,
        slug: subject.id,
        coveredBy: covered,
        flags: [...(subject.id === 'tenants' ? (['tenant-audience'] as IdeaFlag[]) : []), ...flags],
        entries: [],
        opportunity: covered.length ? 0.7 : dedicated.length ? 0.9 : 1,
        risk: 1,
      },
      e,
    );
  }

  // Near-duplicate questions on the same page become one idea.
  const merged: Draft[] = [];
  const mergedInto = new Map<string, string>();
  for (const d of questionDrafts) {
    const same = merged.find((m) => m.kind === d.kind && m.page === d.page && similarity(m.title, d.title) >= 0.6);
    if (same) {
      same.entries.push(...d.entries);
      mergedInto.set(d.key, same.key);
    } else merged.push(d);
  }

  // Page-level ideas from Google and GA4.
  const improve: Draft[] = [];
  const g = input.search?.google;
  const googleOk = Boolean(g && g.configured && !g.error);
  const perPage = new Map<string, { impressions: number; clicks: number; posSum: number; queries: Entry[] }>();
  for (const e of entries) {
    for (const [path, impr] of e.pages) {
      const s = perPage.get(path) ?? { impressions: 0, clicks: 0, posSum: 0, queries: [] };
      s.impressions += impr;
      s.posSum += (googlePos(e) ?? 0) * impr;
      s.clicks += e.google ? Math.round((e.googleClicks * impr) / e.google) : 0;
      s.queries.push(e);
      perPage.set(path, s);
    }
  }
  for (const p of pages) {
    if (p.noindex) continue;
    const s = perPage.get(p.path);
    const base = { page: p.path, coveredBy: [], flags: [] as IdeaFlag[], risk: 1 };
    // Google's own index status (v1.4), when the console has it for this page.
    const ins = inspected.get(p.path);
    const notIndexed = Boolean(ins && ins.verdict !== 'PASS');
    if (ins && notIndexed) {
      const crawled = ins.lastCrawlTime ? `last crawled ${ins.lastCrawlTime.slice(0, 10)}` : 'never crawled';
      improve.push({
        ...base,
        key: `improve:${p.path}:not-indexed`,
        kind: 'improve',
        title: `Google has not indexed ${p.path}`,
        note: `Search Console says: ${ins.coverageState ?? 'no coverage state'} (${crawled}${ins.pageFetchState ? `, page fetch ${ins.pageFetchState}` : ''}). Request indexing in Search Console, and link to the page from pages that are indexed. Scored with a fixed demand of 20: an unindexed page gets no searches to measure.`,
        entries: [],
        opportunity: 0.9,
        fixedDemand: 20,
        pageTotals: { google: s?.impressions ?? 0, clicks: s?.clicks ?? 0 },
      });
    }
    const canon = (u: string | null) => (u ? pathOf(u) : null);
    if (ins && ins.googleCanonical && ins.userCanonical && canon(ins.googleCanonical) !== canon(ins.userCanonical)) {
      improve.push({
        ...base,
        key: `improve:${p.path}:canonical`,
        kind: 'improve',
        title: `Google chose another page as canonical for ${p.path}`,
        note: `Google uses ${ins.googleCanonical} instead of the page's own ${ins.userCanonical}, so this page does not show in search on its own. Make it more distinct from that page, or merge the two. Scored with a fixed demand of 15.`,
        entries: [],
        opportunity: 0.8,
        fixedDemand: 15,
        pageTotals: { google: s?.impressions ?? 0, clicks: s?.clicks ?? 0 },
      });
    }
    if (s && s.impressions > 0) {
      const pos = s.posSum / s.impressions;
      const ctr = s.clicks / s.impressions;
      const top = [...s.queries].sort((a, b) => (b.pages.get(p.path) ?? 0) - (a.pages.get(p.path) ?? 0)).slice(0, 8);
      if (s.impressions >= 100 && pos > 3.5 && pos <= 20 && ctr < expectedCtr(pos) / 2) {
        improve.push({
          ...base,
          key: `improve:${p.path}:ctr`,
          kind: 'improve',
          title: `Rewrite the title and description of ${p.path}`,
          note: `${s.impressions} impressions at average position ${round1(pos)}, click rate ${(ctr * 100).toFixed(1)}% (about ${(expectedCtr(pos) * 100).toFixed(0)}% is usual there).`,
          entries: top,
          opportunity: 0.8,
          pageTotals: { google: s.impressions, clicks: s.clicks },
        });
      } else if (s.impressions >= 50 && pos > 20) {
        improve.push({
          ...base,
          key: `improve:${p.path}:rank`,
          kind: 'improve',
          title: `Strengthen ${p.path} for the searches it shows up for`,
          note: `${s.impressions} impressions but average position ${round1(pos)}: the page is found, not chosen.`,
          entries: top,
          opportunity: 0.7,
          pageTotals: { google: s.impressions, clicks: s.clicks },
        });
      }
    } else if (googleOk && p.group !== 'about' && !notIndexed) {
      improve.push({
        ...base,
        key: `improve:${p.path}:no-impressions`,
        kind: 'improve',
        title: `No Google impressions for ${p.path}`,
        note: ins
          ? 'Google has indexed the page, but it showed in no searches in this period: it may answer questions few people search for. Compare its title with the searches in the other tabs.'
          : 'Index status not loaded: check in Search Console (URL inspection) whether the page is indexed. A page under two weeks old can be normal.',
        entries: [],
        opportunity: ins ? 0.3 : 0.5,
        pageTotals: { google: 0, clicks: 0 },
      });
    }
    const l = landing.get(p.path);
    if (l && l.sessions >= 30 && l.checks === 0 && p.path !== '/il/' && p.group !== 'product') {
      improve.push({
        ...base,
        key: `improve:${p.path}:no-checks`,
        kind: 'improve',
        title: `Visitors land on ${p.path} but none start a check`,
        note: `${l.sessions} landing sessions, 0 checks started. Make the way into the checker easier to find on this page.`,
        entries: [],
        opportunity: 0.6,
        pageTotals: { google: s?.impressions ?? 0, clicks: s?.clicks ?? 0 },
      });
    }
  }

  const decisions = new Map((input.decisions ?? []).map((d) => [d.key, d]));
  const all = [...groups.values(), ...merged, ...improve].map((d) => finish(d, landing, decisions, trendAvailable));
  all.sort((a, b) => Number(a.watch) - Number(b.watch) || b.score - a.score || a.key.localeCompare(b.key));

  const rising: RisingQuery[] = trendAvailable
    ? entries
        .filter((e) => e.google >= 10 && !e.cls.brand && e.cls.relevant && (e.prevGoogle === 0 || e.google >= 2 * e.prevGoogle))
        .map((e) => ({
          query: e.text,
          page: [...e.pages.entries()].sort((a, b) => b[1] - a[1])[0]?.[0],
          now: e.google,
          before: e.prevGoogle,
          position: round1(googlePos(e) ?? 0),
        }))
        .sort((a, b) => b.now - b.before - (a.now - a.before) || a.query.localeCompare(b.query))
        .slice(0, 30)
    : [];
  const byText = new Map(entries.map((e) => [normalize(e.text), e]));
  const searches: SearchRow[] =
    g && g.configured && !g.error
      ? g.rows
          .map((r) => {
            const e = byText.get(normalize(r.query));
            let route: QueryRoute = (e && routes.get(e)) ?? { kind: 'unrelated' };
            if (route.kind === 'idea' && mergedInto.has(route.key)) route = { kind: 'idea', key: mergedInto.get(route.key)! };
            const dedicated = e ? ownPage.get(e) : undefined;
            const page = pathOf(r.page);
            const shown = e ? [...e.pages.keys()] : [page];
            const { verdict, note } = searchVerdict({ ...r, page }, route, dedicated, shown);
            return { query: r.query, page, impressions: r.impressions, clicks: r.clicks, ctr: r.ctr, position: round1(r.position), route, dedicated, verdict, note };
          })
          .sort((a, b) => b.impressions - a.impressions || a.query.localeCompare(b.query) || a.page.localeCompare(b.page))
      : [];
  return { ideas: all, searches, rising, trendAvailable, stats };
}

// ---------------------------------------------------------------- Google searches: what to do with the page

/** Below this many impressions a row is shown but not judged. */
export const SEARCH_MIN_IMPRESSIONS = 10;

/** Verdicts that ask for a change, in the order they are listed. */
export const ACTION_VERDICTS: SearchVerdict[] = ['wrong-page', 'needs-page', 'snippet', 'page-two', 'not-chosen'];

export const VERDICT_LABEL: Record<SearchVerdict, string> = {
  skip: 'Left out',
  'needs-page': 'Needs its own page',
  'wrong-page': 'Google shows another page',
  'little-data': 'Too little data',
  snippet: 'Rewrite title and description',
  fine: 'No change needed',
  'page-two': 'Strengthen the page',
  'not-chosen': 'Check the page answers it',
};

/**
 * Whether the page Google showed for a search needs work, by fixed rules: first where the search went
 * (left out, no page of its own yet, its own page not the one shown), then the numbers: too few
 * impressions; on page one with a click rate under half of what is usual there (expectedCtr); on page
 * one otherwise; page two; further back.
 */
export function searchVerdict(
  r: { page: string; impressions: number; ctr: number; position: number },
  route: QueryRoute,
  dedicated: string | undefined,
  shownPages: string[],
): { verdict: SearchVerdict; note: string } {
  const pos = round1(r.position);
  const pct = (n: number) => `${(n * 100).toFixed(1).replace(/\.0$/, '')}%`;
  if (route.kind === 'brand') return { verdict: 'skip', note: 'A search for FeeState itself.' };
  if (route.kind === 'unrelated') return { verdict: 'skip', note: 'Not about rental fees; left out of the ideas.' };
  if (route.kind === 'idea' && route.key.startsWith('state:')) return { verdict: 'skip', note: 'About another state.' };
  if (route.kind === 'idea' && /^(fee|topic|audience|local):/.test(route.key))
    return { verdict: 'needs-page', note: `No page of its own yet: Google shows ${r.page}. See the idea in its tab.` };
  if (dedicated && !shownPages.includes(dedicated))
    return {
      verdict: 'wrong-page',
      note: `Google shows ${r.page}; the page for this search is ${dedicated}. Link to it from ${r.page}, or give Google time if it is new.`,
    };
  if (r.impressions < SEARCH_MIN_IMPRESSIONS)
    return { verdict: 'little-data', note: `Fewer than ${SEARCH_MIN_IMPRESSIONS} impressions: too few to judge.` };
  const usual = expectedCtr(r.position);
  if (r.position <= 10.5 && r.ctr < usual / 2)
    return {
      verdict: 'snippet',
      note: `On page one (position ${pos}) but clicked ${pct(r.ctr)} of the time, where about ${pct(usual)} is usual: rewrite the page’s title and description for this search.`,
    };
  if (r.position <= 10.5) return { verdict: 'fine', note: `On page one (position ${pos}) with a usual click rate.` };
  if (r.position <= 20.5)
    return {
      verdict: 'page-two',
      note: `On page two (position ${pos}): strengthen the page for this search, with content that answers it and links from other pages.`,
    };
  return {
    verdict: 'not-chosen',
    note: `Position ${pos}: Google finds the page but rarely ranks it. Check whether the page answers this search at all.`,
  };
}

function finish(d: Draft, landing: Map<string, LandingSummary>, decisions: Map<string, IdeaDecision>, trendKnown: boolean): Idea {
  const evidence = d.entries
    .flatMap((e) => evidenceOf(e, trendKnown))
    .sort((a, b) => (b.impressions ?? -1) - (a.impressions ?? -1) || a.text.localeCompare(b.text))
    .slice(0, 12);
  const sum = (f: (e: Entry) => number) => d.entries.reduce((n, e) => n + f(e), 0);
  const competitors = new Set(d.entries.flatMap((e) => [...e.competitors])).size;
  const totals = d.pageTotals
    ? { google: d.pageTotals.google, bing: 0, keyword: 0, competitors: 0, clicks: d.pageTotals.clicks }
    : {
        google: sum((e) => e.google),
        bing: sum((e) => e.bing),
        keyword: sum((e) => e.keyword),
        competitors,
        clicks: sum((e) => e.googleClicks + e.bingClicks),
      };
  // The page searchers land on today, for a new page: where its Google queries show.
  let page = d.page;
  if (!page && d.kind === 'new-page') {
    const counts = new Map<string, number>();
    for (const e of d.entries) for (const [p, n] of e.pages) counts.set(p, (counts.get(p) ?? 0) + n);
    page = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  }
  const l = page ? landing.get(page) : undefined;
  const checkRate = l && l.sessions ? l.checks / l.sessions : 0;
  const purchaseRate = l && l.sessions ? l.purchases / l.sessions : 0;
  const demand =
    d.fixedDemand ??
    round1(10 * Math.log10(1 + totals.google + totals.bing) + 5 * Math.log10(1 + totals.keyword) + 3 * totals.competitors);
  const value = round1(1 + Math.min(2, 2 * checkRate + 20 * purchaseRate));
  // Growth of Google impressions over the period before, for ideas built from queries.
  const before = sum((e) => e.prevGoogle);
  const trend =
    trendKnown && !d.pageTotals && totals.google > 0 ? round1(1 + Math.min(1, Math.max(0, (totals.google - before) / Math.max(before, 20)))) : 1;
  const parts = { demand, opportunity: d.opportunity, value, trend, risk: d.risk };
  const score = Math.round(demand * d.opportunity * value * trend * d.risk);
  const watch =
    d.kind !== 'improve' && totals.google + totals.bing < 10 && totals.keyword < 100 && totals.competitors < 2;
  return {
    key: d.key,
    kind: d.kind,
    title: d.title,
    slug: d.slug,
    page,
    coveredBy: d.coveredBy,
    flags: d.flags,
    evidence,
    totals,
    parts,
    score,
    watch,
    note: d.note,
    decision: decisions.get(d.key),
  };
}

// ---------------------------------------------------------------- Markdown report

export interface ReportMeta {
  date: string;
  range: string;
  sources: { label: string; state: string }[];
  /** v1.4: rising Google queries, listed before the ideas. */
  rising?: RisingQuery[];
  /** Google searches, for the list of those that ask for a change. */
  searches?: SearchRow[];
  trendAvailable?: boolean;
}

const SOURCE_LABEL: Record<EvidenceSource, string> = {
  google: 'Google',
  bing: 'Bing',
  'bing-keyword': 'Bing keyword research',
  competitor: 'Competitor',
};

function evidenceLine(e: Evidence): string {
  const bits = [SOURCE_LABEL[e.source]];
  if (e.impressions !== null) bits.push(`${e.impressions} impressions`);
  if (e.clicks !== null && e.source !== 'bing-keyword') bits.push(`${e.clicks} clicks`);
  if (e.position !== null) bits.push(`position ${e.position}`);
  if (e.previous !== undefined && e.previous !== null) bits.push(`${e.previous} impressions the period before`);
  if (e.where) bits.push(e.source === 'competitor' ? e.where : `on ${e.where}`);
  return `  - “${e.text}” — ${bits.join(', ')}`;
}

/** The report the owner reads and hands back with the ideas chosen. */
export function ideasMarkdown(ideas: Idea[], meta: ReportMeta): string {
  const lines = [
    `# FeeState page ideas — ${meta.date}`,
    '',
    `Period: ${meta.range}. Sources: ${meta.sources.map((s) => `${s.label} (${s.state})`).join(', ')}.`,
    '',
    'Suggestions from fixed rules, not legal content. Before any page is written: rules/il JSON (version, lastVerified), cases.json, changelog, menu, deploy/smoke.txt, and the review byline. Google hides rare queries; GA4 purchases undercount real orders.',
    '',
    'Score = demand × opportunity × value × trend × risk. Demand = 10·log10(1 + Google + Bing impressions) + 5·log10(1 + keyword volume) + 3 × competitor pages (index problems use a fixed demand). Value = 1 + check and purchase rate of the page searchers land on. Trend = 1 + growth of Google impressions over the period before, at most 2.',
    '',
  ];
  if (meta.trendAvailable === false) {
    lines.push('## Rising searches', '', 'No earlier period to compare yet: Google has no data for the period before this one.', '');
  } else if (meta.rising?.length) {
    lines.push(`## Rising searches (${meta.rising.length})`, '');
    for (const r of meta.rising)
      lines.push(`- “${r.query}” — ${r.now} impressions, ${r.before ? `${r.before} the period before` : 'new'}, position ${r.position}${r.page ? `, on ${r.page}` : ''}`);
    lines.push('');
  }
  if (meta.searches) {
    const act = meta.searches.filter((r) => ACTION_VERDICTS.includes(r.verdict));
    lines.push(`## Google searches that ask for a change (${act.length} of ${meta.searches.length})`, '');
    if (!act.length) lines.push('None in this period.');
    for (const r of act.slice(0, 60))
      lines.push(
        `- “${r.query}” on ${r.page} — ${r.impressions} impressions, ${r.clicks} clicks, CTR ${(r.ctr * 100).toFixed(1)}%, position ${r.position}. **${VERDICT_LABEL[r.verdict]}**: ${r.note}`,
      );
    if (act.length > 60) lines.push(`- …and ${act.length - 60} more in the console.`);
    lines.push('');
  }
  const kinds: IdeaKind[] = ['new-page', 'new-local', 'faq', 'improve', 'competitor', 'other-state'];
  for (const kind of kinds) {
    const list = ideas.filter((i) => i.kind === kind);
    if (!list.length) continue;
    lines.push(`## ${KIND_LABEL[kind]} (${list.length})`, '');
    for (const i of list) {
      const decision = i.decision ? ` — **${i.decision.status}**${i.decision.note ? `: ${i.decision.note}` : ''}` : '';
      lines.push(`### ${i.title}${i.watch ? ' (watch)' : ''}${decision}`, '');
      lines.push(`- Key: \`${i.key}\`${i.slug ? ` · suggested slug: \`${i.slug}\`` : ''}${i.page ? ` · page: ${i.page}` : ''}`);
      lines.push(
        `- Score ${i.score} = ${i.parts.demand} × ${i.parts.opportunity} × ${i.parts.value} × ${i.parts.trend} × ${i.parts.risk} · Google ${i.totals.google} impressions, Bing ${i.totals.bing}, keyword volume ${i.totals.keyword}, competitor pages ${i.totals.competitors}, clicks ${i.totals.clicks}`,
      );
      if (i.note) lines.push(`- ${i.note}`);
      if (i.coveredBy.length) lines.push(`- Already touched on: ${i.coveredBy.join(', ')}`);
      for (const f of i.flags) lines.push(`- ⚠ ${FLAG_TEXT[f]}`);
      if (i.evidence.length) {
        lines.push('- Evidence:');
        for (const e of i.evidence) lines.push(evidenceLine(e));
      }
      lines.push('');
    }
  }
  return lines.join('\n');
}

// Term lists, re-exported for the console's legend.
export { AUDIENCE_TERMS, FEE_TERMS, OTHER_SCOPES, PLACES, TOPIC_TERMS };
