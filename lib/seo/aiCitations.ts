// AI citations: what the weekly run (docs/admin-api.md "AI citations", v1.7) says about which
// pages AI engines cite for the fixed questions, worked out in the admin console. Pure functions on
// the GET /api/admin/ai-citations response; no network, no AI. The answers are API answers, not
// what the consumer apps show, and nothing here reaches the site.

import type { AiAnswer, AiCitation, AiCitations, AiCitedPage, AiEngine, AiQuestion, AiRun, CompetitorSource } from '@/lib/adminApi';

export const OWN_DOMAIN = 'feestate.com';
export const ENGINES: AiEngine[] = ['perplexity', 'openai', 'gemini'];
export const ENGINE_LABEL: Record<AiEngine, string> = { perplexity: 'Perplexity', openai: 'OpenAI', gemini: 'Gemini' };
/** A page cited by at least this many answers in a run, and not mentioning FeeState, is a page to win. */
export const WIN_MIN_ANSWERS = 2;

export const isOwnDomain = (domain: string) => domain === OWN_DOMAIN || domain.endsWith(`.${OWN_DOMAIN}`);

/** Publishers that host governments' own codes (the statute or ordinance text, not commentary). */
export const OFFICIAL_CODE_HOSTS = ['amlegal.com', 'municode.com', 'ecode360.com', 'codepublishing.com'];

/**
 * Government sites (`.gov`, `.mil`, `.gov.<country>`, US locality names such as `ci.evanston.il.us`)
 * and the publishers of official codes. They are counted like any other cited domain, but none of
 * their pages is a page to win: they will not mention FeeState.
 */
export function isOfficialSource(domain: string): boolean {
  const d = domain.toLowerCase();
  if (/\.(gov|mil)$/.test(d) || /(^|\.)gov\.[a-z]{2}$/.test(d) || /\.[a-z]{2}\.us$/.test(d)) return true;
  return OFFICIAL_CODE_HOSTS.some((h) => d === h || d.endsWith(`.${h}`));
}

/** What the backend's cited-page check reports when it could not read a page. */
export const CHECK_ERROR_LABEL: Record<string, string> = {
  robots_disallowed: 'robots.txt blocks',
  not_html: 'not a web page',
  too_large: 'too large',
  upstream_error: 'could not read',
};

/** A site path in the inventory's form: trailing slash, no index.html. */
export function sitePath(path: string): string {
  const p = path.replace(/\/index\.html?$/i, '/');
  return p.endsWith('/') ? p : `${p}/`;
}

/** The site path a citation points to when it is on the site, else null. */
export function ownPath(c: AiCitation): string | null {
  if (!c.url || !isOwnDomain(c.domain)) return null;
  try {
    return sitePath(new URL(c.url).pathname);
  } catch {
    return null;
  }
}

