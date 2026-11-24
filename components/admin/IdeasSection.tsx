'use client';

import { useEffect, useMemo, useState } from 'react';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Collapsible } from '@astryxdesign/core/Collapsible';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Heading } from '@astryxdesign/core/Heading';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Spinner } from '@astryxdesign/core/Spinner';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Switch } from '@astryxdesign/core/Switch';
import { Tab, TabList } from '@astryxdesign/core/TabList';
import { Table, pixel, proportional } from '@astryxdesign/core/Table';
import { Text } from '@astryxdesign/core/Text';
import { TextArea } from '@astryxdesign/core/TextArea';
import {
  adminApi,
  when,
  type CompetitorSource,
  type IdeaDecision,
  type IdeaStatus,
  type IndexNow,
  type InspectionResult,
  type Inspections,
  type KeywordResult,
  type Keywords,
  type Search,
  type SearchRange,
  type Traffic,
} from '@/lib/adminApi';
import {
  ACTION_VERDICTS,
  FLAG_TEXT,
  KIND_LABEL,
  SEARCH_MIN_IMPRESSIONS,
  VERDICT_LABEL,
  buildIdeas,
  ideasMarkdown,
  type Evidence,
  type Idea,
  type IdeaKind,
  type QueryRoute,
  type RisingQuery,
  type SearchRow,
  type SearchVerdict,
} from '@/lib/seo/ideas';
import { keywordSeeds } from '@/lib/seo/terms';
import type { SiteInventory } from '@/lib/seo/types';

// Page ideas: suggestions for pages to add or improve, from Search Console, Bing, GA4 landing
// pages, competitor outlines and Google's index status, scored by fixed rules in lib/seo/ideas.ts.
// Nothing here writes or publishes content; the owner records a decision per idea.
// Contract: docs/admin-api.md (v1.3, v1.4). One tab per kind of idea, plus rising searches and
// the index status of the site's pages.

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');
const KINDS: IdeaKind[] = ['new-page', 'new-local', 'faq', 'improve', 'competitor', 'other-state'];
type TabId = IdeaKind | 'searches' | 'rising' | 'index' | 'indexnow';
const STATUSES: { id: IdeaStatus; label: string }[] = [
  { id: 'planned', label: 'Planned' },
  { id: 'later', label: 'Later' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'done', label: 'Done' },
];
const STATUS_BADGE: Record<IdeaStatus, 'success' | 'info' | 'neutral'> = { planned: 'success', later: 'info', rejected: 'neutral', done: 'neutral' };
const SOURCE_NAME: Record<Evidence['source'], string> = { google: 'Google', bing: 'Bing', 'bing-keyword': 'Bing keyword research', competitor: 'Competitor' };

type Loaded<T> = { state: 'loading' } | { state: 'ok'; value: T } | { state: 'failed'; message: string };
type RisingRow = Record<string, unknown> & RisingQuery & { key: string };
type IndexRow = Record<string, unknown> & InspectionResult;

type SourceBadge = 'ok' | 'loading' | 'not connected' | 'error';
type SourceRow = { label: string; state: string; badge: SourceBadge };

/** One row of the data-sources list. Without an explicit badge, it follows from the state text. */
function source(label: string, state: string, badge?: SourceBadge): SourceRow {
  const derived: SourceBadge =
    state === 'loading' ? 'loading' : state === 'not connected' ? 'not connected' : state === 'error' || state === 'failed' ? 'error' : 'ok';
  return { label, state, badge: badge ?? derived };
}

function sourceState(s: Search['google'] | Search['bing'] | undefined): string {
  if (!s) return 'loading';
  if (!s.configured) return 'not connected';
  if (s.error) return 'error';
  return s.dataThrough ? `data through ${s.dataThrough}` : 'connected, no data yet';
}

/** Ask the server again while it reports pending items (it stops starting new ones after 15 s). */
async function untilDone<T extends { configured: boolean }>(
  load: () => Promise<T>,
  pending: (r: T) => boolean,
  set: (r: T) => void,
  stopped: () => boolean,
  rounds = 8,
): Promise<void> {
  for (let round = 0; round < rounds && !stopped(); round += 1) {
    const res = await load();
    if (stopped()) return;
    set(res);
    if (!res.configured || !pending(res)) return;
    await new Promise((r) => setTimeout(r, 1500));
  }
}

