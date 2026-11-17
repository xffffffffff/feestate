'use client';

import { useState } from 'react';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Switch } from '@astryxdesign/core/Switch';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import type { Promo, Settings, SettingsPatch } from '@/lib/adminApi';
import { chicagoToIso, dollars, isoToChicago, toCents } from '@/lib/chicagoTime';

// Prices and a time-limited promotion (docs/admin-api.md v1.1). Times are entered in Illinois
// time (America/Chicago) and stored as UTC instants; the server switches the price itself.

function status(p: Promo, now = Date.now()): { label: string; variant: 'success' | 'warning' | 'neutral' } {
  if (!p.enabled) return { label: 'Off', variant: 'neutral' };
  if (p.startsAt && Date.parse(p.startsAt) > now) return { label: 'Scheduled', variant: 'warning' };
  if (p.endsAt && Date.parse(p.endsAt) <= now) return { label: 'Ended', variant: 'neutral' };
  return { label: 'Running now', variant: 'success' };
}

// The offer the owner asked for: $19.90 until January 1, 2027 (Illinois time), used to prefill.
const DEFAULT_PROMO = { label: 'Launch offer', price: '19.90', endDate: '2027-01-01', endTime: '00:00' };

export function PricingCard({ settings, save }: { settings: Settings; save: (patch: SettingsPatch, what: string) => Promise<void> }) {
  const [pack, setPack] = useState(dollars(settings.prices.pack));
  const [portfolio, setPortfolio] = useState(dollars(settings.prices.portfolio));
  const p = settings.promo;
  const fresh = !p.endsAt && !p.label;
  const [enabled, setEnabled] = useState(p.enabled);
  const [label, setLabel] = useState(fresh ? DEFAULT_PROMO.label : p.label);
  const [price, setPrice] = useState(fresh ? DEFAULT_PROMO.price : dollars(p.priceCents));
  const [scope, setScope] = useState(p.products.includes('portfolio') ? 'both' : 'pack');
  const [[startDate, startTime], setStart] = useState(isoToChicago(p.startsAt));
  const [[endDate, endTime], setEnd] = useState<[string, string]>(fresh ? [DEFAULT_PROMO.endDate, DEFAULT_PROMO.endTime] : isoToChicago(p.endsAt));
  const [busy, setBusy] = useState<string | null>(null);

  const packCents = toCents(pack);
  const portfolioCents = toCents(portfolio);
  const priceCents = toCents(price);
  const endsAt = chicagoToIso(endDate, endTime);
  const startsAt = startDate || startTime ? chicagoToIso(startDate, startTime || '00:00') : null;
  const products = scope === 'both' ? ['pack', 'portfolio'] : ['pack'];

  const priceProblems = [
    packCents === null || packCents < 50 || packCents > 100000 ? 'Landlord Pack price must be between $0.50 and $1,000.' : null,
    portfolioCents === null || portfolioCents < 50 || portfolioCents > 100000 ? 'Portfolio price must be between $0.50 and $1,000.' : null,
  ].filter(Boolean) as string[];
  const promoProblems = !enabled
    ? []
    : ([
        !label.trim() ? 'Give the offer a short name, for example “Launch offer”.' : null,
        label.length > 40 ? 'The offer name is longer than 40 characters.' : null,
        priceCents === null || priceCents < 50 ? 'The offer price must be at least $0.50.' : null,
        !endsAt ? 'Enter the end date as YYYY-MM-DD and the time as HH:MM.' : null,
        endsAt && Date.parse(endsAt) <= Date.now() ? 'The end time has already passed.' : null,
        (startDate || startTime) && !startsAt ? 'Enter the start date as YYYY-MM-DD and the time as HH:MM, or leave both empty.' : null,
        startsAt && endsAt && Date.parse(startsAt) >= Date.parse(endsAt) ? 'The offer has to start before it ends.' : null,
        priceCents !== null && packCents !== null && priceCents >= packCents ? 'The offer price must be lower than the Landlord Pack price.' : null,
        scope === 'both' && priceCents !== null && portfolioCents !== null && priceCents >= portfolioCents ? 'The offer price must be lower than the Portfolio price.' : null,
      ].filter(Boolean) as string[]);
  const st = status(settings.promo);

  return (
    <Card padding={4}>
      <VStack gap={4}>
        <Heading level={2}>Prices and promotion</Heading>
        <Text type="supporting" color="secondary">
          The server charges these prices; the site and the checkout show them within a minute. Use a low price to test a real
          payment (Stripe's minimum is $0.50), then set it back.
        </Text>
        <HStack gap={3}>
          <TextInput label="Landlord Pack price (USD)" value={pack} onChange={setPack} />
          <TextInput label="Portfolio price (USD)" value={portfolio} onChange={setPortfolio} />
        </HStack>
        {priceProblems.length ? <Banner status="warning" title={priceProblems.join(' ')} /> : null}
        <HStack gap={2}>
          <Button
            label="Save prices"
            isLoading={busy === 'prices'}
            isDisabled={priceProblems.length > 0}
            onClick={async () => {
              setBusy('prices');
              await save({ prices: { pack: packCents!, portfolio: portfolioCents! } }, 'Prices');
              setBusy(null);
            }}
          />
        </HStack>

        <HStack gap={2} vAlign="center">
          <Heading level={3}>Time-limited offer</Heading>
          <Badge variant={st.variant} label={st.label} />
        </HStack>
        <Switch
          label="Run the offer"
          description="While it runs, the site shows the regular price struck through, the offer price and when it ends. It switches off by itself at the end time."
          value={enabled}
          onChange={setEnabled}
        />
        <HStack gap={3}>
          <TextInput label="Offer name" description="Shown next to the price. Up to 40 characters." value={label} onChange={setLabel} />
          <TextInput label="Offer price (USD)" value={price} onChange={setPrice} />
        </HStack>
        <SegmentedControl label="Applies to" value={scope} onChange={setScope} size="sm">
          <SegmentedControlItem value="pack" label="Landlord Pack" />
          <SegmentedControlItem value="both" label="Landlord Pack and Portfolio" />
        </SegmentedControl>
        <HStack gap={3}>
          <TextInput label="Ends on (YYYY-MM-DD)" value={endDate} onChange={(v) => setEnd([v, endTime])} />
          <TextInput label="at (HH:MM, Illinois time)" description="00:00 on January 1 means the offer ends as the year begins." value={endTime} onChange={(v) => setEnd([endDate, v])} />
        </HStack>
        <HStack gap={3}>
          <TextInput label="Starts on (optional)" description="Empty: starts as soon as it is saved." value={startDate} onChange={(v) => setStart([v, startTime])} />
          <TextInput label="at (HH:MM, Illinois time)" value={startTime} onChange={(v) => setStart([startDate, v])} />
        </HStack>
        {promoProblems.length ? <Banner status="warning" title="Fix before saving" description={promoProblems.join(' ')} /> : null}
        <HStack gap={2}>
          <Button
            label="Save offer"
            isLoading={busy === 'promo'}
            isDisabled={promoProblems.length > 0}
            onClick={async () => {
              setBusy('promo');
              await save(
                {
                  promo: {
                    enabled,
                    label: label.trim(),
                    priceCents: priceCents ?? settings.promo.priceCents,
                    products,
                    startsAt,
                    endsAt: endsAt ?? settings.promo.endsAt,
                  },
                },
                'Offer',
              );
              setBusy(null);
            }}
          />
        </HStack>
      </VStack>
    </Card>
  );
}