/** Groups the same page however it was written: host without www, path without trailing slash, query kept. */
export function pageKey(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const path = u.pathname.replace(/\/+$/, '') || '/';
    return `${host}${path}${u.search}`;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- one answer

export interface Marks {
  /** Cites any page on the site. */
  site: boolean;
  /** Cites the question's target page. */
  page: boolean;
  /** The first citation is on the site. */
  first: boolean;
  /** The answer text names FeeState. */
  named: boolean;
}

export function marks(a: AiAnswer, target: string | null): Marks {
  const want = target === null ? null : sitePath(target);
  return {
    site: a.citations.some((c) => isOwnDomain(c.domain)),
    page: want !== null && a.citations.some((c) => ownPath(c) === want),
    first: a.citations[0] !== undefined && isOwnDomain(a.citations[0].domain),
    named: a.named,
  };
}

const answered = (a: AiAnswer) => a.error === null;

// ---------------------------------------------------------------- per engine

export interface Counts {
  answered: number;
  site: number;
  page: number;
  /** Answered questions that have a target page (the base for `page`). */
  withTarget: number;
  first: number;
  named: number;
}
const zero = (): Counts => ({ answered: 0, site: 0, page: 0, withTarget: 0, first: 0, named: 0 });

function add(c: Counts, m: Marks, hasTarget: boolean) {
  c.answered += 1;
  if (m.site) c.site += 1;
  if (hasTarget) c.withTarget += 1;
  if (m.page) c.page += 1;
  if (m.first) c.first += 1;
  if (m.named) c.named += 1;
}

export interface EngineSummary {
  engine: AiEngine;
  asked: number;
  failed: number;
  /** Models the answered questions report, most frequent first. */
  models: string[];
  counts: Counts;
}

type QuestionIndex = Map<string, AiQuestion>;
const targetOf = (q: QuestionIndex, id: string) => q.get(id)?.target ?? null;

export function summarize(run: AiRun, questions: QuestionIndex): EngineSummary[] {
  return ENGINES.map((engine) => {
    const list = run.answers.filter((a) => a.engine === engine);
    const counts = zero();
    const models = new Map<string, number>();
    for (const a of list.filter(answered)) {
      const target = targetOf(questions, a.questionId);
      add(counts, marks(a, target), target !== null);
      if (a.model) models.set(a.model, (models.get(a.model) ?? 0) + 1);
    }
    return {
      engine,
      asked: list.length,
      failed: list.length - counts.answered,
      models: [...models].sort((x, y) => y[1] - x[1]).map(([m]) => m),
      counts,
    };
  }).filter((s) => s.asked > 0);
}

export interface EngineDelta {
  engine: AiEngine;
  /** Questions answered in both runs with the same text and model. */
  matched: number;
  /** Questions left out because the engine answered with a different model. */
  modelChanged: number;
  now: Counts;
  before: Counts;
}

/** Week to week, like for like: same question text, same engine, same model, answered both times. */
export function compareRuns(latest: AiRun, previous: AiRun | null, questions: QuestionIndex): EngineDelta[] {
  if (!previous) return [];
  return ENGINES.map((engine) => {
    const before = new Map(previous.answers.filter((a) => a.engine === engine && answered(a)).map((a) => [a.questionId, a]));
    const delta: EngineDelta = { engine, matched: 0, modelChanged: 0, now: zero(), before: zero() };
    for (const a of latest.answers.filter((x) => x.engine === engine && answered(x))) {
      const b = before.get(a.questionId);
      if (!b || b.question !== a.question) continue;
      if (a.model && b.model && a.model !== b.model) {
        delta.modelChanged += 1;
        continue;
      }
      const target = targetOf(questions, a.questionId);
      delta.matched += 1;
      add(delta.now, marks(a, target), target !== null);
      add(delta.before, marks(b, target), target !== null);
    }
    return delta;
  }).filter((d) => d.matched > 0 || d.modelChanged > 0);
}

// ---------------------------------------------------------------- domains and pages

export interface DomainRow {
  domain: string;
  /** Answers citing the domain at least once. */
  answers: number;
  citations: number;
  engines: AiEngine[];
  own: boolean;
  /** A government site or an official code publisher (see `isOfficialSource`). */
  official: boolean;
  /** 1-based; equal counts share a rank. */
  rank: number;
  previousRank: number | null;
}

function domainCounts(run: AiRun) {
  const map = new Map<string, { answers: number; citations: number; engines: Set<AiEngine> }>();
  for (const a of run.answers.filter(answered)) {
    const seen = new Set<string>();
    for (const c of a.citations) {
      const row = map.get(c.domain) ?? { answers: 0, citations: 0, engines: new Set<AiEngine>() };
      row.citations += 1;
      row.engines.add(a.engine);
      if (!seen.has(c.domain)) row.answers += 1;
      seen.add(c.domain);
      map.set(c.domain, row);
    }
  }
  const sorted = [...map].sort((x, y) => y[1].answers - x[1].answers || y[1].citations - x[1].citations || x[0].localeCompare(y[0]));
  const ranks = new Map<string, number>();
  sorted.forEach(([domain, r], i) => {
    const prev = sorted[i - 1];
    ranks.set(domain, prev && prev[1].answers === r.answers && prev[1].citations === r.citations ? ranks.get(prev[0])! : i + 1);
  });
  return { sorted, ranks };
}

export function rankDomains(latest: AiRun, previous: AiRun | null): DomainRow[] {
  const now = domainCounts(latest);
  const before = previous ? domainCounts(previous).ranks : null;
  return now.sorted.map(([domain, r]) => ({
    domain,
    answers: r.answers,
    citations: r.citations,
    engines: ENGINES.filter((e) => r.engines.has(e)),
    own: isOwnDomain(domain),
    official: isOfficialSource(domain),
    rank: now.ranks.get(domain)!,
    previousRank: before?.get(domain) ?? null,
  }));
}

export interface PageRow {
  key: string;
  url: string;
  domain: string;
  title: string | null;
  answers: number;
  engines: AiEngine[];
  questionIds: string[];
  /** Answers citing it in the previous run (null when there is no previous run). */
  previousAnswers: number | null;
  /** The backend's check of the page itself; null when not checked yet. */
  check: AiCitedPage | null;
  /** The competitor source already watching this page, if any. */
  watched: CompetitorSource | null;
  /** On a government site or an official code publisher; never a page to win. */
  official: boolean;
  /** Cited by `WIN_MIN_ANSWERS` or more answers, not known to mention FeeState, not official. */
  toWin: boolean;
}

function pageCounts(run: AiRun) {
  const map = new Map<string, { url: string; domain: string; title: string | null; answers: Set<number>; engines: Set<AiEngine>; questions: Set<string> }>();
  for (const a of run.answers.filter(answered)) {
    for (const c of a.citations) {
      if (!c.url || isOwnDomain(c.domain)) continue;
      const key = pageKey(c.url);
      if (!key) continue;
      const row = map.get(key) ?? { url: c.url, domain: c.domain, title: c.title, answers: new Set(), engines: new Set(), questions: new Set() };
      row.answers.add(a.id);
      row.engines.add(a.engine);
      row.questions.add(a.questionId);
      if (!row.title && c.title) row.title = c.title;
      map.set(key, row);
    }
  }
  return map;
}

export function rankPages(latest: AiRun, previous: AiRun | null, checks: AiCitedPage[], competitors: CompetitorSource[]): PageRow[] {
  const before = previous ? pageCounts(previous) : null;
  const checkByKey = new Map(checks.flatMap((p) => (pageKey(p.url) ? [[pageKey(p.url)!, p] as const] : [])));
  const watchedByKey = new Map(competitors.flatMap((s) => (pageKey(s.url) ? [[pageKey(s.url)!, s] as const] : [])));
  return [...pageCounts(latest)]
    .map(([key, r]) => {
      const check = checkByKey.get(key) ?? null;
      const official = isOfficialSource(r.domain);
      return {
        key,
        url: r.url,
        domain: r.domain,
        title: r.title,
        answers: r.answers.size,
        engines: ENGINES.filter((e) => r.engines.has(e)),
        questionIds: [...r.questions].sort(),
        previousAnswers: before ? (before.get(key)?.answers.size ?? 0) : null,
        check,
        watched: watchedByKey.get(key) ?? null,
        official,
        toWin: !official && r.answers.size >= WIN_MIN_ANSWERS && check?.mentions !== true,
      };
    })
    .sort((x, y) => y.answers - x.answers || x.key.localeCompare(y.key));
}

export interface OwnPageRow {
  path: string;
  answers: number;
  firstPicks: number;
  engines: AiEngine[];
  questionIds: string[];
}

export function ownPages(run: AiRun): OwnPageRow[] {
  const map = new Map<string, { answers: Set<number>; first: Set<number>; engines: Set<AiEngine>; questions: Set<string> }>();
  for (const a of run.answers.filter(answered)) {
    a.citations.forEach((c, i) => {
      const path = ownPath(c);
      if (!path) return;
      const row = map.get(path) ?? { answers: new Set(), first: new Set(), engines: new Set(), questions: new Set() };
      row.answers.add(a.id);
      if (i === 0) row.first.add(a.id);
      row.engines.add(a.engine);
      row.questions.add(a.questionId);
      map.set(path, row);
    });
  }
  return [...map]
    .map(([path, r]) => ({ path, answers: r.answers.size, firstPicks: r.first.size, engines: ENGINES.filter((e) => r.engines.has(e)), questionIds: [...r.questions].sort() }))
    .sort((x, y) => y.answers - x.answers || x.path.localeCompare(y.path));
}

// ---------------------------------------------------------------- per question, searches, trend

export interface QuestionCell {
  answerId: number;
  error: AiAnswer['error'];
  model: string | null;
  marks: Marks | null;
  citations: number;
  /** Up to three cited domains, in the engine's order. */
  domains: string[];
}
export interface QuestionRow {
  question: AiQuestion;
  /** The target page is not one of the site's pages (the question list needs fixing). */
  targetMissing: boolean;
  cells: Partial<Record<AiEngine, QuestionCell>>;
}

export function questionRows(run: AiRun, questions: AiQuestion[], sitePaths: Set<string>): QuestionRow[] {
  return questions.map((question) => {
    const cells: QuestionRow['cells'] = {};
    for (const a of run.answers.filter((x) => x.questionId === question.id)) {
      cells[a.engine] = {
        answerId: a.id,
        error: a.error,
        model: a.model,
        marks: answered(a) ? marks(a, question.target) : null,
        citations: a.citations.length,
        domains: [...new Set(a.citations.map((c) => c.domain))].slice(0, 3),
      };
    }
    return { question, targetMissing: question.target !== null && !sitePaths.has(sitePath(question.target)), cells };
  });
}

export interface SearchCount {
  query: string;
  count: number;
  engines: AiEngine[];
}

/** The searches the engines report running, counted across answers (case and spacing ignored). */
export function searchCounts(run: AiRun): SearchCount[] {
  const map = new Map<string, { query: string; count: number; engines: Set<AiEngine> }>();
  for (const a of run.answers.filter(answered)) {
    const seen = new Set<string>();
    for (const s of a.searches.map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean)) {
      const key = s.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const row = map.get(key) ?? { query: s, count: 0, engines: new Set<AiEngine>() };
      row.count += 1;
      row.engines.add(a.engine);
      map.set(key, row);
    }
  }
  return [...map.values()]
    .map((r) => ({ query: r.query, count: r.count, engines: ENGINES.filter((e) => r.engines.has(e)) }))
    .sort((x, y) => y.count - x.count || x.query.localeCompare(y.query));
}

