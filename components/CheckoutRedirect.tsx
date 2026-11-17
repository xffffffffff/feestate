'use client';

import { useEffect } from 'react';
import { checkoutHref } from '@/components/CheckoutHost';
import { LIVE_PRODUCT_IDS, type ProductId } from '@/lib/site';

/** /checkout/?product=<id> → the product page with the checkout dialog open. */
export function CheckoutRedirect() {
  const fallback = checkoutHref(LIVE_PRODUCT_IDS[0]!);
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('product');
    window.location.replace(checkoutHref((wanted ?? LIVE_PRODUCT_IDS[0]!) as ProductId));
  }, []);
  return (
    <p>
      Opening checkout… If nothing happens, <a href={fallback}>continue here</a>.
    </p>
  );
}
