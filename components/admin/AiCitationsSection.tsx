'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Drawer, DrawerHeader } from '@astryxdesign/core/Drawer';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Grid } from '@astryxdesign/core/Grid';
import { Heading } from '@astryxdesign/core/Heading';
import { Link } from '@astryxdesign/core/Link';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { Spinner } from '@astryxdesign/core/Spinner';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Switch } from '@astryxdesign/core/Switch';
import { Tab, TabList } from '@astryxdesign/core/TabList';
import { Table, pixel, proportional } from '@astryxdesign/core/Table';
import { Text } from '@astryxdesign/core/Text';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AdminError, adminApi, when, type AiAnswerDetail, type AiCitations, type AiEngine, type CompetitorSource } from '@/lib/adminApi';
import {
  CHECK_ERROR_LABEL,
  ENGINES,
  ENGINE_LABEL,
  WIN_MIN_ANSWERS,
  aiCitationsMarkdown,
  buildAiReport,
  type AiReport,
  type DomainRow,
  type EngineDelta,
  type EngineSummary,
  type OwnPageRow,
  type PageRow,
  type QuestionCell,
  type QuestionRow,
  type SearchCount,
} from '@/lib/seo/aiCitations';
import type { SiteInventory } from '@/lib/seo/types';

// AI citations: once a week the backend asks fixed landlord questions to AI engines through their
// APIs and records the pages each answer cites (docs/admin-api.md, v1.7). This section shows which
// pages keep being cited, whether FeeState is among them, and what changed since the last run, by
// the fixed rules in lib/seo/aiCitations.ts. API answers are not what the consumer apps show, and
// the answers are unchecked: nothing here is site content.

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');
type Loaded<T> = { state: 'loading' } | { state: 'ok'; value: T } | { state: 'failed'; message: string };
type TabId = 'pages' | 'domains' | 'own' | 'questions' | 'searches';

const tick = { fontSize: 12, fill: 'var(--color-text-secondary, #4E606F)' };
const grid = 'var(--color-border, rgba(5, 54, 89, 0.1))';
const ENGINE_COLOR: Record<AiEngine, string> = {
  perplexity: 'var(--color-data-categorical-teal, #08A3A3)',
  openai: 'var(--color-data-categorical-blue, #0171E3)',
  gemini: 'var(--color-data-categorical-orange, #EB6E00)',
};
const engineList = (engines: AiEngine[]) => engines.map((e) => ENGINE_LABEL[e]).join(', ');
const RUN_ERRORS: Record<string, string> = {
  busy: 'A run is already going.',
  too_soon: 'A run started less than 20 hours ago. Each run is paid per question, so runs are at most one a day.',
  not_configured: 'No AI engine is configured on the server.',
};

