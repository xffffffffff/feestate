import { describe, expect, it } from 'vitest';
import type { AiAnswer, AiCitation, AiCitations, AiRun, CompetitorSource } from '@site-kit/admin/engine';
import {
  aiCitationsMarkdown,
  aiSiteName,
  buildAiReport,
  compareRuns,
  configureAiCitations,
  isOfficialSource,
  isOwnDomain,
  marks,
  ownPath,
  pageKey,
  rankDomains,
  searchCounts,
  sitePath,
} from '@site-kit/admin/engine';
import { CONSOLE } from '@/lib/admin/console';
import { siteInventory } from '@/lib/admin/inventory';

// <AdminApp> sets these from its props and from /api/admin/me (siteName). Set them the same way
// before the describe blocks below build their reports (they run while the file is collected).
const FEESTATE = {
  ownDomain: CONSOLE.ownDomain,
  siteName: 'FeeState',
  officialHosts: CONSOLE.officialHosts,
  officialGovernment: CONSOLE.officialGovernment,
};
configureAiCitations(FEESTATE);
const sitePaths = siteInventory().pages.map((p) => p.path);

const site = (path: string): AiCitation => ({ url: `https://feestate.com${path}`, domain: 'feestate.com', title: 'FeeState' });
const other = (url: string): AiCitation => ({ url, domain: new URL(url).hostname.replace(/^www\./, ''), title: null });

let nextId = 1;
function answer(p: Partial<AiAnswer> & Pick<AiAnswer, 'questionId' | 'engine'>): AiAnswer {
  return {
    id: nextId++,
    question: QUESTIONS.find((q) => q.id === p.questionId)!.text,
    model: 'm1',
    askedAt: '2026-11-23T10:00:00Z',
    error: null,
    named: false,
    citations: [],
    searches: [],
    ...p,
  };
}
const run = (id: number, startedAt: string, answers: AiAnswer[], status: AiRun['status'] = 'done'): AiRun => ({
  id,
  startedAt,
  finishedAt: startedAt,
  status,
  trigger: 'schedule',
  answers,
});

const QUESTIONS = [
  { id: 'late-fee', text: 'Can an Illinois landlord charge a late fee, and how much?', target: '/il/late-fee/' },
  { id: 'pet-fee', text: 'Can Illinois landlords charge pet fees or pet rent?', target: null },
  { id: 'banned-fees', text: 'What rental fees are banned in Illinois starting in 2027?', target: '/il/banned-fees/' },
];

const LAW_FIRM = 'https://www.lawfirm.example/insight/illinois-fees/';
const LEGAL_AID = 'https://legalaid.example/rental-junk-fee-ban';

const previous = run(1, '2026-11-16T14:00:00Z', [
  answer({ questionId: 'late-fee', engine: 'perplexity', citations: [other(LAW_FIRM), site('/il/late-fee/')] }),
  answer({ questionId: 'banned-fees', engine: 'perplexity', citations: [other(LEGAL_AID)] }),
  answer({ questionId: 'late-fee', engine: 'gemini', model: 'g1', citations: [other(LAW_FIRM)] }),
  answer({ questionId: 'pet-fee', engine: 'openai', citations: [other(LEGAL_AID)] }),
]);
const latest = run(2, '2026-11-23T14:00:00Z', [
  answer({ questionId: 'late-fee', engine: 'perplexity', citations: [site('/il/late-fee'), other(LAW_FIRM)], named: true, searches: ['Illinois late fee  law', 'illinois late fee law'] }),
  answer({ questionId: 'banned-fees', engine: 'perplexity', citations: [other(LEGAL_AID), site('/il/hb-3564/'), other('https://lawfirm.example/insight/illinois-fees')] }),
  answer({ questionId: 'pet-fee', engine: 'perplexity', error: 'timeout' }),
  answer({ questionId: 'late-fee', engine: 'gemini', model: 'g2', citations: [site('/il/late-fee/index.html')] }),
  answer({ questionId: 'pet-fee', engine: 'openai', citations: [other(`${LEGAL_AID}#top`.replace('#top', '')), { url: null, domain: 'news.example', title: 'news.example' }] }),
]);

