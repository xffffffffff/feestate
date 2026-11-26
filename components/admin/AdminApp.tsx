'use client';

import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@astryxdesign/core/AppShell';
import { SideNav, SideNavHeading, SideNavItem, SideNavSection } from '@astryxdesign/core/SideNav';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Grid } from '@astryxdesign/core/Grid';
import { Heading } from '@astryxdesign/core/Heading';
import { Spinner } from '@astryxdesign/core/Spinner';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { Text } from '@astryxdesign/core/Text';
import {
  ChartBarIcon,
  ChatBubbleLeftRightIcon,
  Cog6ToothIcon,
  HomeIcon,
  LightBulbIcon,
  ScaleIcon,
  ShoppingCartIcon,
} from '@heroicons/react/24/outline';
import { AdminError, adminApi, usd, when, type Monitor, type Sales, type Settings } from '@/lib/adminApi';
import { OrdersSection, MonitorSection, SettingsSection, TrafficSection, SalesChart } from './Sections';
import { IdeasSection } from './IdeasSection';
import { AiCitationsSection } from './AiCitationsSection';
import type { SiteInventory } from '@/lib/seo/types';

// The admin console: one static page, sections chosen by the #hash so links and reloads keep
// the place. Contract: docs/admin-api.md. Built from Astryx components (AppShell, SideNav,
// Card, Table, Switch …); the charts are Recharts, as in Astryx's dashboard template.

type SectionId = 'overview' | 'traffic' | 'ideas' | 'ai' | 'orders' | 'monitor' | 'settings';
const SECTIONS: { id: SectionId; label: string; icon: typeof HomeIcon }[] = [
  { id: 'overview', label: 'Overview', icon: HomeIcon },
  { id: 'traffic', label: 'Traffic', icon: ChartBarIcon },
  { id: 'ideas', label: 'Page ideas', icon: LightBulbIcon },
  { id: 'ai', label: 'AI citations', icon: ChatBubbleLeftRightIcon },
  { id: 'orders', label: 'Orders and sales', icon: ShoppingCartIcon },
  { id: 'monitor', label: 'Law monitor', icon: ScaleIcon },
  { id: 'settings', label: 'Switches and settings', icon: Cog6ToothIcon },
];

