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
import { Text } from '@astryxdesign/core/Text';
import { TextArea } from '@astryxdesign/core/TextArea';
import {
  adminApi,
  when,
  type CompetitorSource,
  type IdeaDecision,
  type IdeaStatus,
  type KeywordResult,
  type Keywords,
  type Search,
  type SearchRange,
  type Traffic,
} from '@/lib/adminApi';
import { FLAG_TEXT, KIND_LABEL, buildIdeas, ideasMarkdown, type Evidence, type Idea, type IdeaKind } from '@/lib/seo/ideas';
import { keywordSeeds } from '@/lib/seo/terms';
import type { SiteInventory } from '@/lib/seo/types';

// Page ideas: suggestions for pages to add or improve, from Search Console, Bing, GA4 landing
// pages and competitor outlines, scored by fixed rules in lib/seo/ideas.ts. Nothing here writes
// or publishes content; the owner records a decision per idea. Contract: docs/admin-api.md (v1.3).

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');
const KINDS: IdeaKind[] = ['new-page', 'new-local', 'faq', 'improve', 'competitor', 'other-state'];
const STATUSES: { id: IdeaStatus; label: string }[] = [
  { id: 'planned', label: 'Planned' },
  { id: 'later', label: 'Later' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'done', label: 'Done' },
];
const STATUS_BADGE: Record<IdeaStatus, 'success' | 'info' | 'neutral'> = { planned: 'success', later: 'info', rejected: 'neutral', done: 'neutral' };
const SOURCE_NAME: Record<Evidence['source'], string> = { google: 'Google', bing: 'Bing', 'bing-keyword': 'Bing keyword research', competitor: 'Competitor' };

type Loaded<T> = { state: 'loading' } | { state: 'ok'; value: T } | { state: 'failed'; message: string };

function sourceState(s: Search['google'] | Search['bing'] | undefined): string {
  if (!s) return 'loading';
  if (!s.configured) return 'not connected';
  if (s.error) return 'error';
  return s.dataThrough ? `data through ${s.dataThrough}` : 'connected, no data yet';
}

