'use client';

import { useEffect } from 'react';
import { checkoutHref } from '@/components/CheckoutHost';
import type { ProductId } from '@/lib/site';

/** /checkout/?product=<id> → the product page with the checkout dialog open. */
export function CheckoutRedirect() {
  const fallback = checkoutHref('pack');
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('product');
    window.location.replace(checkoutHref((wanted ?? 'pack') as ProductId));
  }, []);
  return (
    <p>
      Opening checkout… If nothing happens, <a href={fallback}>continue here</a>.
    </p>
  );
}