function useHashSection(): [SectionId, (s: SectionId) => void] {
  const read = () => {
    const h = typeof window === 'undefined' ? '' : window.location.hash.slice(1);
    return (SECTIONS.some((s) => s.id === h) ? h : 'overview') as SectionId;
  };
  const [section, setSection] = useState<SectionId>('overview');
  useEffect(() => {
    setSection(read());
    const on = () => setSection(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const go = useCallback((s: SectionId) => {
    window.location.hash = s;
  }, []);
  return [section, go];
}

type Auth = { state: 'checking' } | { state: 'ok'; email: string } | { state: 'denied' } | { state: 'off' } | { state: 'down'; message: string };

/** `inventory`: the site's own pages, built on the server at build time (lib/seo/inventory.ts). */
export function AdminApp({ inventory }: { inventory: SiteInventory }) {
  const [auth, setAuth] = useState<Auth>({ state: 'checking' });
  const [section, go] = useHashSection();

  useEffect(() => {
    adminApi
      .me()
      .then((me) => setAuth({ state: 'ok', email: me.email }))
      .catch((e: unknown) => {
        if (e instanceof AdminError && e.status === 401) setAuth({ state: 'denied' });
        else if (e instanceof AdminError && e.status === 404) setAuth({ state: 'off' });
        else setAuth({ state: 'down', message: e instanceof Error ? e.message : 'Unknown error' });
      });
  }, []);

  if (auth.state !== 'ok') {
    return (
      <VStack padding={8} hAlign="center">
        <Card padding={6} maxWidth={520}>
          {auth.state === 'checking' ? (
            <Spinner label="Checking access…" />
          ) : (
            <EmptyState
              title={
                auth.state === 'denied'
                  ? 'Sign in through Cloudflare Access'
                  : auth.state === 'off'
                    ? 'The admin console is not set up on this server'
                    : 'The server could not be reached'
              }
              description={
                auth.state === 'denied'
                  ? 'This page is protected by Cloudflare Access. Reload the page to sign in with the email address allowed in Access.'
                  : auth.state === 'off'
                    ? 'Set CF_ACCESS_TEAM_DOMAIN and CF_ACCESS_AUD on the server (see deploy/README.md) and restart the API.'
                    : auth.message
              }
              actions={<Button label="Reload" onClick={() => window.location.reload()} />}
            />
          )}
        </Card>
      </VStack>
    );
  }

  return (
    <AppShell
      height="fill"
      contentPadding={6}
      sideNav={
        <SideNav header={<SideNavHeading heading="FeeState admin" subheading={auth.email} />}>
          <SideNavSection title="Console">
            {SECTIONS.map((s) => (
              <SideNavItem
                key={s.id}
                label={s.label}
                icon={s.icon}
                href={`#${s.id}`}
                isSelected={section === s.id}
                onClick={(e) => {
                  e.preventDefault();
                  go(s.id);
                }}
              />
            ))}
          </SideNavSection>
        </SideNav>
      }
    >
      <VStack gap={6} maxWidth={1200}>
        {section === 'overview' ? <Overview go={go} /> : null}
        {section === 'traffic' ? <TrafficSection /> : null}
        {section === 'ideas' ? <IdeasSection inventory={inventory} /> : null}
        {section === 'ai' ? <AiCitationsSection inventory={inventory} /> : null}
        {section === 'orders' ? <OrdersSection /> : null}
        {section === 'monitor' ? <MonitorSection /> : null}
        {section === 'settings' ? <SettingsSection /> : null}
      </VStack>
    </AppShell>
  );
}

// ---------------------------------------------------------------- overview

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card padding={4}>
      <VStack gap={1}>
        <Text type="supporting" color="secondary">
          {label}
        </Text>
        <Text type="display-3" hasTabularNumbers>
          {value}
        </Text>
        {hint ? (
          <Text type="supporting" color="secondary">
            {hint}
          </Text>
        ) : null}
      </VStack>
    </Card>
  );
}

function Overview({ go }: { go: (s: SectionId) => void }) {
  const [sales, setSales] = useState<Sales | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [monitor, setMonitor] = useState<Monitor | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([adminApi.sales(), adminApi.settings(), adminApi.monitor()])
      .then(([s, st, m]) => {
        setSales(s);
        setSettings(st);
        setMonitor(m);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load the overview.'));
  }, []);

  if (error) return <Banner status="error" title="Could not load the overview" description={error} />;
  if (!sales || !settings || !monitor) return <Spinner label="Loading…" />;

  const openEvents = monitor.events.filter((e) => e.status === 'new').length;
  const failing = monitor.sources.filter((s) => s.failures >= 3).length;
  const paid12 = sales.allTime.paidOrdersLast12Months;

  return (
    <>
      <Heading level={1}>Overview</Heading>

      {openEvents > 0 ? (
        <Banner
          status="warning"
          title={`${openEvents} law page ${openEvents === 1 ? 'change' : 'changes'} to review`}
          description="A watched statute or ordinance page changed. It may be wording, formatting or a real amendment: read the diff."
          endContent={<Button label="Open the law monitor" onClick={() => go('monitor')} />}
        />
      ) : null}

      <Grid columns={{ minWidth: 220 }} gap={4}>
        <Tile label="Paid orders, last 30 days" value={String(sales.totals.paidOrders)} hint={usd(sales.totals.grossCents)} />
        <Tile
          label="Refunded, last 30 days"
          value={String(sales.totals.refundedOrders)}
          hint={`${usd(sales.totals.refundedCents)} refunded in Stripe · net ${usd(sales.totals.netCents ?? sales.totals.grossCents - sales.totals.refundedCents)}`}
        />
        {/* An operating figure only. Whether and where sales tax applies is for a tax adviser:
            order counts are not a legal threshold here (Illinois dropped its 200-transaction test
            for remote retailers on 2026-01-01; IDOR bulletin FY 2026-12). */}
        <Tile label="Paid orders, last 12 months" value={String(paid12)} hint="Operating figure, not a tax threshold" />
        <Tile label="Law monitor" value={openEvents ? `${openEvents} to review` : 'No changes'} hint={failing ? `${failing} source(s) failing` : 'All sources reachable'} />
      </Grid>

      <Card padding={4}>
        <VStack gap={3}>
          <Heading level={2}>Sales, last 30 days</Heading>
          <SalesChart data={sales.byDay} />
        </VStack>
      </Card>

      <Card padding={4}>
        <VStack gap={3}>
          <HStack gap={3} vAlign="center">
            <Heading level={2}>Switches</Heading>
            <Button label="Change" variant="secondary" size="sm" onClick={() => go('settings')} />
          </HStack>
          <VStack gap={2}>
            <SwitchLine on={settings.salesEnabled && settings.stripeConfigured} label="Sales" note={settings.stripeConfigured ? undefined : 'Stripe not configured'} />
            <SwitchLine on={settings.restoreEnabled && settings.resendConfigured} label="Restore by email" note={settings.resendConfigured ? undefined : 'Resend not configured'} />
            <SwitchLine on={settings.portfolioVisible} label="Portfolio shown on the site" />
            <SwitchLine on={settings.productsOnSale.includes('portfolio')} label="Portfolio on sale" />
            <SwitchLine on={settings.banner.enabled} label={settings.banner.enabled ? `Site banner: “${settings.banner.text}”` : 'Site banner'} />
            <Text>
              Prices: Landlord Pack {usd(settings.prices.pack)}, Portfolio {usd(settings.prices.portfolio)}
              {settings.promo.enabled && settings.promo.endsAt && Date.parse(settings.promo.endsAt) > Date.now()
                ? ` · ${settings.promo.label} ${usd(settings.promo.priceCents)} until ${when(settings.promo.endsAt)}`
                : ''}
            </Text>
            <Text type="supporting" color="secondary">
              Last law check: {when(monitor.sources.map((s) => s.lastCheckedAt).filter(Boolean).sort().pop() ?? null)}
            </Text>
          </VStack>
        </VStack>
      </Card>
    </>
  );
}

function SwitchLine({ on, label, note }: { on: boolean; label: string; note?: string }) {
  return (
    <HStack gap={2} vAlign="center">
      <StatusDot variant={on ? 'success' : 'neutral'} label={on ? 'On' : 'Off'} />
      <Text>
        {label}: {on ? 'on' : 'off'}
        {note ? ` (${note})` : ''}
      </Text>
    </HStack>
  );
}