export function AiCitationsSection({ inventory }: { inventory: SiteInventory }) {
  const [data, setData] = useState<Loaded<AiCitations>>({ state: 'loading' });
  const [competitors, setCompetitors] = useState<CompetitorSource[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [tab, setTab] = useState<TabId>('pages');
  const [open, setOpen] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(
    () =>
      adminApi
        .aiCitations()
        .then((value) => setData({ state: 'ok', value }))
        .catch((e) => setData({ state: 'failed', message: errorText(e) })),
    [],
  );
  useEffect(() => {
    load();
    adminApi
      .competitors()
      .then((r) => setCompetitors(r.sources))
      .catch((e) => setError(errorText(e)));
  }, [load]);

  // While a run is going, ask again every 15 s until it is done.
  const running = data.state === 'ok' ? data.value.running : null;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [running, load]);

  const sitePaths = useMemo(() => inventory.pages.map((p) => p.path), [inventory]);
  const report = useMemo(() => (data.state === 'ok' ? buildAiReport(data.value, competitors, sitePaths) : null), [data, competitors, sitePaths]);

  if (data.state === 'loading') return <Spinner label="Loading…" />;
  if (data.state === 'failed') return <Banner status="error" title="Could not load AI citations" description={data.message} />;
  const v = data.value;
  const configured = v.engines.filter((e) => e.configured);

  async function runNow() {
    const calls = v.questions.length * configured.length;
    if (!window.confirm(`Ask ${v.questions.length} questions to ${configured.length} engine${configured.length === 1 ? '' : 's'} now? That is ${calls} paid API calls.`)) return;
    setStarting(true);
    try {
      await adminApi.runAiCitations();
      await load();
    } catch (e) {
      setError((e instanceof AdminError ? RUN_ERRORS[e.code] : undefined) ?? errorText(e));
    } finally {
      setStarting(false);
    }
  }

  function exportMarkdown() {
    if (!report) return;
    const date = new Date().toISOString().slice(0, 10);
    const md = aiCitationsMarkdown(report, { date });
    navigator.clipboard?.writeText(md).then(
      () => setCopied(true),
      () => setCopied(false),
    );
    const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `feestate-ai-citations-${date}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function watch(row: PageRow) {
    try {
      const r = await adminApi.addCompetitor(row.url, row.title ?? undefined);
      setCompetitors(r.sources);
    } catch (e) {
      setError(errorText(e));
    }
  }
  async function unwatch(source: CompetitorSource) {
    try {
      const r = await adminApi.removeCompetitor(source.id);
      setCompetitors(r.sources);
    } catch (e) {
      setError(errorText(e));
    }
  }

  const latest = report?.latest ?? null;
  const toWin = report?.pages.filter((p) => p.toWin).length ?? 0;

  return (
    <>
      <HStack gap={4} vAlign="center" wrap="wrap">
        <Heading level={1}>AI citations</Heading>
        <Button
          label={running ? 'Run in progress' : 'Run now'}
          size="sm"
          isLoading={starting}
          isDisabled={Boolean(running) || configured.length === 0}
          onClick={runNow}
        />
        <Button label={copied ? 'Copied and downloaded' : 'Export Markdown'} size="sm" variant="secondary" isDisabled={!latest} onClick={exportMarkdown} />
      </HStack>
      <Text type="supporting" color="secondary">
        Once a week the server asks {v.questions.length} fixed landlord questions to each configured AI engine through its API and records the pages
        each answer cites. API answers can differ from what the ChatGPT, Perplexity and Gemini apps show, and the same question can get a different
        answer from one week to the next: read single-week changes with care. The answers are unchecked AI text and may be wrong about the law;
        nothing here goes on the site.
      </Text>
      {error ? <Banner status="error" title="Something failed" description={error} isDismissable onDismiss={() => setError(null)} /> : null}

      <Card padding={4}>
        <VStack gap={3}>
          <Heading level={2}>Engines</Heading>
          <VStack gap={1}>
            {v.engines.map((e) => (
              <HStack key={e.id} gap={2} vAlign="center">
                <Badge variant={e.configured ? 'success' : 'neutral'} label={e.configured ? 'on' : 'not connected'} />
                <Text>
                  {ENGINE_LABEL[e.id]} · {e.configured ? `model ${e.model}` : `set ${e.id.toUpperCase()}_API_KEY on the server`}
                </Text>
              </HStack>
            ))}
          </VStack>
          {running ? (
            <ProgressBar label={`Run started ${when(running.startedAt)}: ${running.done} of ${running.total} answers`} value={running.done} max={running.total} />
          ) : null}
          <Text type="supporting" color="secondary">
            {latest ? `Latest run: ${when(latest.startedAt)}${latest.status === 'interrupted' ? ' (interrupted)' : ''}. ` : 'No run yet. '}
            {v.nextDueAt ? `Next scheduled run: ${when(v.nextDueAt)}.` : configured.length ? '' : 'Nothing runs until at least one engine has a key (see deploy/README.md).'}
          </Text>
        </VStack>
      </Card>

      {!latest ? (
        <Card padding={6}>
          <EmptyState
            isCompact
            title={configured.length ? 'No answers yet' : 'No AI engine is connected'}
            description={
              configured.length
                ? 'The first run starts on its own within an hour of the server noticing it is due, or press “Run now”.'
                : 'Set PERPLEXITY_API_KEY, OPENAI_API_KEY or GEMINI_API_KEY in the server’s .env and recreate the API container (see deploy/README.md).'
            }
          />
        </Card>
      ) : report ? (
        <>
          <Summary report={report} />
          {report.trend.length >= 2 ? <TrendCard report={report} /> : null}
          <TabList value={tab} onChange={(t) => setTab(t as TabId)} hasDivider>
            <Tab value="pages" label={`Pages to win (${toWin})`} />
            <Tab value="domains" label={`Cited domains (${report.domains.length})`} />
            <Tab value="own" label={`FeeState pages cited (${report.ownPages.length})`} />
            <Tab value="questions" label={`Per question (${report.questions.length})`} />
            <Tab value="searches" label={`AI searches (${report.searches.length})`} />
          </TabList>
          {tab === 'pages' ? <PagesTab pages={report.pages} added={competitors.filter((c) => c.added)} onWatch={watch} onUnwatch={unwatch} /> : null}
          {tab === 'domains' ? <DomainsTab domains={report.domains} hasPrevious={Boolean(report.previous)} /> : null}
          {tab === 'own' ? <OwnTab rows={report.ownPages} /> : null}
          {tab === 'questions' ? <QuestionsTab rows={report.questions} engines={report.engines.map((s) => s.engine)} onOpen={setOpen} /> : null}
          {tab === 'searches' ? <SearchesTab rows={report.searches} /> : null}
        </>
      ) : null}

      <AnswerDrawer id={open} onClose={() => setOpen(null)} />
    </>
  );
}

// ---------------------------------------------------------------- summary

function Summary({ report }: { report: AiReport }) {
  return (
    <Grid columns={{ minWidth: 240 }} gap={4}>
      {report.engines.map((s) => (
        <EngineTile key={s.engine} s={s} d={report.deltas.find((x) => x.engine === s.engine)} hasPrevious={Boolean(report.previous)} />
      ))}
      <Card padding={4}>
        <VStack gap={1}>
          <Text type="supporting" color="secondary">
            FeeState among cited domains
          </Text>
          <Text type="display-3" hasTabularNumbers>
            {report.ownRank ? `#${report.ownRank}` : 'not cited'}
          </Text>
          <Text type="supporting" color="secondary">
            {report.previous ? `previous run: ${report.previousOwnRank ? `#${report.previousOwnRank}` : 'not cited'} · ` : ''}
            {report.domains.length} domains, ranked by answers citing them
          </Text>
        </VStack>
      </Card>
    </Grid>
  );
}

function change(before: number, now: number) {
  return before === now ? `${now} (no change)` : `${before} → ${now}`;
}

function EngineTile({ s, d, hasPrevious }: { s: EngineSummary; d: EngineDelta | undefined; hasPrevious: boolean }) {
  const c = s.counts;
  return (
    <Card padding={4}>
      <VStack gap={1}>
        <Text type="supporting" color="secondary">
          {ENGINE_LABEL[s.engine]} · {s.models.join(', ') || 'model not reported'}
        </Text>
        <Text type="display-3" hasTabularNumbers>
          {c.site} / {c.answered}
        </Text>
        <Text type="supporting" color="secondary">
          answers cite FeeState · target page {c.page}/{c.withTarget} · first {c.first} · named {c.named}
          {s.failed ? ` · ${s.failed} failed` : ''}
        </Text>
        {d && d.matched ? (
          <Text type="supporting" color="secondary">
            Same {d.matched} questions as the previous run: cite {change(d.before.site, d.now.site)}, target {change(d.before.page, d.now.page)}, first{' '}
            {change(d.before.first, d.now.first)}
            {d.modelChanged ? ` · ${d.modelChanged} left out (model changed)` : ''}
          </Text>
        ) : d && d.modelChanged ? (
          <Text type="supporting" color="secondary">
            Not compared with the previous run: the engine answered with a different model ({d.modelChanged} questions).
          </Text>
        ) : hasPrevious ? (
          <Text type="supporting" color="secondary">
            Nothing to compare with the previous run.
          </Text>
        ) : null}
      </VStack>
    </Card>
  );
}

function TrendCard({ report }: { report: AiReport }) {
  const engines = ENGINES.filter((e) => report.trend.some((t) => t.site[e] !== undefined));
  const rows = report.trend.map((t) => ({ date: t.date, ...Object.fromEntries(engines.map((e) => [e, t.site[e] ?? null])) }));
  return (
    <Card padding={4}>
      <VStack gap={3}>
        <Heading level={2}>Answers citing FeeState, by run</Heading>
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={rows} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
            <CartesianGrid horizontal vertical={false} stroke={grid} />
            <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} tick={tick} axisLine={false} tickLine={false} />
            <YAxis allowDecimals={false} tick={tick} axisLine={false} tickLine={false} width={30} />
            <Tooltip />
            <Legend />
            {engines.map((e) => (
              <Line key={e} type="linear" dataKey={e} name={ENGINE_LABEL[e]} stroke={ENGINE_COLOR[e]} strokeWidth={2} dot connectNulls={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
        <Text type="supporting" color="secondary">
          Counts of answers, out of the questions each engine answered that week (failed answers are left out). A model change at the engine can move
          these numbers on its own; the tiles above compare like for like.
        </Text>
      </VStack>
    </Card>
  );
}

// ---------------------------------------------------------------- tabs

type PageTableRow = Record<string, unknown> & PageRow;
type DomainTableRow = Record<string, unknown> & DomainRow;
type OwnTableRow = Record<string, unknown> & OwnPageRow;
type QuestionTableRow = Record<string, unknown> & QuestionRow & { key: string };
type SearchTableRow = Record<string, unknown> & SearchCount;

function checkBadge(value: boolean | null | undefined, error: string | null | undefined) {
  if (error && value == null) return <Badge variant="warning" label={CHECK_ERROR_LABEL[error] ?? error} />;
  if (value === true) return <Badge variant="success" label="yes" />;
  if (value === false) return <Badge variant="neutral" label="no" />;
  return <Badge variant="neutral" label="not checked" />;
}

function PagesTab({
  pages,
  added,
  onWatch,
  onUnwatch,
}: {
  pages: PageRow[];
  added: CompetitorSource[];
  onWatch: (p: PageRow) => Promise<void>;
  onUnwatch: (s: CompetitorSource) => Promise<void>;
}) {
  const [onlyWin, setOnlyWin] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const shown = (onlyWin ? pages.filter((p) => p.toWin) : pages) as PageTableRow[];
  return (
    <VStack gap={3}>
      <Text type="supporting" color="secondary">
        Pages other sites publish that the engines cited in the latest run, most cited first. A page to win is cited by {WIN_MIN_ANSWERS} or more
        answers and does not mention FeeState (the server reads each cited page once a week, under its robots.txt, and keeps only whether it mentions
        or links to FeeState). Pages on government sites and official code publishers are marked “official” and are never pages to win: they will
        not mention FeeState. What to do about one (a correction, a guest article, a listing) is the owner’s call; “Watch” adds it to the competitor
        pages read for Page ideas.
      </Text>
      <Switch label="Only pages to win" value={onlyWin} onChange={(x) => setOnlyWin(x)} />
      {shown.length ? (
        <Card padding={4}>
          <Table<PageTableRow>
            data={shown}
            idKey="key"
            density="compact"
            textOverflow="wrap"
            verticalAlign="top"
            columns={[
              {
                key: 'url',
                header: 'Page',
                width: proportional(4),
                renderCell: (r) => (
                  <VStack gap={0} hAlign="start">
                    <HStack gap={2} vAlign="center" wrap="wrap">
                      <Link href={r.url} isExternalLink>
                        {r.title || r.key}
                      </Link>
                      {r.official ? <Badge variant="neutral" label="official" /> : null}
                    </HStack>
                    <Text type="supporting" color="secondary">
                      {r.key} · questions: {r.questionIds.join(', ')}
                    </Text>
                  </VStack>
                ),
              },
              {
                key: 'answers',
                header: 'Answers',
                width: pixel(96),
                align: 'end',
                renderCell: (r) => (r.previousAnswers === null || r.previousAnswers === r.answers ? String(r.answers) : `${r.previousAnswers} → ${r.answers}`),
              },
              { key: 'engines', header: 'Engines', width: proportional(2), renderCell: (r) => engineList(r.engines) },
              { key: 'mentions', header: 'Mentions us', width: pixel(150), renderCell: (r) => checkBadge(r.check?.mentions, r.check?.error) },
              { key: 'links', header: 'Links to us', width: pixel(150), renderCell: (r) => checkBadge(r.check?.links, r.check?.error) },
              {
                key: 'watched',
                header: 'Competitor pages',
                width: pixel(160),
                renderCell: (r) =>
                  r.watched ? (
                    r.watched.added ? (
                      <Button
                        label="Stop watching"
                        size="sm"
                        variant="secondary"
                        isLoading={busy === r.key}
                        onClick={async () => {
                          setBusy(r.key);
                          await onUnwatch(r.watched!);
                          setBusy(null);
                        }}
                      />
                    ) : (
                      <Badge variant="info" label="fixed list" />
                    )
                  ) : (
                    <Button
                      label="Watch"
                      size="sm"
                      variant="secondary"
                      isLoading={busy === r.key}
                      onClick={async () => {
                        setBusy(r.key);
                        await onWatch(r);
                        setBusy(null);
                      }}
                    />
                  ),
              },
            ]}
          />
        </Card>
      ) : (
        <Card padding={6}>
          <EmptyState isCompact title={onlyWin ? 'No page to win in this run' : 'No other site was cited'} description={onlyWin ? 'Turn the switch off to see every cited page.' : ''} />
        </Card>
      )}
      {added.length ? (
        <Card padding={4}>
          <VStack gap={2}>
            <Heading level={3}>Competitor pages you added ({added.length})</Heading>
            <Text type="supporting" color="secondary">
              Read once a week with the fixed competitor list; their headings and questions feed Page ideas.
            </Text>
            {added.map((c) => (
              <HStack key={c.id} gap={2} vAlign="center" wrap="wrap">
                <Link href={c.url} isExternalLink>
                  {c.label}
                </Link>
                <Text type="supporting" color="secondary">
                  {c.fetchedAt ? `read ${when(c.fetchedAt)}` : 'not read yet'}
                  {c.error ? ` · ${c.error.replace(/_/g, ' ')}` : ''}
                </Text>
                <Button
                  label="Stop watching"
                  size="sm"
                  variant="secondary"
                  isLoading={busy === c.id}
                  onClick={async () => {
                    setBusy(c.id);
                    await onUnwatch(c);
                    setBusy(null);
                  }}
                />
              </HStack>
            ))}
          </VStack>
        </Card>
      ) : null}
    </VStack>
  );
}

function DomainsTab({ domains, hasPrevious }: { domains: DomainRow[]; hasPrevious: boolean }) {
  return (
    <Card padding={4}>
      <VStack gap={3}>
        <Text type="supporting" color="secondary">
          Every domain the latest run cited, ranked by the number of answers citing it (equal counts share a rank). “official” marks government sites
          and official code publishers.
        </Text>
        <Table<DomainTableRow>
          data={domains as DomainTableRow[]}
          idKey="domain"
          density="compact"
          textOverflow="truncate"
          columns={[
            { key: 'rank', header: 'Rank', width: pixel(64), align: 'end' },
            {
              key: 'domain',
              header: 'Domain',
              width: proportional(3),
              renderCell: (r) =>
                r.own ? (
                  <Badge variant="success" label={r.domain} />
                ) : r.official ? (
                  <HStack gap={2} vAlign="center">
                    <span>{r.domain}</span>
                    <Badge variant="neutral" label="official" />
                  </HStack>
                ) : (
                  r.domain
                ),
            },
            { key: 'answers', header: 'Answers', width: pixel(90), align: 'end' },
            { key: 'citations', header: 'Citations', width: pixel(90), align: 'end' },
            { key: 'engines', header: 'Engines', width: proportional(2), renderCell: (r) => engineList(r.engines) },
            ...(hasPrevious
              ? [{ key: 'previousRank', header: 'Previous rank', width: pixel(120), align: 'end' as const, renderCell: (r: DomainTableRow) => (r.previousRank ? String(r.previousRank) : 'new') }]
              : []),
          ]}
        />
      </VStack>
    </Card>
  );
}

function OwnTab({ rows }: { rows: OwnPageRow[] }) {
  if (!rows.length)
    return (
      <Card padding={6}>
        <EmptyState isCompact title="No FeeState page was cited in this run" description="The per-question tab shows what each engine cited instead." />
      </Card>
    );
  return (
    <Card padding={4}>
      <Table<OwnTableRow>
        data={rows as OwnTableRow[]}
        idKey="path"
        density="compact"
        textOverflow="wrap"
        columns={[
          { key: 'path', header: 'Page', width: proportional(2) },
          { key: 'answers', header: 'Answers', width: pixel(90), align: 'end' },
          { key: 'firstPicks', header: 'Cited first', width: pixel(100), align: 'end' },
          { key: 'engines', header: 'Engines', width: proportional(2), renderCell: (r) => engineList(r.engines) },
          { key: 'questionIds', header: 'Questions', width: proportional(3), renderCell: (r) => r.questionIds.join(', ') },
        ]}
      />
    </Card>
  );
}

function cellBadge(c: QuestionCell) {
  if (!c.marks) return <Badge variant="warning" label={`failed (${c.error})`} />;
  const m = c.marks;
  if (m.first) return <Badge variant="success" label="FeeState first" />;
  if (m.page) return <Badge variant="success" label="target page" />;
  if (m.site) return <Badge variant="info" label="other FeeState page" />;
  return <Badge variant="neutral" label="not cited" />;
}

function QuestionsTab({ rows, engines, onOpen }: { rows: QuestionRow[]; engines: AiEngine[]; onOpen: (id: number) => void }) {
  const [onlyNoPage, setOnlyNoPage] = useState(false);
  const noPage = rows.filter((r) => r.question.target === null).length;
  const shown = onlyNoPage ? rows.filter((r) => r.question.target === null) : rows;
  return (
    <Card padding={4}>
      <VStack gap={3}>
        <Text type="supporting" color="secondary">
          Each fixed question, the page meant to answer it, and what each engine cited (first three domains). “Read” opens the stored answer.
          {noPage
            ? ` ${noPage} question${noPage === 1 ? ' has' : 's have'} no page on the site yet: they are asked anyway, and what the engines cite for them shows what a new page would compete with. When a page is added, its path goes in the question list (server/src/ai-questions.js).`
            : ''}
        </Text>
        {noPage ? <Switch label={`Only questions without a page (${noPage})`} value={onlyNoPage} onChange={(x) => setOnlyNoPage(x)} /> : null}
        <Table<QuestionTableRow>
          data={shown.map((r) => ({ ...r, key: r.question.id })) as QuestionTableRow[]}
          idKey="key"
          density="compact"
          textOverflow="wrap"
          verticalAlign="top"
          columns={[
            {
              key: 'question',
              header: 'Question',
              width: proportional(3),
              renderCell: (r) => (
                <VStack gap={1} hAlign="start">
                  <Text>{r.question.text}</Text>
                  {r.question.target === null ? (
                    <Badge variant="warning" label="no page on the site" />
                  ) : r.targetMissing ? (
                    <Badge variant="error" label={`${r.question.target} is not a site page`} />
                  ) : (
                    <Text type="supporting" color="secondary">
                      {r.question.target}
                    </Text>
                  )}
                </VStack>
              ),
            },
            ...engines.map((e) => ({
              key: e,
              header: ENGINE_LABEL[e],
              width: proportional(2),
              renderCell: (r: QuestionTableRow) => {
                const c = r.cells[e];
                if (!c) return '—';
                return (
                  <VStack gap={1} hAlign="start">
                    <HStack gap={1} wrap="wrap">
                      {cellBadge(c)}
                      {c.marks?.named ? <Badge variant="info" label="named" /> : null}
                    </HStack>
                    <Text type="supporting" color="secondary">
                      {c.domains.join(', ') || 'no citations'}
                    </Text>
                    <Button label="Read" size="sm" variant="secondary" onClick={() => onOpen(c.answerId)} />
                  </VStack>
                );
              },
            })),
          ]}
        />
      </VStack>
    </Card>
  );
}

function SearchesTab({ rows }: { rows: SearchCount[] }) {
  return (
    <Card padding={4}>
      <VStack gap={3}>
        <Text type="supporting" color="secondary">
          The web searches the engines report running to answer the questions (OpenAI and Gemini report them; Perplexity does not). They show how the
          engines phrase the subject, which can suggest wording for titles and questions on the site.
        </Text>
        {rows.length ? (
          <Table<SearchTableRow>
            data={rows as SearchTableRow[]}
            idKey="query"
            density="compact"
            textOverflow="wrap"
            columns={[
              { key: 'query', header: 'Search', width: proportional(4) },
              { key: 'count', header: 'Answers', width: pixel(90), align: 'end' },
              { key: 'engines', header: 'Engines', width: proportional(2), renderCell: (r) => engineList(r.engines) },
            ]}
          />
        ) : (
          <EmptyState isCompact title="No searches reported in this run" description="" />
        )}
      </VStack>
    </Card>
  );
}

// ---------------------------------------------------------------- one answer

function AnswerDrawer({ id, onClose }: { id: number | null; onClose: () => void }) {
  const [answer, setAnswer] = useState<Loaded<AiAnswerDetail>>({ state: 'loading' });
  useEffect(() => {
    if (id === null) return;
    setAnswer({ state: 'loading' });
    adminApi
      .aiAnswer(id)
      .then((value) => setAnswer({ state: 'ok', value }))
      .catch((e) => setAnswer({ state: 'failed', message: errorText(e) }));
  }, [id]);
  const close = (isOpen: boolean) => {
    if (!isOpen) onClose();
  };
  const a = answer.state === 'ok' ? answer.value : null;
  return (
    <Drawer isOpen={id !== null} onOpenChange={close} label="AI answer" width={640}>
      <VStack gap={4}>
        <DrawerHeader title={a ? `${ENGINE_LABEL[a.engine]} answer` : 'AI answer'} subtitle={a ? `${a.model ?? 'model not reported'} · ${when(a.askedAt)}` : undefined} onOpenChange={close} />
        {answer.state === 'loading' ? <Spinner label="Loading…" /> : null}
        {answer.state === 'failed' ? <Banner status="error" title="Could not load the answer" description={answer.message} /> : null}
        {a ? (
          <>
            <Banner
              status="warning"
              title="Unchecked AI answer"
              description="Written by the engine, not checked by anyone. It may state draft provisions or other states’ rules as Illinois law. Do not copy it into the site."
            />
            <VStack gap={1}>
              <Text type="supporting" color="secondary">
                Question
              </Text>
              <Text>{a.question}</Text>
            </VStack>
            {a.error ? <Banner status="error" title={`No answer (${a.error})`} description="The engine failed for this question in this run." /> : null}
            {a.text ? <Text style={{ whiteSpace: 'pre-wrap' }}>{a.text}</Text> : null}
            <VStack gap={1}>
              <Text type="supporting" color="secondary">
                Citations, in the engine’s order
              </Text>
              {a.citations.length ? (
                a.citations.map((c, i) => (
                  <Text key={`${i}-${c.url ?? c.domain}`}>
                    {i + 1}.{' '}
                    {c.url ? (
                      <Link href={c.url} isExternalLink>
                        {c.title || c.url}
                      </Link>
                    ) : (
                      `${c.title || c.domain} (link not resolved)`
                    )}
                  </Text>
                ))
              ) : (
                <Text>None.</Text>
              )}
            </VStack>
            {a.searches.length ? (
              <VStack gap={1}>
                <Text type="supporting" color="secondary">
                  Searches the engine ran
                </Text>
                {a.searches.map((s) => (
                  <Text key={s}>{s}</Text>
                ))}
              </VStack>
            ) : null}
          </>
        ) : null}
      </VStack>
    </Drawer>
  );
}
