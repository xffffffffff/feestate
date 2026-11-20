'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Grid } from '@astryxdesign/core/Grid';
import { Heading } from '@astryxdesign/core/Heading';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Spinner } from '@astryxdesign/core/Spinner';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Switch } from '@astryxdesign/core/Switch';
import { Table, pixel, proportional } from '@astryxdesign/core/Table';
import type { TableColumn } from '@astryxdesign/core/Table';
import { Text } from '@astryxdesign/core/Text';
import { TextArea } from '@astryxdesign/core/TextArea';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PricingCard } from './PricingCard';
import {
  adminApi,
  usd,
  when,
  type Banner as BannerSetting,
  type Links,
  type Monitor,
  type MonitorEventDetail,
  type Order,
  type Sales,
  type Settings,
  type Traffic,
  type TrafficRange,
} from '@/lib/adminApi';
import { chicagoToIso, isoToChicago } from '@/lib/chicagoTime';
import { landingSummary, type LandingSummary } from '@/lib/seo/ideas';

const tick = { fontSize: 12, fill: 'var(--color-text-secondary, #4E606F)' };
const grid = 'var(--color-border, rgba(5, 54, 89, 0.1))';
const blue = 'var(--color-data-categorical-blue, #0171E3)';
const orange = 'var(--color-data-categorical-orange, #EB6E00)';
const shortDate = (d: string) => d.slice(5); // MM-DD

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

// ---------------------------------------------------------------- charts