export interface TrendPoint {
  runId: number;
  date: string;
  /** Answers citing the site, per engine (absent when the engine was not asked that week). */
  site: Partial<Record<AiEngine, number>>;
  answered: Partial<Record<AiEngine, number>>;
}

/** Finished runs, oldest first. */
export function trend(runs: AiRun[], questions: QuestionIndex): TrendPoint[] {
  return runs
    .filter((r) => r.status === 'done')
    .slice()
    .sort((x, y) => Date.parse(x.startedAt) - Date.parse(y.startedAt))
    .map((run) => {
      const point: TrendPoint = { runId: run.id, date: run.startedAt.slice(0, 10), site: {}, answered: {} };
      for (const s of summarize(run, questions)) {
        point.site[s.engine] = s.counts.site;
        point.answered[s.engine] = s.counts.answered;
      }
      return point;
    });
}

// ---------------------------------------------------------------- the whole report

export interface AiReport {
  latest: AiRun | null;
  previous: AiRun | null;
  engines: EngineSummary[];
  deltas: EngineDelta[];
  domains: DomainRow[];
  ownRank: number | null;
  previousOwnRank: number | null;
  pages: PageRow[];
  ownPages: OwnPageRow[];
  questions: QuestionRow[];
  searches: SearchCount[];
  trend: TrendPoint[];
}

