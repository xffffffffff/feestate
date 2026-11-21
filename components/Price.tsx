'use client';

import { chicagoDateTime, formatUsd } from '@/lib/buildPrices';
import { priceOf, useSiteConfig } from '@/lib/siteConfig';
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