export function SalesChart({ data }: { data: Sales['byDay'] }) {
  const rows = data.map((d) => ({ date: d.date, orders: d.paidOrders, dollars: d.grossCents / 100 }));
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={rows} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
        <CartesianGrid horizontal vertical={false} stroke={grid} />
        <XAxis dataKey="date" tickFormatter={shortDate} tick={tick} axisLine={false} tickLine={false} minTickGap={16} />
        <YAxis allowDecimals={false} tick={tick} axisLine={false} tickLine={false} width={30} />
        <Tooltip />
        <Bar dataKey="orders" name="Paid orders" fill={blue} radius={[3, 3, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function TrafficChart({ data }: { data: { date: string; pageViews: number; sessions: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
        <CartesianGrid horizontal vertical={false} stroke={grid} />
        <XAxis dataKey="date" tickFormatter={shortDate} tick={tick} axisLine={false} tickLine={false} minTickGap={16} />
        <YAxis allowDecimals={false} tick={tick} axisLine={false} tickLine={false} width={40} />
        <Tooltip />
        <Line type="linear" dataKey="pageViews" name="Page views" stroke={blue} strokeWidth={2} dot={false} />
        <Line type="linear" dataKey="sessions" name="Sessions" stroke={orange} strokeWidth={2} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

// ---------------------------------------------------------------- traffic

type PageRow = Record<string, unknown> & { path: string; pageViews: number };
type SourceRow = Record<string, unknown> & { key: string; source: string; medium: string; sessions: number };
type EventRow = Record<string, unknown> & { name: string; count: number };
type LandingRow = Record<string, unknown> & LandingSummary;

const EVENT_LABEL: Record<string, string> = {
  check_started: 'Fee check started',
  report_generated: 'Fix-it report shown',
  report_copied: 'Report copied',
  report_printed: 'Report printed',
  listing_checked: 'Listing checked',
  draft_printed: 'First page printed',
  checkout_started: 'Checkout opened',
  purchase_completed: 'Purchase completed',
};

export function TrafficSection() {
  const [range, setRange] = useState<TrafficRange>('28d');
  const [data, setData] = useState<Traffic | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    setError(null);
    adminApi.traffic(range).then(setData).catch((e) => setError(errorText(e)));
  }, [range]);

  return (
    <>
      <HStack gap={4} vAlign="center">
        <Heading level={1}>Traffic</Heading>
        <SegmentedControl label="Period" value={range} onChange={(v) => setRange(v as TrafficRange)} size="sm">
          <SegmentedControlItem value="7d" label="7 days" />
          <SegmentedControlItem value="28d" label="28 days" />
          <SegmentedControlItem value="90d" label="90 days" />
        </SegmentedControl>
      </HStack>
      <Text type="supporting" color="secondary">
        From Google Analytics. Visitors in the EEA, the UK and Switzerland are measured without cookies and may be undercounted; your own visits from a network that blocks Google are not counted at all.
      </Text>
      {error ? <Banner status="error" title="Could not load traffic" description={error} /> : null}
      {!data && !error ? <Spinner label="Loading…" /> : null}
      {data && !data.configured ? (
        <Card padding={6}>
          <EmptyState
            title="Google Analytics is not connected to the console"
            description="Set GA4_PROPERTY_ID and GA4_CREDENTIALS_FILE on the server (a service account with Viewer access to the GA4 property). See deploy/README.md."
          />
        </Card>
      ) : null}
      {data && data.configured ? (
        <>
          <Grid columns={{ minWidth: 200 }} gap={4}>
            <Stat label="Page views" value={data.totals.pageViews} />
            <Stat label="Sessions" value={data.totals.sessions} />
            <Stat label="Users (estimate)" value={data.totals.users} />
          </Grid>
          <Card padding={4}>
            <VStack gap={3}>
              <Heading level={2}>By day</Heading>
              <TrafficChart data={data.byDay} />
            </VStack>
          </Card>
          <Grid columns={{ minWidth: 380 }} gap={4}>
            <Card padding={4}>
              <VStack gap={3}>
                <Heading level={2}>Where visitors come from</Heading>
                <Table<SourceRow>
                  data={data.sources.map((s) => ({ ...s, key: `${s.source}/${s.medium}` }))}
                  idKey="key"
                  density="compact"
                  columns={[
                    { key: 'source', header: 'Source', width: proportional(2) },
                    { key: 'medium', header: 'Medium', width: proportional(1) },
                    { key: 'sessions', header: 'Sessions', width: pixel(90), align: 'end' },
                  ]}
                />
              </VStack>
            </Card>
            <Card padding={4}>
              <VStack gap={3}>
                <Heading level={2}>Top pages</Heading>
                <Table<PageRow>
                  data={data.topPages as PageRow[]}
                  idKey="path"
                  density="compact"
                  textOverflow="truncate"
                  columns={[
                    { key: 'path', header: 'Page', width: proportional(3) },
                    { key: 'pageViews', header: 'Views', width: pixel(80), align: 'end' },
                  ]}
                />
              </VStack>
            </Card>
          </Grid>
          <Card padding={4}>
            <VStack gap={3}>
              <Heading level={2}>Tool events</Heading>
              <Table<EventRow>
                data={data.events as EventRow[]}
                idKey="name"
                density="compact"
                columns={[
                  { key: 'name', header: 'Event', width: proportional(2), renderCell: (r) => EVENT_LABEL[r.name] ?? r.name },
                  { key: 'count', header: 'Count', width: pixel(90), align: 'end' },
                ]}
              />
            </VStack>
          </Card>
          {data.landingPages ? (
            <Card padding={4}>
              <VStack gap={3}>
                <Heading level={2}>Landing pages</Heading>
                <Text type="supporting" color="secondary">
                  Where visits start, and what they lead to. “From AI assistants” counts sessions referred by ChatGPT, Perplexity, Copilot, Gemini and similar. GA4 counts: purchases here are fewer than real orders.
                </Text>
                <Table<LandingRow>
                  data={landingSummary(data.landingPages).slice(0, 50) as LandingRow[]}
                  idKey="path"
                  density="compact"
                  textOverflow="truncate"
                  columns={[
                    { key: 'path', header: 'Page', width: proportional(3) },
                    { key: 'sessions', header: 'Sessions', width: pixel(90), align: 'end' },
                    { key: 'aiSessions', header: 'From AI assistants', width: pixel(140), align: 'end' },
                    { key: 'checks', header: 'Checks', width: pixel(80), align: 'end' },
                    { key: 'checkouts', header: 'Checkouts', width: pixel(90), align: 'end' },
                    { key: 'purchases', header: 'Purchases', width: pixel(90), align: 'end' },
                  ]}
                />
              </VStack>
            </Card>
          ) : null}
        </>
      ) : null}
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card padding={4}>
      <VStack gap={1}>
        <Text type="supporting" color="secondary">
          {label}
        </Text>
        <Text type="display-3" hasTabularNumbers>
          {value.toLocaleString('en-US')}
        </Text>
      </VStack>
    </Card>
  );
}

// ---------------------------------------------------------------- orders and sales

type OrderRow = Record<string, unknown> & Order;
const STATUS_BADGE: Record<string, 'success' | 'warning' | 'error' | 'neutral' | 'info'> = {
  paid: 'success',
  pending: 'neutral',
  refunded: 'warning',
  disputed: 'error',
  failed: 'neutral',
};

export function OrdersSection() {
  const [sales, setSales] = useState<Sales | null>(null);
  const [status, setStatus] = useState('all');
  const [query, setQuery] = useState('');
  const [applied, setApplied] = useState('');
  const [orders, setOrders] = useState<Order[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    adminApi.sales().then(setSales).catch((e) => setError(errorText(e)));
  }, []);

  const load = useCallback(
    (more: boolean, from: string | null) => {
      setLoading(true);
      adminApi
        .orders({ status: status === 'all' ? undefined : status, q: applied || undefined, cursor: more ? from : undefined, limit: 50 })
        .then((r) => {
          setOrders((prev) => (more ? [...prev, ...r.orders] : r.orders));
          setCursor(r.nextCursor);
        })
        .catch((e) => setError(errorText(e)))
        .finally(() => setLoading(false));
    },
    [status, applied],
  );
  useEffect(() => load(false, null), [load]);

  const columns: TableColumn<OrderRow>[] = [
    { key: 'createdAt', header: 'Created', width: pixel(170), renderCell: (o) => when(o.createdAt) },
    { key: 'email', header: 'Email', width: proportional(2) },
    { key: 'product', header: 'Product', width: pixel(100) },
    { key: 'amountCents', header: 'Amount', width: pixel(90), align: 'end', renderCell: (o) => usd(o.amountCents) },
    { key: 'status', header: 'Payment', width: pixel(100), renderCell: (o) => <Badge variant={STATUS_BADGE[o.status] ?? 'neutral'} label={o.status} /> },
    {
      key: 'accessRevokedAt',
      header: 'Access',
      width: pixel(150),
      renderCell: (o) =>
        o.accessRevokedAt ? (
          <Badge variant="warning" label={`revoked (${o.revokeReason ?? 'unknown'})`} />
        ) : o.status === 'paid' ? (
          <Badge variant="success" label="active" />
        ) : null,
    },
    {
      key: 'refundedCents',
      header: 'Refunded',
      width: pixel(110),
      align: 'end',
      renderCell: (o) =>
        o.refundedAt ? usd(o.refundedCents ?? 0) : o.revokeReason === 'legacy' ? 'check Stripe' : o.disputedAt ? 'disputed' : '',
    },
    {
      key: 'id',
      header: '',
      width: pixel(110),
      renderCell: (o) =>
        o.status === 'paid' && !o.accessRevokedAt ? <Button label="Revoke" size="sm" variant="secondary" onClick={() => setRevoking(o)} /> : null,
    },
  ];

  return (
    <>
      <Heading level={1}>Orders and sales</Heading>
      {error ? <Banner status="error" title="Something failed" description={error} isDismissable onDismiss={() => setError(null)} /> : null}
      {sales ? (
        <>
          <Grid columns={{ minWidth: 200 }} gap={4}>
            <Stat label="Paid orders, last 30 days" value={sales.totals.paidOrders} />
            <Card padding={4}>
              <VStack gap={1}>
                <Text type="supporting" color="secondary">Revenue, last 30 days</Text>
                <Text type="display-3" hasTabularNumbers>{usd(sales.totals.grossCents)}</Text>
              </VStack>
            </Card>
            <Card padding={4}>
              <VStack gap={1}>
                <Text type="supporting" color="secondary">Refunded in Stripe, last 30 days</Text>
                <Text type="display-3" hasTabularNumbers>{usd(sales.totals.refundedCents)}</Text>
                <Text type="supporting" color="secondary">
                  {sales.totals.refundedOrders} {sales.totals.refundedOrders === 1 ? 'order' : 'orders'} · net{' '}
                  {usd(sales.totals.netCents ?? sales.totals.grossCents - sales.totals.refundedCents)}
                </Text>
              </VStack>
            </Card>
            <Stat label="Access revoked, last 30 days" value={sales.totals.revokedOrders ?? 0} />
            <Stat label="Disputes, last 30 days" value={sales.totals.disputedOrders ?? 0} />
            <Stat label="Paid orders, last 12 months" value={sales.allTime.paidOrdersLast12Months} />
          </Grid>
          <Card padding={4}>
            <VStack gap={3}>
              <Heading level={2}>Paid orders by day</Heading>
              <SalesChart data={sales.byDay} />
              <Text type="supporting" color="secondary">
                {sales.byProduct.map((p) => `${p.product}: ${p.paidOrders} orders, ${usd(p.grossCents)}`).join(' · ') || 'No paid orders in this period.'}
              </Text>
            </VStack>
          </Card>
        </>
      ) : null}

      <Card padding={4}>
        <VStack gap={3}>
          <Heading level={2}>Orders</Heading>
          <HStack gap={3} vAlign="end">
            <SegmentedControl label="Status" value={status} onChange={setStatus} size="sm">
              <SegmentedControlItem value="all" label="All" />
              <SegmentedControlItem value="paid" label="Paid" />
              <SegmentedControlItem value="pending" label="Pending" />
              <SegmentedControlItem value="refunded" label="Refunded" />
              <SegmentedControlItem value="revoked" label="Revoked" />
              <SegmentedControlItem value="disputed" label="Disputed" />
            </SegmentedControl>
            <TextInput label="Email or order id" isLabelHidden placeholder="Exact email or order id" value={query} onChange={setQuery} onEnter={() => setApplied(query.trim())} size="sm" />
            <Button label="Search" size="sm" variant="secondary" onClick={() => setApplied(query.trim())} />
          </HStack>
          {orders.length === 0 && !loading ? (
            <EmptyState isCompact title="No orders" description={applied ? 'Nothing matches that email or order id.' : 'No orders with this status yet.'} />
          ) : (
            <Table<OrderRow> data={orders as OrderRow[]} idKey="id" columns={columns} density="compact" textOverflow="truncate" />
          )}
          {cursor ? <Button label="Load more" variant="secondary" isLoading={loading} onClick={() => load(true, cursor)} /> : null}
          <Text type="supporting" color="secondary">
            Revoking ends access to a paid order. It does not move any money and is not counted as a refund: refunds are
            counted when Stripe reports them. Orders revoked before November 19, 2026 show “check Stripe”: their refund amount
            was not recorded.
          </Text>
        </VStack>
      </Card>

      <AlertDialog
        isOpen={revoking !== null}
        onOpenChange={(open) => (open ? null : setRevoking(null))}
        title="Revoke this purchase?"
        description={revoking ? `${revoking.email} will lose access to ${revoking.product} in every browser. Refund the payment in Stripe separately if needed. This cannot be undone here.` : ''}
        actionLabel="Revoke access"
        isActionLoading={busy}
        onAction={async () => {
          if (!revoking) return;
          setBusy(true);
          try {
            const { order } = await adminApi.revoke(revoking.id);
            setOrders((list) => list.map((o) => (o.id === order.id ? order : o)));
            setRevoking(null);
          } catch (e) {
            setError(errorText(e));
          } finally {
            setBusy(false);
          }
        }}
      />
    </>
  );
}

// ---------------------------------------------------------------- law monitor

export function MonitorSection() {
  const [data, setData] = useState<Monitor | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [open, setOpen] = useState<MonitorEventDetail | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminApi.monitor().then(setData).catch((e) => setError(errorText(e)));
  }, []);

  const label = (id: string) => data?.sources.find((s) => s.id === id)?.label ?? id;

  return (
    <>
      <HStack gap={4} vAlign="center">
        <Heading level={1}>Law monitor</Heading>
        <Button
          label="Check now"
          variant="secondary"
          size="sm"
          isLoading={checking}
          onClick={async () => {
            setChecking(true);
            try {
              setData(await adminApi.checkNow());
            } catch (e) {
              setError(errorText(e));
            } finally {
              setChecking(false);
            }
          }}
        />
      </HStack>
      <Text type="supporting" color="secondary">
        The server checks these pages once a day. A change means the page changed, not necessarily the law: wording, dates or layout can change a page. Read the diff, and record what you decided.
      </Text>
      {error ? <Banner status="error" title="Something failed" description={error} isDismissable onDismiss={() => setError(null)} /> : null}
      {!data ? <Spinner label="Loading…" /> : null}
      {data ? (
        <>
          <Card padding={4}>
            <VStack gap={3}>
              <Heading level={2}>Watched pages</Heading>
              <VStack gap={3}>
                {data.sources.map((s) => (
                  <HStack key={s.id} gap={3} vAlign="center">
                    <Badge
                      variant={s.failures >= 3 ? 'error' : s.openEvents > 0 ? 'warning' : 'success'}
                      label={s.failures >= 3 ? 'Failing' : s.openEvents > 0 ? `${s.openEvents} to review` : 'No change'}
                    />
                    <VStack gap={0.5}>
                      <Text weight="medium">
                        <a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a>
                      </Text>
                      <Text type="supporting" color="secondary">
                        Checked {when(s.lastCheckedAt)} · last change {when(s.lastChangedAt)}
                        {s.lastError ? ` · last error: ${s.lastError}` : ''}
                      </Text>
                    </VStack>
                  </HStack>
                ))}
              </VStack>
            </VStack>
          </Card>
          <Card padding={4}>
            <VStack gap={3}>
              <Heading level={2}>Changes</Heading>
              {data.events.length === 0 ? (
                <EmptyState isCompact title="No changes yet" description="The first check records each page as it is now; changes after that appear here." />
              ) : (
                <VStack gap={2}>
                  {data.events.map((ev) => (
                    <HStack key={ev.id} gap={3} vAlign="center">
                      <Badge variant={ev.status === 'new' ? 'warning' : 'neutral'} label={ev.status === 'new' ? 'New' : 'Reviewed'} />
                      <Text>
                        {label(ev.sourceId)} · {when(ev.detectedAt)}
                        {ev.note ? ` · ${ev.note}` : ''}
                      </Text>
                      <Button
                        label="Open"
                        size="sm"
                        variant="secondary"
                        onClick={async () => {
                          try {
                            const d = await adminApi.monitorEvent(ev.id);
                            setOpen(d);
                            setNote(d.note ?? '');
                          } catch (e) {
                            setError(errorText(e));
                          }
                        }}
                      />
                    </HStack>
                  ))}
                </VStack>
              )}
            </VStack>
          </Card>
          {open ? (
            <Card padding={4}>
              <VStack gap={3}>
                <Heading level={2}>
                  {label(open.sourceId)} — {when(open.detectedAt)}
                </Heading>
                {open.diff ? (
                  <pre className="admin-diff">{open.diff}</pre>
                ) : (
                  <Text color="secondary">No text diff for this source (a PDF is compared by its bytes). Open the page and compare it yourself.</Text>
                )}
                <TextArea label="What did you decide?" description="For example: formatting only; or: amendment, rules updated in version …" value={note} onChange={setNote} rows={3} maxLength={1000} />
                <HStack gap={2}>
                  <Button
                    label={open.status === 'new' ? 'Mark as reviewed' : 'Save note'}
                    isLoading={saving}
                    onClick={async () => {
                      setSaving(true);
                      try {
                        await adminApi.review(open.id, note);
                        setOpen(null);
                        setData(await adminApi.monitor());
                      } catch (e) {
                        setError(errorText(e));
                      } finally {
                        setSaving(false);
                      }
                    }}
                  />
                  <Button label="Close" variant="secondary" onClick={() => setOpen(null)} />
                </HStack>
              </VStack>
            </Card>
          ) : null}
        </>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------- switches and settings

const https = (v: string) => v.trim() === '' || /^https:\/\/\S+$/.test(v.trim());

export function SettingsSection() {
  const [s, setS] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [banner, setBanner] = useState<BannerSetting | null>(null);
  // The banner's end on the Illinois wall clock, as typed; saved as a UTC instant.
  const [bannerEnd, setBannerEnd] = useState<[string, string]>(['', '']);
  const bannerEndsAt = bannerEnd[0].trim() || bannerEnd[1].trim() ? chicagoToIso(bannerEnd[0], bannerEnd[1] || '00:00') : null;
  const bannerEndBad = (bannerEnd[0].trim() !== '' || bannerEnd[1].trim() !== '') && bannerEndsAt === null;
  const [links, setLinks] = useState<Links | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminApi
      .settings()
      .then((r) => {
        setS(r);
        setBanner(r.banner);
        setBannerEnd(isoToChicago(r.banner.endsAt ?? null));
        setLinks(r.links);
      })
      .catch((e) => setError(errorText(e)));
  }, []);

  // Switches save at once; the banner and links save with their own button.
  const flip = async (patch: Parameters<typeof adminApi.saveSettings>[0], what: string) => {
    setError(null);
    try {
      const r = await adminApi.saveSettings(patch);
      setS(r);
      setSaved(`${what} saved. The site picks it up within a minute.`);
    } catch (e) {
      setError(errorText(e));
    }
  };

  if (!s || !banner || !links) return error ? <Banner status="error" title="Could not load settings" description={error} /> : <Spinner label="Loading…" />;

  const portfolioOnSale = s.productsOnSale.includes('portfolio');
  const linkErrors = (['waitlist', 'alerts', 'feedback'] as const).filter((k) => !https(links[k] ?? ''));

  return (
    <>
      <Heading level={1}>Switches and settings</Heading>
      {error ? <Banner status="error" title="Not saved" description={error} isDismissable onDismiss={() => setError(null)} /> : null}
      {saved ? <Banner status="success" title={saved} isDismissable onDismiss={() => setSaved(null)} /> : null}

      <Card padding={4}>
        <VStack gap={4}>
          <Heading level={2}>Sales</Heading>
          <Switch
            label="Take new orders"
            description={s.stripeConfigured ? 'Off: the checkout says sales are paused. Paid orders, restore and access keep working.' : 'Stripe is not configured on the server.'}
            value={s.salesEnabled}
            isDisabled={!s.stripeConfigured}
            changeAction={(v) => flip({ salesEnabled: v }, 'Sales switch')}
          />
          <Switch
            label="Restore purchases by email"
            description={s.resendConfigured ? 'Off: the restore page cannot send links.' : 'Resend is not configured on the server.'}
            value={s.restoreEnabled}
            isDisabled={!s.resendConfigured}
            changeAction={(v) => flip({ restoreEnabled: v }, 'Restore switch')}
          />
        </VStack>
      </Card>

      <PricingCard settings={s} save={flip} />

      <Card padding={4}>
        <VStack gap={4}>
          <Heading level={2}>Portfolio</Heading>
          <Switch
            label="Show Portfolio on the site and sell it"
            description="On: the header link, the Portfolio tool and the checkout plan appear within a minute, and it can be bought. Off: the page says it is not available yet. Search engines index the page only after a rebuild with PRODUCTS.portfolio.live = true."
            value={s.portfolioVisible && portfolioOnSale}
            changeAction={(v) =>
              flip(
                {
                  portfolioVisible: v,
                  productsOnSale: v ? [...new Set([...s.productsOnSale, 'portfolio'])] : s.productsOnSale.filter((p) => p !== 'portfolio'),
                },
                'Portfolio switch',
              )
            }
          />
          {s.portfolioVisible !== portfolioOnSale ? (
            <Banner status="warning" title="Portfolio is half on" description={`Shown on the site: ${s.portfolioVisible ? 'yes' : 'no'}. On sale: ${portfolioOnSale ? 'yes' : 'no'}. Turn the switch off and on again to line them up.`} />
          ) : null}
        </VStack>
      </Card>

      <Card padding={4}>
        <VStack gap={4}>
          <Heading level={2}>Site banner</Heading>
          <Switch label="Show the banner on every public page" value={banner.enabled} onChange={(v) => setBanner({ ...banner, enabled: v })} />
          <TextArea label="Text" description="Plain text, up to 280 characters." value={banner.text} onChange={(v) => setBanner({ ...banner, text: v })} rows={2} maxLength={280} />
          <SegmentedControl label="Tone" value={banner.tone} onChange={(v) => setBanner({ ...banner, tone: v as 'info' | 'warn' })} size="sm">
            <SegmentedControlItem value="info" label="Information" />
            <SegmentedControlItem value="warn" label="Warning" />
          </SegmentedControl>
          <HStack gap={3}>
            <TextInput label="Link (optional)" value={banner.linkUrl ?? ''} onChange={(v) => setBanner({ ...banner, linkUrl: v || null })} description="https://… or a path such as /il/methodology/" />
            <TextInput label="Link text" value={banner.linkLabel ?? ''} onChange={(v) => setBanner({ ...banner, linkLabel: v || null })} />
          </HStack>
          <HStack gap={3}>
            <TextInput
              label="Stop showing on (YYYY-MM-DD, optional)"
              description="Leave empty to show it until you switch it off. A promotion banner should end with the promotion."
              value={bannerEnd[0]}
              onChange={(v) => setBannerEnd([v, bannerEnd[1]])}
            />
            <TextInput label="at (HH:MM, Illinois time)" value={bannerEnd[1]} onChange={(v) => setBannerEnd([bannerEnd[0], v])} />
          </HStack>
          {bannerEndBad ? <Banner status="warning" title="Enter the end as YYYY-MM-DD and HH:MM, or leave both empty." /> : null}
          <HStack gap={2}>
            <Button
              label="Save banner"
              isLoading={saving}
              isDisabled={(banner.enabled && !banner.text.trim()) || bannerEndBad}
              onClick={async () => {
                setSaving(true);
                await flip({ banner: { ...banner, endsAt: bannerEndsAt } }, 'Banner');
                setSaving(false);
              }}
            />
          </HStack>
        </VStack>
      </Card>

      <Card padding={4}>
        <VStack gap={4}>
          <Heading level={2}>External form links</Heading>
          <Text type="supporting" color="secondary">
            Forms hosted elsewhere (Google Forms, Tally, Mailchimp …). Empty hides the button. https:// only.
          </Text>
          <TextInput label="Waitlist" description="Shown on the report and when a product is not on sale." value={links.waitlist ?? ''} onChange={(v) => setLinks({ ...links, waitlist: v || null })} />
          <TextInput label="Email me when the rules change" description="Shown on the report and the printable checklist." value={links.alerts ?? ''} onChange={(v) => setLinks({ ...links, alerts: v || null })} />
          <TextInput label="Anonymous feedback" description="Shown on the report." value={links.feedback ?? ''} onChange={(v) => setLinks({ ...links, feedback: v || null })} />
          {linkErrors.length ? <Banner status="warning" title={`Not an https:// address: ${linkErrors.join(', ')}`} /> : null}
          <HStack gap={2}>
            <Button
              label="Save links"
              isDisabled={linkErrors.length > 0}
              onClick={() =>
                flip(
                  { links: { waitlist: links.waitlist?.trim() || null, alerts: links.alerts?.trim() || null, feedback: links.feedback?.trim() || null } },
                  'Links',
                )
              }
            />
          </HStack>
        </VStack>
      </Card>

      <Card padding={4}>
        <VStack gap={2}>
          <Heading level={2}>Server configuration</Heading>
          <Text>Stripe: {s.stripeConfigured ? 'configured' : 'not configured'}</Text>
          <Text>Resend (email): {s.resendConfigured ? 'configured' : 'not configured'}</Text>
          <Text>Google Analytics for this console: {s.gaConfigured ? 'configured' : 'not configured'}</Text>
          <Text>Law monitor alerts go to: {s.monitorAlertsTo ?? 'nobody (set MONITOR_ALERT_EMAIL)'}</Text>
        </VStack>
      </Card>
    </>
  );
}
