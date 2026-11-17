'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Checkout } from '@/components/Checkout';
import { PRODUCT_IDS, PRODUCTS, STATES, type ProductId } from '@/lib/site';

// Checkout opens as a dialog over the page the visitor is on, like a subscription sheet: the
// page stays visible behind a translucent mask. Any page can open it with openCheckout(), or
// with ?buy=<product> in its URL (used by old /checkout/ links and by links without script).

const EVENT = 'feestate:open-checkout';

// Any known product can be asked for; the checkout itself offers only what the server has on sale.
function liveProduct(id: string | null | undefined): ProductId {
  return id && (PRODUCT_IDS as string[]).includes(id) ? (id as ProductId) : 'pack';
}

export function openCheckout(product: ProductId): void {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: product }));
}

/** Where a product can be bought without script: its own page, with the dialog opened. */
export function checkoutHref(product: ProductId): string {
  const p = liveProduct(product);
  return `/${STATES[0]!.slug}/${PRODUCTS[p].path}/?buy=${p}`;
}

/** A link that opens the checkout dialog in place; falls back to the product page. */
export function BuyLink({ product, className, children }: { product: ProductId; className?: string; children: ReactNode }) {
  return (
    <a
      className={className}
      href={checkoutHref(product)}
      onClick={(e) => {
        e.preventDefault();
        openCheckout(product);
      }}
    >
      {children}
    </a>
  );
}

export function CheckoutHost() {
  const [open, setOpen] = useState<ProductId | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    const onOpen = (e: Event) => setOpen(liveProduct((e as CustomEvent<string>).detail));
    window.addEventListener(EVENT, onOpen);
    return () => window.removeEventListener(EVENT, onOpen);
  }, []);

  // On every page: close what was open, then open it if the address asks with ?buy=<id>
  // (once: the parameter is removed so a reload or Back does not reopen it).
  useEffect(() => {
    const url = new URL(window.location.href);
    const wanted = url.searchParams.get('buy');
    if (!wanted) {
      setOpen(null);
      return;
    }
    setOpen(liveProduct(wanted));
    url.searchParams.delete('buy');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  }, [pathname]);

  if (!open) return null;
  return <Checkout key={open} initialProduct={open} onClose={() => setOpen(null)} />;
}
