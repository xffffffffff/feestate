'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { useEntitlement } from '@/lib/entitlements';
import { onSale, PRODUCTS, UNLOCK_ALL, WAITLIST_URL, type ProductId } from '@/lib/site';

export function BuyBox({ product, includes }: { product: ProductId; includes: string[] }) {
  const p = PRODUCTS[product];
  const selling = onSale();
  return (
    <div className="card buybox">
      <div className="buybox-head">
        <h3>{p.name}</h3>
        <span className="price">
          ${p.price}
          <small> one-time</small>
        </span>
      </div>
      <ul>
        {includes.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
      <div className="btn-row">
        {selling ? (
          <Link className="btn" href={`/checkout/?product=${product}`}>
            Buy for ${p.price}
          </Link>
        ) : (
          <>
            <span className="badge unknown">Not on sale yet</span>
            <Link className="btn secondary" href={`/checkout/?product=${product}`}>
              Preview the checkout
            </Link>
            {WAITLIST_URL ? (
              <a className="btn secondary" href={WAITLIST_URL} target="_blank" rel="noopener noreferrer">
                Join the waitlist
              </a>
            ) : null}
          </>
        )}
        <Link className="btn ghost" href="/unlock/">
          Restore a purchase
        </Link>
      </div>
      <p className="hint" style={{ marginTop: 10 }}>
        One payment, no subscription. Card details are entered on our payment processor’s secure
        form and never reach this site. This browser is unlocked the moment you pay; on another
        browser or device, a link sent to your purchase email unlocks it. Your fee list is not sent
        with the purchase.
      </p>
    </div>
  );
}

/** Shows `children` when the product is unlocked in this browser, `locked` otherwise. */
export function Gate({ product, children, locked }: { product: ProductId; children: ReactNode; locked: ReactNode }) {
  const { unlocked, loaded } = useEntitlement(product);
  if (!loaded && !UNLOCK_ALL) return <p className="muted">Checking access…</p>;
  return <>{unlocked ? children : locked}</>;
}