const data: AiCitations = {
  engines: [
    { id: 'perplexity', configured: true, model: 'm1' },
    { id: 'openai', configured: true, model: 'm1' },
    { id: 'gemini', configured: true, model: 'g2' },
  ],
  questions: QUESTIONS,
  running: null,
  nextDueAt: '2026-11-30T14:00:00Z',
  runs: [latest, previous],
  pages: [
    { url: LEGAL_AID, checkedAt: '2026-11-23T15:00:00Z', mentions: false, links: false, error: null },
    { url: LAW_FIRM, checkedAt: '2026-11-23T15:00:00Z', mentions: true, links: true, error: null },
  ],
};
const watched: CompetitorSource[] = [
  { id: 'legal-aid', label: 'Legal aid', url: 'https://legalaid.example/rental-junk-fee-ban/', fetchedAt: null, error: null, title: null, headings: [], questions: [] },
];
const index = new Map(QUESTIONS.map((q) => [q.id, q]));

describe('AI citations: one answer', () => {
  it('normalises site paths and page keys', () => {
    expect(sitePath('/il/late-fee')).toBe('/il/late-fee/');
    expect(sitePath('/il/late-fee/index.html')).toBe('/il/late-fee/');
    expect(ownPath(site('/il/late-fee'))).toBe('/il/late-fee/');
    expect(ownPath(other(LAW_FIRM))).toBeNull();
    expect(pageKey('https://www.Example.com/a/b/')).toBe('example.com/a/b');
    expect(pageKey('https://example.com/a/b?p=2')).toBe('example.com/a/b?p=2');
    expect(pageKey('not a url')).toBeNull();
  });

  it('marks site, target page, first pick and named', () => {
    const a = latest.answers[0]!;
    const b = latest.answers[1]!;
    expect(marks(a, '/il/late-fee/')).toEqual({ site: true, page: true, first: true, named: true });
    expect(marks(b, '/il/banned-fees/')).toEqual({ site: true, page: false, first: false, named: false });
    expect(marks(answer({ questionId: 'pet-fee', engine: 'openai' }), null)).toEqual({ site: false, page: false, first: false, named: false });
  });
});

