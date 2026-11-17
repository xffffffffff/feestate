import type { Metadata } from 'next';
import { Checkout } from '@/components/Checkout';
import { LIVE_PRODUCT_NAMES } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Checkout',
  description: `Buy the ${LIVE_PRODUCT_NAMES}. One-time payment, no subscription.`,
  alternates: { canonical: '/checkout/' },
  robots: { index: false, follow: true },
};

export default function CheckoutPage() {
  return (
    <main>
      <Checkout />
    </main>
  );
}