/**
 * The latest run is the newest finished one (an interrupted run only when none finished); the
 * previous one is the finished run before it.
 */
export function buildAiReport(data: AiCitations, competitors: CompetitorSource[], sitePaths: string[]): AiReport {
  const index: QuestionIndex = new Map(data.questions.map((q) => [q.id, q]));
  const done = data.runs.filter((r) => r.status === 'done');
  const latest = done[0] ?? data.runs[0] ?? null;
  const previous = latest ? (done.find((r) => r.id !== latest.id && Date.parse(r.startedAt) < Date.parse(latest.startedAt)) ?? null) : null;
  const trendPoints = trend(data.runs, index);
  if (!latest)
    return { latest, previous, engines: [], deltas: [], domains: [], ownRank: null, previousOwnRank: null, pages: [], ownPages: [], questions: [], searches: [], trend: trendPoints };
  const domains = rankDomains(latest, previous);
  const own = domains.find((d) => d.own) ?? null;
  return {
    latest,
    previous,
    engines: summarize(latest, index),
    deltas: compareRuns(latest, previous, index),
    domains,
    ownRank: own?.rank ?? null,
    previousOwnRank: own ? own.previousRank : previous ? (rankDomains(previous, null).find((d) => d.own)?.rank ?? null) : null,
    pages: rankPages(latest, previous, data.pages, competitors),
    ownPages: ownPages(latest),
    questions: questionRows(latest, data.questions, new Set(sitePaths.map(sitePath))),
    searches: searchCounts(latest),
    trend: trendPoints,
  };
}

