'use client';

import Link from 'next/link';
import { RestoreLink } from '@/components/RestoreLink';
import type { ReactNode } from 'react';
import { BuyLink } from '@/components/CheckoutHost';
import { useEntitlement } from '@/lib/entitlements';
import { onSale, PRODUCTS, STATES, UNLOCK_ALL, type ProductId } from '@/lib/site';
import { useSiteConfig } from '@/lib/siteConfig';
import { Price, PromoNote } from '@/components/Price';

export function BuyBox({ product, includes }: { product: ProductId; includes: string[] }) {
  const p = PRODUCTS[product];
  const { links, onSale: saleList, loaded, paymentsEnabled } = useSiteConfig();
  const WAITLIST_URL = links.waitlist;
  // On sale: a publishable key in the build, payments on (the console's sales switch) and the
  // server listing the product. The same test as the checkout sheet, so they never disagree.
  const selling = onSale() && (!loaded || (paymentsEnabled && saleList.includes(product)));
  return (
    <div className="card buybox">
      <div className="buybox-head">
        <h3>{p.name}</h3>
        <span className="price">
          <Price product={product} />
          <small> one-time</small>
        </span>
      </div>
      <PromoNote product={product} />
      {/* Buttons before the list, so Buy is in the first screen on a phone. */}
      <div className="btn-row">
        {selling ? (
          <BuyLink className="btn" product={product}>
            Buy for <Price product={product} />
          </BuyLink>
        ) : (
          // Not on sale: point to what can be done now, not to a checkout that cannot take money.
          <>
            <span className="badge unknown">Not on sale yet</span>
            {WAITLIST_URL ? (
              <a className="btn" href={WAITLIST_URL} target="_blank" rel="noopener noreferrer">
                Tell me when it goes on sale
              </a>
            ) : null}
            <a className={WAITLIST_URL ? 'btn secondary' : 'btn'} href="#example">
              See a complete example
            </a>
            <Link className="btn secondary" href={`/${STATES[0]!.slug}/#checker`}>
              Use the free fee checker
            </Link>
          </>
        )}
        <RestoreLink className="btn ghost">
          Restore a purchase
        </RestoreLink>
      </div>
      <ul>
        {includes.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
      <p className="hint" style={{ marginTop: 10 }}>
        One payment, no subscription. Card details are entered on our payment processor’s secure
        form and never reach this site. This browser is unlocked the moment you pay; on another
        browser or device, a link sent to your purchase email unlocks it. Your fee list is not sent
        with the purchase.
      </p>
    </div>
  );
}

/** The buy box, until the product is unlocked in this browser. */
export function BuyBoxUntilUnlocked({ product, includes }: { product: ProductId; includes: string[] }) {
  const { unlocked } = useEntitlement(product);
  return unlocked ? null : <BuyBox product={product} includes={includes} />;
}

/** Shows `children` when the product is unlocked in this browser, `locked` otherwise. */
export function Gate({ product, children, locked }: { product: ProductId; children: ReactNode; locked: ReactNode }) {
  const { unlocked, loaded } = useEntitlement(product);
  if (!loaded && !UNLOCK_ALL) return <p className="muted">Checking access…</p>;
  return <>{unlocked ? children : locked}</>;
}