export function IdeasSection({ inventory }: { inventory: SiteInventory }) {
  const [range, setRange] = useState<SearchRange>('28d');
  const [tab, setTab] = useState<TabId | null>(null);
  const [search, setSearch] = useState<Loaded<Search>>({ state: 'loading' });
  const [traffic, setTraffic] = useState<Loaded<Traffic>>({ state: 'loading' });
  const [competitors, setCompetitors] = useState<Loaded<CompetitorSource[]>>({ state: 'loading' });
  const [decisions, setDecisions] = useState<IdeaDecision[]>([]);
  const [keywords, setKeywords] = useState<{ configured: boolean | null; results: KeywordResult[] }>({ configured: null, results: [] });
  const [inspections, setInspections] = useState<{ configured: boolean | null; results: InspectionResult[] }>({ configured: null, results: [] });
  const [indexNow, setIndexNow] = useState<Loaded<IndexNow>>({ state: 'loading' });
  const [error, setError] = useState<string | null>(null);
  const [hideDecided, setHideDecided] = useState(true);
  const [fetching, setFetching] = useState(false);
  const [copied, setCopied] = useState(false);

  const indexable = useMemo(() => inventory.pages.filter((p) => !p.noindex).map((p) => p.path), [inventory]);

  useEffect(() => {
    setSearch({ state: 'loading' });
    setTraffic({ state: 'loading' });
    adminApi.search(range).then((value) => setSearch({ state: 'ok', value })).catch((e) => setSearch({ state: 'failed', message: errorText(e) }));
    adminApi.traffic(range).then((value) => setTraffic({ state: 'ok', value })).catch((e) => setTraffic({ state: 'failed', message: errorText(e) }));
  }, [range]);

  useEffect(() => {
    adminApi.competitors().then((r) => setCompetitors({ state: 'ok', value: r.sources })).catch((e) => setCompetitors({ state: 'failed', message: errorText(e) }));
    adminApi.ideas().then((r) => setDecisions(r.decisions)).catch((e) => setError(errorText(e)));
    adminApi.indexNow().then((value) => setIndexNow({ state: 'ok', value })).catch((e) => setIndexNow({ state: 'failed', message: errorText(e) }));
    let stop = false;
    const stopped = () => stop;
    untilDone<Keywords>(
      () => adminApi.keywords(keywordSeeds()),
      (r) => r.configured && r.results.some((k) => k.pending),
      (r) => setKeywords(r.configured ? { configured: true, results: r.results } : { configured: false, results: [] }),
      stopped,
    ).catch((e) => setError(errorText(e)));
    untilDone<Inspections>(
      () => adminApi.inspect(indexable),
      (r) => r.configured && r.results.some((k) => k.pending),
      (r) => setInspections(r.configured ? { configured: true, results: r.results } : { configured: false, results: [] }),
      stopped,
    ).catch((e) => setError(errorText(e)));
    return () => {
      stop = true;
    };
  }, [indexable]);

  const result = useMemo(() => {
    if (search.state === 'loading') return null;
    return buildIdeas({
      inventory,
      search: search.state === 'ok' ? search.value : null,
      keywords: keywords.results,
      competitors: competitors.state === 'ok' ? competitors.value : [],
      landingPages: traffic.state === 'ok' && traffic.value.configured ? (traffic.value.landingPages ?? []) : [],
      decisions,
      inspections: inspections.results,
    });
  }, [inventory, search, keywords, competitors, traffic, decisions, inspections]);

  const checked = inspections.results.filter((r) => r.verdict && !r.pending && !r.error);
  // Per-item sources (keywords, index status): any item with an error makes the source a warning,
  // any item still pending keeps it loading. "ok" only when every item answered.
  const keywordsFailed = keywords.results.filter((r) => r.error).length;
  const keywordsPending = keywords.results.filter((r) => r.pending).length;
  const inspectFailed = inspections.results.filter((r) => r.error).length;
  const inspectPending = inspections.results.filter((r) => r.pending).length;
  const sources: SourceRow[] = [
    source('Google Search Console', search.state === 'ok' ? sourceState(search.value.google) : search.state === 'failed' ? 'error' : 'loading'),
    source('Bing Webmaster', search.state === 'ok' ? sourceState(search.value.bing) : search.state === 'failed' ? 'error' : 'loading'),
    keywords.configured === null
      ? source('Bing keyword research', 'loading')
      : !keywords.configured
        ? source('Bing keyword research', 'not connected')
        : source(
            'Bing keyword research',
            `${keywords.results.filter((r) => r.impressions !== null).length} of ${keywords.results.length} keywords${keywordsFailed ? `, ${keywordsFailed} failed` : ''}${keywordsPending ? `, ${keywordsPending} still loading` : ''}`,
            keywordsFailed ? 'error' : keywordsPending ? 'loading' : 'ok',
          ),
    inspections.configured === null
      ? source('Google index status', 'loading')
      : !inspections.configured
        ? source('Google index status', 'not connected')
        : source(
            'Google index status',
            `${checked.length} of ${indexable.length} pages checked, ${checked.filter((r) => r.verdict !== 'PASS').length} not indexed${inspectFailed ? `, ${inspectFailed} failed` : ''}${inspectPending ? `, ${inspectPending} still loading` : ''}`,
            inspectFailed ? 'error' : inspectPending ? 'loading' : 'ok',
          ),
    source(
      'IndexNow',
      indexNow.state !== 'ok'
        ? indexNow.state === 'failed'
          ? 'error'
          : 'loading'
        : !indexNow.value.configured
          ? 'not connected'
          : indexNow.value.runs[0]
            ? `last run ${when(indexNow.value.runs[0].at)}: ${indexNow.value.runs[0].status === 'submitted' ? `${indexNow.value.runs[0].submitted} pages sent` : indexNow.value.runs[0].status === 'nothing_due' ? 'nothing new' : `failed (${indexNow.value.runs[0].error})`}`
            : 'no run yet',
      indexNow.state === 'ok' && indexNow.value.configured && indexNow.value.runs[0]?.status === 'error' ? 'error' : undefined,
    ),
    source('GA4 landing pages', traffic.state === 'ok' ? (traffic.value.configured ? `${traffic.value.landingPages?.length ?? 0} rows` : 'not connected') : traffic.state),
    source(
      'Competitor pages',
      competitors.state === 'ok'
        ? `${competitors.value.filter((c) => c.fetchedAt).length} of ${competitors.value.length} read`
        : competitors.state === 'failed'
          ? 'error'
          : 'loading',
    ),
  ];

  const visible = (result?.ideas ?? []).filter((i) => !(hideDecided && i.decision));
  const counts = Object.fromEntries(KINDS.map((k) => [k, visible.filter((i) => i.kind === k).length])) as Record<IdeaKind, number>;
  // Open on the first kind that has ideas, until the owner picks a tab.
  const current: TabId = tab ?? KINDS.find((k) => counts[k] > 0) ?? 'new-page';
  const notIndexed = checked.filter((r) => r.verdict !== 'PASS').length;

  async function decide(idea: Idea, status: IdeaStatus, note: string) {
    try {
      const { decision } = await adminApi.decide(idea.key, status, note);
      setDecisions((list) => [decision, ...list.filter((d) => d.key !== decision.key)]);
    } catch (e) {
      setError(errorText(e));
    }
  }

  function exportMarkdown() {
    if (!result) return;
    const date = new Date().toISOString().slice(0, 10);
    const md = ideasMarkdown(result.ideas, {
      date,
      range: range === '28d' ? 'last 28 days' : 'last 90 days',
      sources,
      rising: result.rising,
      trendAvailable: result.trendAvailable,
      searches: result.searches,
    });
    navigator.clipboard?.writeText(md).then(
      () => setCopied(true),
      () => setCopied(false),
    );
    const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `feestate-page-ideas-${date}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <HStack gap={4} vAlign="center">
        <Heading level={1}>Page ideas</Heading>
        <SegmentedControl label="Period" value={range} onChange={(v) => setRange(v as SearchRange)} size="sm">
          <SegmentedControlItem value="28d" label="28 days" />
          <SegmentedControlItem value="90d" label="90 days" />
        </SegmentedControl>
        <Button label={copied ? 'Copied and downloaded' : 'Export Markdown'} size="sm" variant="secondary" isDisabled={!result} onClick={exportMarkdown} />
      </HStack>
      <Text type="supporting" color="secondary">
        Suggestions from fixed rules, not content. A chosen idea still goes through the rules data, test cases, changelog and review byline before anything is published. Google leaves out rare queries; GA4 purchases undercount real orders.
      </Text>
      {error ? <Banner status="error" title="Something failed" description={error} isDismissable onDismiss={() => setError(null)} /> : null}

      <Card padding={4}>
        <VStack gap={3}>
          <HStack gap={3} vAlign="center">
            <Heading level={2}>Data sources</Heading>
            <Button
              label="Read competitor pages now"
              size="sm"
              variant="secondary"
              isLoading={fetching}
              onClick={async () => {
                setFetching(true);
                try {
                  const r = await adminApi.checkCompetitors();
                  setCompetitors({ state: 'ok', value: r.sources });
                } catch (e) {
                  setError(errorText(e));
                } finally {
                  setFetching(false);
                }
              }}
            />
          </HStack>
          <VStack gap={1}>
            {sources.map((s) => (
              <HStack key={s.label} gap={2} vAlign="center">
                <Badge variant={s.badge === 'ok' ? 'success' : s.badge === 'loading' ? 'neutral' : 'warning'} label={s.badge} />
                <Text>
                  {s.label}
                  {s.state !== s.badge ? ` · ${s.state}` : ''}
                </Text>
              </HStack>
            ))}
          </VStack>
          {keywordsFailed ? (
            <Text type="supporting" color="secondary">
              Bing keyword research failed for {keywordsFailed} of {keywords.results.length} keywords. Failed keywords are asked again on the next visit; the API log has a line “bing keyword failed” with Bing’s answer.
            </Text>
          ) : null}
          {competitors.state === 'ok' && competitors.value.some((c) => c.error) ? (
            <Text type="supporting" color="secondary">
              Competitor pages with a problem:{' '}
              {competitors.value
                .filter((c) => c.error)
                .map((c) => `${c.label} (${c.error}, last read ${when(c.fetchedAt)})`)
                .join('; ')}
            </Text>
          ) : null}
          {result ? (
            <Text type="supporting" color="secondary">
              {result.stats.queries} search queries read, {result.stats.unrelated} unrelated and {result.stats.brand} brand queries left out, {result.stats.competitorItems} competitor headings and questions used.
            </Text>
          ) : null}
        </VStack>
      </Card>

      {!result ? <Spinner label="Loading…" /> : null}
      {result ? (
        <>
          <TabList value={current} onChange={(v) => setTab(v as TabId)} hasDivider>
            {KINDS.map((k) => (
              <Tab key={k} value={k} label={`${KIND_LABEL[k]} (${counts[k]})`} />
            ))}
            <Tab value="searches" label={`Google searches (${result.searches.length})`} />
            <Tab value="rising" label={`Rising searches (${result.rising.length})`} />
            <Tab value="index" label={`Google index${notIndexed ? ` (${notIndexed} not indexed)` : ''}`} />
            <Tab value="indexnow" label="IndexNow" />
          </TabList>
          {current === 'searches' ? (
            <SearchesTab rows={result.searches} ideas={result.ideas} />
          ) : current === 'rising' ? (
            <RisingTab rising={result.rising} available={result.trendAvailable} />
          ) : current === 'index' ? (
            <IndexTab results={inspections.results} configured={inspections.configured} />
          ) : current === 'indexnow' ? (
            <IndexNowTab
              data={indexNow}
              onSubmit={async () => {
                try {
                  setIndexNow({ state: 'ok', value: await adminApi.submitIndexNow() });
                } catch (e) {
                  setError(errorText(e));
                }
              }}
            />
          ) : (
            <IdeasTab
              kind={current}
              ideas={visible.filter((i) => i.kind === current)}
              hideDecided={hideDecided}
              setHideDecided={setHideDecided}
              onDecide={decide}
            />
          )}
        </>
      ) : null}
    </>
  );
}

function IdeasTab({
  kind,
  ideas,
  hideDecided,
  setHideDecided,
  onDecide,
}: {
  kind: IdeaKind;
  ideas: Idea[];
  hideDecided: boolean;
  setHideDecided: (v: boolean) => void;
  onDecide: (idea: Idea, status: IdeaStatus, note: string) => Promise<void>;
}) {
  return (
    <VStack gap={3}>
      <Switch label="Hide ideas with a decision" value={hideDecided} onChange={(v) => setHideDecided(v)} />
      {ideas.length === 0 ? (
        <Card padding={6}>
          <EmptyState
            isCompact
            title={`No ideas of this kind: ${KIND_LABEL[kind].toLowerCase()}`}
            description="Search data builds up over days. Ideas with a decision are hidden by the switch above."
          />
        </Card>
      ) : (
        ideas.map((idea) => <IdeaCard key={idea.key} idea={idea} onDecide={onDecide} />)
      )}
    </VStack>
  );
}

// ---------- Google searches: every search, where it went, and whether its page needs work ----------

type SearchTableRow = Record<string, unknown> & SearchRow & { key: string; where: string };

const VERDICT_ORDER: SearchVerdict[] = [...ACTION_VERDICTS, 'fine', 'little-data', 'skip'];
const SEARCH_BADGE: Record<SearchVerdict, 'neutral' | 'info' | 'success' | 'warning' | 'error' | 'blue' | 'orange'> = {
  'wrong-page': 'orange',
  'needs-page': 'blue',
  snippet: 'warning',
  'page-two': 'warning',
  'not-chosen': 'warning',
  fine: 'success',
  'little-data': 'neutral',
  skip: 'neutral',
};

function whereText(route: QueryRoute, ideas: Map<string, Idea>): string {
  switch (route.kind) {
    case 'brand':
      return 'Brand search: left out';
    case 'unrelated':
      return 'Unrelated: left out';
    case 'no-subject':
      return 'No fee, topic or place matched: no idea';
    case 'answered':
      return route.page ? `Already answered on ${route.page}` : 'Already answered on the site';
    case 'has-page':
      return `Has its own page: ${route.page}`;
    case 'idea': {
      const idea = ideas.get(route.key);
      if (!idea) return 'Idea';
      const decided = idea.decision ? ` (${STATUSES.find((st) => st.id === idea.decision!.status)!.label.toLowerCase()})` : '';
      return `${KIND_LABEL[idea.kind]}: ${idea.title}${decided}`;
    }
  }
}

const pct = (n: number) => `${(n * 100).toFixed(1).replace(/\.0$/, '')}%`;

function SearchesTab({ rows, ideas }: { rows: SearchRow[]; ideas: Idea[] }) {
  const [onlyAction, setOnlyAction] = useState(true);
  const byKey = useMemo(() => new Map(ideas.map((i) => [i.key, i])), [ideas]);
  if (!rows.length)
    return (
      <Card padding={6}>
        <EmptyState
          isCompact
          title="No Google searches for this period"
          description="Search Console has no rows yet, or is not connected. Google leaves out rare searches."
        />
      </Card>
    );
  const counts = new Map<SearchVerdict, number>();
  for (const r of rows) counts.set(r.verdict, (counts.get(r.verdict) ?? 0) + 1);
  const shown = (onlyAction ? rows.filter((r) => ACTION_VERDICTS.includes(r.verdict)) : rows).map(
    (r): SearchTableRow => ({ ...r, key: `${r.query}|${r.page}`, where: whereText(r.route, byKey) }),
  );
  return (
    <VStack gap={3}>
      <Text type="supporting" color="secondary">
        Every search Google reported for the period, with the page it showed, most impressions first. “Optimize?” follows fixed rules: a
        search whose subject has no page yet needs one; a search whose own page is not the one Google shows needs a link to it; below{' '}
        {SEARCH_MIN_IMPRESSIONS} impressions a row is not judged; on page one, a click rate under half of what is usual at that position
        means the title and description need rewriting; on page two the page needs strengthening for that search; further back, check that
        the page answers it at all. Google leaves out rare searches.
      </Text>
      <HStack gap={2} wrap="wrap">
        {VERDICT_ORDER.filter((v) => counts.get(v)).map((v) => (
          <Badge key={v} variant={SEARCH_BADGE[v]} label={`${VERDICT_LABEL[v]}: ${counts.get(v)}`} />
        ))}
      </HStack>
      <Switch label="Only searches that ask for a change" value={onlyAction} onChange={(v) => setOnlyAction(v)} />
      {shown.length ? (
        <Card padding={4}>
          <Table<SearchTableRow>
            data={shown}
            idKey="key"
            density="compact"
            textOverflow="wrap"
            verticalAlign="top"
            columns={[
              { key: 'query', header: 'Search', width: proportional(2) },
              { key: 'page', header: 'Shown page', width: proportional(2) },
              { key: 'impressions', header: 'Impressions', width: pixel(124), align: 'end' },
              { key: 'clicks', header: 'Clicks', width: pixel(64), align: 'end' },
              { key: 'ctr', header: 'CTR', width: pixel(64), align: 'end', renderCell: (r) => pct(r.ctr) },
              { key: 'position', header: 'Position', width: pixel(76), align: 'end' },
              { key: 'where', header: 'Where it went', width: proportional(3) },
              {
                key: 'verdict',
                header: 'Optimize?',
                width: proportional(4),
                renderCell: (r) => (
                  <VStack gap={1} hAlign="start">
                    <Badge variant={SEARCH_BADGE[r.verdict]} label={VERDICT_LABEL[r.verdict]} />
                    <Text type="supporting" color="secondary">
                      {r.note}
                    </Text>
                  </VStack>
                ),
              },
            ]}
          />
        </Card>
      ) : (
        <Card padding={6}>
          <EmptyState isCompact title="No search asks for a change" description="Turn the switch off to see every search and why it needs nothing." />
        </Card>
      )}
    </VStack>
  );
}

function RisingTab({ rising, available }: { rising: RisingQuery[]; available: boolean }) {
  if (!available)
    return (
      <Card padding={6}>
        <EmptyState
          isCompact
          title="No earlier period to compare yet"
          description="Google has no data for the period before this one, so there is nothing to compare against. Rising searches appear once the site has search data for two full periods (switch to 28 days for the soonest result)."
        />
      </Card>
    );
  if (!rising.length)
    return (
      <Card padding={6}>
        <EmptyState isCompact title="No rising searches" description="No Google query is new or has at least doubled its impressions (at 10 or more)." />
      </Card>
    );
  return (
    <Card padding={4}>
      <VStack gap={3}>
        <Text type="supporting" color="secondary">
          Google queries that are new in this period, or have at least twice the impressions of the period before (at 10 or more). Rising queries also raise the score of the ideas they belong to (the trend factor).
        </Text>
        <Table<RisingRow>
          data={rising.map((r) => ({ ...r, key: r.query }))}
          idKey="key"
          density="compact"
          textOverflow="truncate"
          columns={[
            { key: 'query', header: 'Search', width: proportional(3) },
            { key: 'page', header: 'Shown page', width: proportional(2), renderCell: (r) => r.page ?? '—' },
            { key: 'now', header: 'Now', width: pixel(80), align: 'end' },
            { key: 'before', header: 'Before', width: pixel(80), align: 'end', renderCell: (r) => (r.before ? r.before.toLocaleString('en-US') : 'new') },
            { key: 'position', header: 'Position', width: pixel(90), align: 'end' },
          ]}
        />
      </VStack>
    </Card>
  );
}

const VERDICT_BADGE: Record<string, 'success' | 'warning' | 'error' | 'neutral'> = { PASS: 'success', PARTIAL: 'warning', FAIL: 'error', NEUTRAL: 'warning' };

function IndexTab({ results, configured }: { results: InspectionResult[]; configured: boolean | null }) {
  if (configured === null) return <Spinner label="Asking Google…" />;
  if (!configured)
    return (
      <Card padding={6}>
        <EmptyState isCompact title="Search Console is not connected" description="Set GSC_SITE_URL on the server (see deploy/README.md)." />
      </Card>
    );
  const rows = [...results].sort(
    (a, b) => Number(a.verdict === 'PASS') - Number(b.verdict === 'PASS') || a.path.localeCompare(b.path),
  ) as IndexRow[];
  return (
    <Card padding={4}>
      <VStack gap={3}>
        <Text type="supporting" color="secondary">
          Google’s own answer for each page (Search Console URL inspection), checked at most once a day. Pages Google has not indexed, or indexed under another page, also appear under “Improve a page”.
        </Text>
        <Table<IndexRow>
          data={rows}
          idKey="path"
          density="compact"
          textOverflow="truncate"
          columns={[
            { key: 'path', header: 'Page', width: proportional(2) },
            {
              key: 'verdict',
              header: 'Indexed',
              width: pixel(110),
              renderCell: (r) =>
                r.pending ? (
                  <Badge variant="neutral" label="checking" />
                ) : r.error ? (
                  <Badge variant="warning" label="error" />
                ) : (
                  <Badge variant={VERDICT_BADGE[r.verdict ?? ''] ?? 'neutral'} label={r.verdict === 'PASS' ? 'yes' : (r.verdict ?? '—').toLowerCase()} />
                ),
            },
            { key: 'coverageState', header: 'Google says', width: proportional(3), renderCell: (r) => r.coverageState ?? '—' },
            { key: 'lastCrawlTime', header: 'Last crawl', width: pixel(110), renderCell: (r) => (r.lastCrawlTime ? r.lastCrawlTime.slice(0, 10) : '—') },
          ]}
        />
      </VStack>
    </Card>
  );
}

const RUN_BADGE: Record<string, 'success' | 'neutral' | 'error'> = { submitted: 'success', nothing_due: 'neutral', error: 'error' };

function IndexNowTab({ data, onSubmit }: { data: Loaded<IndexNow>; onSubmit: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  if (data.state === 'loading') return <Spinner label="Loading…" />;
  if (data.state === 'failed') return <Banner status="error" title="Could not load IndexNow" description={data.message} />;
  if (!data.value.configured)
    return (
      <Card padding={6}>
        <EmptyState isCompact title="IndexNow is not set up" description="Set INDEXNOW_KEY on the server to the key in public/<key>.txt (see deploy/README.md)." />
      </Card>
    );
  const v = data.value;
  return (
    <Card padding={4}>
      <VStack gap={3}>
        <Text type="supporting" color="secondary">
          After each deploy, and once a day, the server reads the sitemap and tells IndexNow (Bing and the engines that share it; not Google) about pages that are new or whose date changed. {v.tracked} pages tracked. Key file: {v.keyLocation}
        </Text>
        <HStack gap={2}>
          <Button
            label="Send changed pages now"
            size="sm"
            variant="secondary"
            isLoading={busy}
            onClick={async () => {
              setBusy(true);
              await onSubmit();
              setBusy(false);
            }}
          />
        </HStack>
        {v.runs.length === 0 ? (
          <EmptyState isCompact title="No run yet" description="The first run starts about a minute after the API starts." />
        ) : (
          <VStack gap={2}>
            {v.runs.map((r) => (
              <VStack key={r.at} gap={1}>
                <HStack gap={2} vAlign="center">
                  <Badge variant={RUN_BADGE[r.status] ?? 'neutral'} label={r.status === 'submitted' ? `${r.submitted} sent` : r.status === 'nothing_due' ? 'nothing new' : `failed: ${r.error}`} />
                  <Text>{when(r.at)}</Text>
                </HStack>
                {r.urls.length ? (
                  <Text type="supporting" color="secondary">
                    {r.urls.map((u) => u.replace(/^https?:\/\/[^/]+/, '')).join(', ')}
                  </Text>
                ) : null}
              </VStack>
            ))}
          </VStack>
        )}
      </VStack>
    </Card>
  );
}

function IdeaCard({ idea, onDecide }: { idea: Idea; onDecide: (idea: Idea, status: IdeaStatus, note: string) => Promise<void> }) {
  const [note, setNote] = useState(idea.decision?.note ?? '');
  const [saving, setSaving] = useState<IdeaStatus | null>(null);
  const t = idea.totals;
  const numbers = [
    `Google ${t.google.toLocaleString('en-US')} impressions`,
    t.bing ? `Bing ${t.bing.toLocaleString('en-US')}` : null,
    t.keyword ? `keyword volume ${t.keyword.toLocaleString('en-US')}` : null,
    t.competitors ? `${t.competitors} competitor page${t.competitors > 1 ? 's' : ''}` : null,
    `${t.clicks} clicks`,
  ].filter(Boolean);
  return (
    <Card padding={4}>
      <VStack gap={2}>
        <HStack gap={2} vAlign="center">
          <Badge variant="blue" label={`Score ${idea.score}`} />
          {idea.parts.trend > 1 ? <Badge variant="green" label="Rising" /> : null}
          {idea.watch ? <Badge variant="neutral" label="Watch: little data" /> : null}
          {idea.decision ? <Badge variant={STATUS_BADGE[idea.decision.status]} label={STATUSES.find((s) => s.id === idea.decision!.status)!.label} /> : null}
          <Text weight="medium">{idea.title}</Text>
        </HStack>
        <Text type="supporting" color="secondary">
          {numbers.join(' · ')}
          {idea.page ? ` · page: ${idea.page}` : ''}
          {idea.slug ? ` · suggested slug: ${idea.slug}` : ''}
        </Text>
        {idea.note ? <Text>{idea.note}</Text> : null}
        {idea.coveredBy.length ? (
          <Text type="supporting" color="secondary">
            Already touched on: {idea.coveredBy.join(', ')}
          </Text>
        ) : null}
        {idea.flags.map((f) => (
          <HStack key={f} gap={2} vAlign="center">
            <Badge variant="warning" label="Check" />
            <Text type="supporting">{FLAG_TEXT[f]}</Text>
          </HStack>
        ))}
        <Collapsible trigger={<Text weight="medium">Evidence, score and decision</Text>} defaultIsOpen={false}>
          <VStack gap={3}>
            {idea.evidence.length ? (
              <VStack gap={1}>
                {idea.evidence.map((e, i) => (
                  <Text key={`${e.source}-${e.text}-${i}`} type="supporting">
                    “{e.text}” — {SOURCE_NAME[e.source]}
                    {e.impressions !== null ? `, ${e.impressions} impressions` : ''}
                    {e.previous !== undefined && e.previous !== null ? ` (${e.previous} the period before)` : ''}
                    {e.clicks !== null && e.source !== 'bing-keyword' ? `, ${e.clicks} clicks` : ''}
                    {e.position !== null ? `, position ${e.position}` : ''}
                    {e.where ? (e.source === 'competitor' ? `, ${e.where}` : `, on ${e.where}`) : ''}
                  </Text>
                ))}
              </VStack>
            ) : (
              <Text type="supporting" color="secondary">
                No query-level evidence for this idea.
              </Text>
            )}
            <Text type="supporting" color="secondary">
              Score {idea.score} = demand {idea.parts.demand} × opportunity {idea.parts.opportunity} × value {idea.parts.value} × trend {idea.parts.trend} × risk {idea.parts.risk}. Key: {idea.key}
            </Text>
            <TextArea label="Note" description="Saved with the decision." value={note} onChange={setNote} rows={2} maxLength={1000} />
            <HStack gap={2}>
              {STATUSES.map((s) => (
                <Button
                  key={s.id}
                  label={s.label}
                  size="sm"
                  variant={idea.decision?.status === s.id ? 'primary' : 'secondary'}
                  isLoading={saving === s.id}
                  onClick={async () => {
                    setSaving(s.id);
                    await onDecide(idea, s.id, note);
                    setSaving(null);
                  }}
                />
              ))}
            </HStack>
          </VStack>
        </Collapsible>
      </VStack>
    </Card>
  );
}