export function IdeasSection({ inventory }: { inventory: SiteInventory }) {
  const [range, setRange] = useState<SearchRange>('28d');
  const [search, setSearch] = useState<Loaded<Search>>({ state: 'loading' });
  const [traffic, setTraffic] = useState<Loaded<Traffic>>({ state: 'loading' });
  const [competitors, setCompetitors] = useState<Loaded<CompetitorSource[]>>({ state: 'loading' });
  const [decisions, setDecisions] = useState<IdeaDecision[]>([]);
  const [keywords, setKeywords] = useState<{ configured: boolean | null; results: KeywordResult[] }>({ configured: null, results: [] });
  const [error, setError] = useState<string | null>(null);
  const [hideDecided, setHideDecided] = useState(true);
  const [fetching, setFetching] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setSearch({ state: 'loading' });
    setTraffic({ state: 'loading' });
    adminApi.search(range).then((value) => setSearch({ state: 'ok', value })).catch((e) => setSearch({ state: 'failed', message: errorText(e) }));
    adminApi.traffic(range).then((value) => setTraffic({ state: 'ok', value })).catch((e) => setTraffic({ state: 'failed', message: errorText(e) }));
  }, [range]);

  useEffect(() => {
    adminApi.competitors().then((r) => setCompetitors({ state: 'ok', value: r.sources })).catch((e) => setCompetitors({ state: 'failed', message: errorText(e) }));
    adminApi.ideas().then((r) => setDecisions(r.decisions)).catch((e) => setError(errorText(e)));
    // Keyword research: the server fetches at most 20 new keywords per request (and stops starting
    // new ones after 15 s); ask again for the rest.
    let stop = false;
    (async () => {
      const seeds = keywordSeeds();
      for (let round = 0; round < 8 && !stop; round += 1) {
        let res: Keywords;
        try {
          res = await adminApi.keywords(seeds);
        } catch (e) {
          setError(errorText(e));
          return;
        }
        if (stop) return;
        if (!res.configured) {
          setKeywords({ configured: false, results: [] });
          return;
        }
        setKeywords({ configured: true, results: res.results });
        if (!res.results.some((r) => r.pending)) return;
        await new Promise((r) => setTimeout(r, 1500));
      }
    })();
    return () => {
      stop = true;
    };
  }, []);

  const result = useMemo(() => {
    if (search.state === 'loading') return null;
    return buildIdeas({
      inventory,
      search: search.state === 'ok' ? search.value : null,
      keywords: keywords.results,
      competitors: competitors.state === 'ok' ? competitors.value : [],
      landingPages: traffic.state === 'ok' && traffic.value.configured ? (traffic.value.landingPages ?? []) : [],
      decisions,
    });
  }, [inventory, search, keywords, competitors, traffic, decisions]);

  const sources = [
    { label: 'Google Search Console', state: search.state === 'ok' ? sourceState(search.value.google) : search.state === 'failed' ? 'error' : 'loading' },
    { label: 'Bing Webmaster', state: search.state === 'ok' ? sourceState(search.value.bing) : search.state === 'failed' ? 'error' : 'loading' },
    {
      label: 'Bing keyword research',
      state:
        keywords.configured === null
          ? 'loading'
          : !keywords.configured
            ? 'not connected'
            : `${keywords.results.filter((r) => r.impressions !== null).length} of ${keywords.results.length} keywords`,
    },
    {
      label: 'GA4 landing pages',
      state: traffic.state === 'ok' ? (traffic.value.configured ? `${traffic.value.landingPages?.length ?? 0} rows` : 'not connected') : traffic.state,
    },
    {
      label: 'Competitor pages',
      state:
        competitors.state === 'ok'
          ? `${competitors.value.filter((c) => c.fetchedAt).length} of ${competitors.value.length} read`
          : competitors.state === 'failed'
            ? 'error'
            : 'loading',
    },
  ];

  const visible = (result?.ideas ?? []).filter((i) => !(hideDecided && i.decision));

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
    const md = ideasMarkdown(result.ideas, { date, range: range === '28d' ? 'last 28 days' : 'last 90 days', sources });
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
                <Badge
                  variant={s.state === 'not connected' || s.state === 'error' || s.state === 'failed' ? 'warning' : s.state === 'loading' ? 'neutral' : 'success'}
                  label={s.state === 'not connected' || s.state === 'error' || s.state === 'failed' || s.state === 'loading' ? s.state : 'ok'}
                />
                <Text>
                  {s.label}
                  {!['not connected', 'error', 'failed', 'loading'].includes(s.state) ? ` · ${s.state}` : ''}
                </Text>
              </HStack>
            ))}
          </VStack>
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
        <Switch label="Hide ideas with a decision" value={hideDecided} onChange={(v) => setHideDecided(v)} />
      ) : null}
      {result && visible.length === 0 ? (
        <Card padding={6}>
          <EmptyState
            title="No ideas to show"
            description="Connect Search Console and Bing on the server (see deploy/README.md), or wait for search data to build up. Ideas with a decision are hidden by the switch above."
          />
        </Card>
      ) : null}
      {result
        ? KINDS.map((kind) => {
            const list = visible.filter((i) => i.kind === kind);
            if (!list.length) return null;
            return (
              <VStack key={kind} gap={3}>
                <Heading level={2}>
                  {KIND_LABEL[kind]} ({list.length})
                </Heading>
                {list.map((idea) => (
                  <IdeaCard key={idea.key} idea={idea} onDecide={decide} />
                ))}
              </VStack>
            );
          })
        : null}
    </>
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
              Score {idea.score} = demand {idea.parts.demand} × opportunity {idea.parts.opportunity} × value {idea.parts.value} × risk {idea.parts.risk}. Key: {idea.key}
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