// ---------------------------------------------------------------- Markdown report

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const of = (n: number, d: number) => `${n}/${d}`;
/** A cited-page check as text: yes / no, why it could not be read, or not checked yet. */
const checked = (v: boolean | null | undefined, error: string | null | undefined) =>
  v === true ? 'yes' : v === false ? 'no' : error ? `failed (${CHECK_ERROR_LABEL[error] ?? error})` : 'not checked';

/** A plain report of the latest run, to keep or to paste into a review. */
export function aiCitationsMarkdown(report: AiReport, meta: { date: string }): string {
  const lines: string[] = [];
  lines.push(`# FeeState AI citations (${meta.date})`, '');
  if (!report.latest) {
    lines.push('No finished run yet.');
    return lines.join('\n');
  }
  lines.push(
    `Run of ${report.latest.startedAt.slice(0, 10)} (${report.latest.status})${report.previous ? `, compared with ${report.previous.startedAt.slice(0, 10)}` : ''}.`,
    'Answers come from the engines’ APIs, which can differ from what the consumer apps show. They are unchecked AI answers and may be wrong about the law; nothing here is site content.',
    '',
    '## By engine',
    '',
    '| Engine | Model | Answered | Cite FeeState | Cite the target page | FeeState cited first | Name FeeState | Like for like with the previous run |',
    '|---|---|---|---|---|---|---|---|',
  );
  for (const s of report.engines) {
    const d = report.deltas.find((x) => x.engine === s.engine);
    const vs = d
      ? `${d.matched} questions: cite ${d.before.site}→${d.now.site}, target ${d.before.page}→${d.now.page}, first ${d.before.first}→${d.now.first}${d.modelChanged ? `; ${d.modelChanged} left out (model changed)` : ''}`
      : '—';
    lines.push(
      `| ${ENGINE_LABEL[s.engine]} | ${cell(s.models.join(', ') || '—')} | ${of(s.counts.answered, s.asked)} | ${of(s.counts.site, s.counts.answered)} | ${of(s.counts.page, s.counts.withTarget)} | ${of(s.counts.first, s.counts.answered)} | ${of(s.counts.named, s.counts.answered)} | ${cell(vs)} |`,
    );
  }
  lines.push('', `FeeState’s rank among cited domains: ${report.ownRank ?? 'not cited'}${report.previous ? ` (previous run: ${report.previousOwnRank ?? 'not cited'})` : ''}.`, '');

  lines.push('## Cited domains', '', '| Rank | Domain | Answers | Citations | Engines | Previous rank |', '|---|---|---|---|---|---|');
  for (const d of report.domains.slice(0, 25))
    lines.push(
      `| ${d.rank} | ${d.own ? `**${d.domain}**` : d.official ? `${d.domain} (official)` : d.domain} | ${d.answers} | ${d.citations} | ${d.engines.map((e) => ENGINE_LABEL[e]).join(', ')} | ${d.previousRank ?? '—'} |`,
    );

  const win = report.pages.filter((p) => p.toWin);
  lines.push(
    '',
    `## Pages to win (cited by ${WIN_MIN_ANSWERS} or more answers, not mentioning FeeState)`,
    '',
    'Government sites and official code publishers are left out: they will not mention FeeState.',
    '',
  );
  if (win.length) {
    lines.push('| Page | Answers | Engines | Mentions FeeState | Links to FeeState | Watched |', '|---|---|---|---|---|---|');
    for (const p of win)
      lines.push(
        `| ${cell(p.url)} | ${p.answers} | ${p.engines.map((e) => ENGINE_LABEL[e]).join(', ')} | ${checked(p.check?.mentions, p.check?.error)} | ${checked(p.check?.links, p.check?.error)} | ${p.watched ? 'yes' : 'no'} |`,
      );
  } else lines.push('None.');

  lines.push('', '## FeeState pages cited', '');
  if (report.ownPages.length) {
    lines.push('| Page | Answers | First | Engines | Questions |', '|---|---|---|---|---|');
    for (const p of report.ownPages) lines.push(`| ${p.path} | ${p.answers} | ${p.firstPicks} | ${p.engines.map((e) => ENGINE_LABEL[e]).join(', ')} | ${p.questionIds.join(', ')} |`);
  } else lines.push('None.');

  const engines = ENGINES.filter((e) => report.engines.some((s) => s.engine === e));
  lines.push('', '## Per question', '', `| Question | Target | ${engines.map((e) => ENGINE_LABEL[e]).join(' | ')} |`, `|---|---|${engines.map(() => '---|').join('')}`);
  for (const row of report.questions) {
    const parts = engines.map((e) => {
      const c = row.cells[e];
      if (!c) return '—';
      if (!c.marks) return `failed (${c.error})`;
      const m = c.marks;
      const flags = [m.first ? 'first' : m.page ? 'target page' : m.site ? 'other page' : 'not cited', m.named ? 'named' : ''].filter(Boolean).join(', ');
      return cell(`${flags}; ${c.domains.join(', ') || 'no citations'}`);
    });
    lines.push(`| ${cell(row.question.text)} | ${row.question.target ?? 'no page'} | ${parts.join(' | ')} |`);
  }

  const gaps = report.questions.filter((r) => r.question.target === null);
  if (gaps.length) {
    lines.push('', '## Questions without a page on the site', '', 'Asked anyway; the domains cited show what a new page would compete with.', '', '| Question | Domains cited | FeeState cited |', '|---|---|---|');
    for (const row of gaps) {
      const cells = Object.values(row.cells);
      const domains = [...new Set(cells.flatMap((c) => c.domains))];
      const site = cells.some((c) => c.marks?.site);
      lines.push(`| ${cell(row.question.text)} | ${cell(domains.join(', ') || 'none')} | ${site ? 'yes' : 'no'} |`);
    }
  }

  if (report.searches.length) {
    lines.push('', '## Searches the engines ran', '', '| Search | Answers | Engines |', '|---|---|---|');
    for (const s of report.searches.slice(0, 40)) lines.push(`| ${cell(s.query)} | ${s.count} | ${s.engines.map((e) => ENGINE_LABEL[e]).join(', ')} |`);
  }
  return lines.join('\n') + '\n';
}
