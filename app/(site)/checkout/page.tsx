import type { Metadata } from 'next';
import { CheckoutRedirect } from '@/components/CheckoutRedirect';
import { LIVE_PRODUCT_NAMES } from '@/lib/site';

// Checkout is a dialog over the page the visitor is on (components/CheckoutHost.tsx). This
// address is kept for old links: it sends the visitor to the product page with the dialog open.

export const metadata: Metadata = {
  title: 'Checkout',
  description: `Buy the ${LIVE_PRODUCT_NAMES}. One-time payment, no subscription.`,
  alternates: { canonical: '/checkout/' },
  robots: { index: false, follow: true },
};

export default function CheckoutPage() {
  return (
    <main className="wrap" style={{ padding: '48px 16px' }}>
      <CheckoutRedirect />
    </main>
  );
}