describe('AI citations: a run', () => {
  const report = buildAiReport(data, watched, sitePaths);

  it('picks the newest finished run and the finished run before it', () => {
    expect(report.latest?.id).toBe(2);
    expect(report.previous?.id).toBe(1);
    const withInterrupted = buildAiReport({ ...data, runs: [run(3, '2026-11-25T00:00:00Z', [], 'interrupted'), latest, previous] }, [], []);
    expect(withInterrupted.latest?.id).toBe(2);
    expect(buildAiReport({ ...data, runs: [] }, [], []).latest).toBeNull();
  });

  it('counts per engine, leaving failed answers out of the base', () => {
    const p = report.engines.find((e) => e.engine === 'perplexity')!;
    expect(p).toMatchObject({ asked: 3, failed: 1, models: ['m1'] });
    expect(p.counts).toEqual({ answered: 2, site: 2, page: 1, withTarget: 2, first: 1, named: 1 });
    const g = report.engines.find((e) => e.engine === 'gemini')!;
    expect(g.counts).toMatchObject({ answered: 1, site: 1, page: 1, first: 1 });
  });

  it('compares like for like only: same text, same model, answered both times', () => {
    const deltas = compareRuns(latest, previous, index);
    const p = deltas.find((d) => d.engine === 'perplexity')!;
    expect(p.matched).toBe(2);
    expect(p.before).toMatchObject({ site: 1, page: 1, first: 0 });
    expect(p.now).toMatchObject({ site: 2, page: 1, first: 1 });
    const g = deltas.find((d) => d.engine === 'gemini')!;
    expect(g).toMatchObject({ matched: 0, modelChanged: 1 });
    // Reworded question: not compared.
    const reworded = run(4, '2026-11-30T14:00:00Z', [answer({ questionId: 'late-fee', engine: 'perplexity', question: 'Other text?' })]);
    expect(compareRuns(reworded, latest, index)).toEqual([]);
  });

  it('ranks domains by answers, sharing ranks on ties, with the previous rank', () => {
    const domains = rankDomains(latest, previous);
    expect(domains[0]!).toMatchObject({ domain: 'feestate.com', answers: 3, own: true, rank: 1, previousRank: 3 }); // previous run: two domains tied at 1
    const lawFirm = domains.find((d) => d.domain === 'lawfirm.example')!;
    expect(lawFirm).toMatchObject({ answers: 2, citations: 2, rank: 2 });
    const legalAid = domains.find((d) => d.domain === 'legalaid.example')!;
    expect(legalAid.rank).toBe(2);
    expect(report.ownRank).toBe(1);
    expect(report.previousOwnRank).toBe(3);
  });

  it('lists cited pages with their check, the watch list and pages to win', () => {
    const legal = report.pages.find((p) => p.key === 'legalaid.example/rental-junk-fee-ban')!;
    expect(legal).toMatchObject({ answers: 2, engines: ['perplexity', 'openai'], previousAnswers: 2, toWin: true });
    expect(legal.watched?.id).toBe('legal-aid');
    expect(legal.check?.mentions).toBe(false);
    const firm = report.pages.find((p) => p.key === 'lawfirm.example/insight/illinois-fees')!;
    expect(firm.answers).toBe(2);
    expect(firm.toWin).toBe(false); // mentions FeeState already
    expect(report.pages.some((p) => p.domain === 'feestate.com')).toBe(false);
    expect(report.pages.some((p) => p.domain === 'news.example')).toBe(false); // no URL
  });

  it('lists the site’s own cited pages', () => {
    expect(report.ownPages).toEqual([
      { path: '/il/late-fee/', answers: 2, firstPicks: 2, engines: ['perplexity', 'gemini'], questionIds: ['late-fee'] },
      { path: '/il/hb-3564/', answers: 1, firstPicks: 0, engines: ['perplexity'], questionIds: ['banned-fees'] },
    ]);
  });

  it('builds one row per question and flags targets that are not site pages', () => {
    const late = report.questions.find((r) => r.question.id === 'late-fee')!;
    expect(late.targetMissing).toBe(false);
    expect(late.cells.perplexity?.marks?.first).toBe(true);
    expect(late.cells.openai).toBeUndefined();
    expect(report.questions.find((r) => r.question.id === 'pet-fee')!.cells.perplexity).toMatchObject({ error: 'timeout', marks: null });
    const missing = buildAiReport({ ...data, questions: [{ id: 'x', text: 'X?', target: '/il/nowhere/' }] }, [], ['/il/']);
    expect(missing.questions[0]!.targetMissing).toBe(true);
  });

  it('counts searches once per answer, ignoring case and spacing', () => {
    expect(searchCounts(latest)).toEqual([{ query: 'Illinois late fee law', count: 1, engines: ['perplexity'] }]);
  });

  it('keeps a trend of finished runs, oldest first', () => {
    expect(report.trend.map((t) => t.runId)).toEqual([1, 2]);
    expect(report.trend[1]!.site).toEqual({ perplexity: 2, openai: 0, gemini: 1 });
    expect(report.trend[0]!.site.perplexity).toBe(1);
  });

  it('writes a Markdown report that says the answers are unchecked API answers', () => {
    const md = aiCitationsMarkdown(report, { date: '2026-11-26' });
    expect(md).toContain('# FeeState AI citations (2026-11-26)');
    expect(md).toMatch(/unchecked AI answers/);
    expect(md).toContain('| Perplexity | m1 | 2/3 | 2/2 | 1/2 | 1/2 | 1/2 |');
    expect(md).toContain('| 1 | **feestate.com** | 3 |');
    expect(md).toContain('https://legalaid.example/rental-junk-fee-ban');
    expect(md).toContain('| /il/late-fee/ | 2 | 2 |');
    expect(md).toContain('## Questions without a page on the site');
    expect(md).toContain('| Can Illinois landlords charge pet fees or pet rent? | legalaid.example, news.example | no |');
    expect(aiCitationsMarkdown(buildAiReport({ ...data, runs: [] }, [], []), { date: 'd' })).toContain('No finished run yet.');
  });
});

