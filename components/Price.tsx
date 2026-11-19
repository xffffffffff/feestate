'use client';

import { formatUsd, priceOf, useSiteConfig } from '@/lib/siteConfig';
import type { ProductId } from '@/lib/site';

/** A product's current price, with the regular price struck through during a promotion. */
export function Price({ product }: { product: ProductId }) {
  const p = priceOf(useSiteConfig(), product);
  return (
    <>
      {p.promo ? (
        <>
          {/* Labels for screen readers, which do not announce the strike-through. */}
          <s className="price-was">
            <span className="sr-only">Regular price </span>
            {formatUsd(p.regularCents)}
          </s>{' '}
          <span className="sr-only">Sale price </span>
        </>
      ) : null}
      {formatUsd(p.cents)}
    </>
  );
}

/** Built from parts: Node and browsers separate "12:00 AM" differently, which would break hydration. */
function chicagoDateTime(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/Chicago',
    timeZoneName: 'short',
  }).formatToParts(new Date(iso));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((x) => x.type === type)?.value ?? '';
  return `${part('month')} ${part('day')}, ${part('year')}, ${part('hour')}:${part('minute')} ${part('dayPeriod')} ${part('timeZoneName')}`;
}

/** "Launch offer · ends Jan 1, 2027, 12:00 AM CST", or nothing outside a promotion. */
export function PromoNote({ product, className = 'promo-note' }: { product: ProductId; className?: string }) {
  const p = priceOf(useSiteConfig(), product);
  if (!p.promo) return null;
  return (
    <span className={className}>
      <strong>{p.promo.label}</strong> · ends {chicagoDateTime(p.promo.endsAt)}
    </span>
  );
}
