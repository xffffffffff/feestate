'use client';

import { formatUsd, priceOf, useSiteConfig } from '@/lib/siteConfig';
import type { ProductId } from '@/lib/site';

/** A product's current price, with the regular price struck through during a promotion. */
export function Price({ product }: { product: ProductId }) {
  const p = priceOf(useSiteConfig(), product);
  return (
    <>
      {p.promo ? <s className="price-was">{formatUsd(p.regularCents)}</s> : null}
      {formatUsd(p.cents)}
    </>
  );
}

/** "Launch offer · ends Jan 1, 2027, 12:00 AM CST", or nothing outside a promotion. */
export function PromoNote({ product, className = 'promo-note' }: { product: ProductId; className?: string }) {
  const p = priceOf(useSiteConfig(), product);
  if (!p.promo) return null;
  const ends = new Date(p.promo.endsAt).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/Chicago',
    timeZoneName: 'short',
  });
  return (
    <span className={className}>
      <strong>{p.promo.label}</strong> · ends {ends}
    </span>
  );
}