describe('AI citations: official sources', () => {
  it('recognises government sites and official code publishers', () => {
    for (const d of ['ilga.gov', 'my.ilga.gov', 'cookcountyil.gov', '311.chicago.gov', 'illinoisattorneygeneral.gov', 'army.mil', 'gov.uk', 'legislation.gov.uk', 'ci.evanston.il.us', 'codelibrary.amlegal.com', 'library.municode.com', 'ecode360.com'])
      expect(isOfficialSource(d), d).toBe(true);
    for (const d of ['illinoislegalaid.org', 'nolo.com', 'law.cornell.edu', 'zillow.com', 'lawlease.us', 'studentlegal.illinois.edu', 'notgov.com', 'amlegal.com.example', 'feestate.com'])
      expect(isOfficialSource(d), d).toBe(false);
  });

  const STATUTE = 'https://www.ilga.gov/legislation/ilcs/fulltext?DocName=076507050K35';
  const CODE = 'https://codelibrary.amlegal.com/codes/chicago/latest/chicago_il/0-0-0-2639124';
  const GUIDE = 'https://guide.example/illinois-fees';
  const one = run(9, '2026-11-26T14:00:00Z', [
    answer({ questionId: 'late-fee', engine: 'openai', citations: [other(STATUTE), other(CODE), other(GUIDE)] }),
    answer({ questionId: 'banned-fees', engine: 'openai', citations: [other(STATUTE), other(CODE), other(GUIDE)] }),
  ]);
  const official = buildAiReport(
    {
      ...data,
      runs: [one],
      pages: [
        { url: STATUTE, checkedAt: null, mentions: null, links: null, error: 'upstream_error' },
        { url: GUIDE, checkedAt: null, mentions: null, links: null, error: 'robots_disallowed' },
      ],
    },
    [],
    ['/il/'],
  );

  it('keeps official sources in the ranking but never as pages to win', () => {
    expect(official.domains.find((d) => d.domain === 'ilga.gov')).toMatchObject({ answers: 2, official: true });
    expect(official.domains.find((d) => d.domain === 'guide.example')?.official).toBe(false);
    const byKey = new Map(official.pages.map((p) => [p.domain, p]));
    expect(byKey.get('ilga.gov')).toMatchObject({ answers: 2, official: true, toWin: false });
    expect(byKey.get('codelibrary.amlegal.com')).toMatchObject({ answers: 2, official: true, toWin: false });
    expect(byKey.get('guide.example')).toMatchObject({ answers: 2, official: false, toWin: true });
  });

  it('marks official domains and says why a page check failed in the Markdown', () => {
    const md = aiCitationsMarkdown(official, { date: '2026-11-26' });
    expect(md).toContain('| ilga.gov (official) | 2 |');
    expect(md).toContain('Official sources (government sites, official code publishers) are left out: they will not mention FeeState.');
    expect(md).toContain('| https://guide.example/illinois-fees | 2 | OpenAI | failed (robots.txt blocks) | failed (robots.txt blocks) | no |');
    expect(md).not.toContain('| https://www.ilga.gov/');
    expect(md).not.toContain('| https://codelibrary.amlegal.com/');
  });
});

describe('AI citations: FeeState settings', () => {
  it('takes feestate.com as its own domain, subdomains included', () => {
    expect(aiSiteName()).toBe('FeeState');
    expect(isOwnDomain('feestate.com')).toBe(true);
    expect(isOwnDomain('www.feestate.com')).toBe(true);
    expect(isOwnDomain('notfeestate.com')).toBe(false);
  });

  it('treats the code publishers FeeState cites and government sites as official', () => {
    for (const host of CONSOLE.officialHosts) expect(isOfficialSource(`library.${host}`), host).toBe(true);
    expect(isOfficialSource('ilga.gov')).toBe(true);
    expect(isOfficialSource('chicago.gov')).toBe(true);
  });

  it('can be pointed at another site and back', () => {
    try {
      configureAiCitations({ ownDomain: 'example.org', siteName: 'Other', officialHosts: [], officialGovernment: false });
      expect(isOfficialSource('ilga.gov')).toBe(false);
      expect(isOwnDomain('feestate.com')).toBe(false);
    } finally {
      configureAiCitations(FEESTATE);
    }
    expect(isOwnDomain('feestate.com')).toBe(true);
  });
});
