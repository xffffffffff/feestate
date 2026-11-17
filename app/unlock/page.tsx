import type { Metadata } from 'next';
import { SiteFooter, SiteHeader } from '@/components/SiteChrome';
import { UnlockForm } from '@/components/UnlockForm';
import { LIVE_PRODUCT_NAMES } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Restore a purchase',
  description: `Unlock the ${LIVE_PRODUCT_NAMES} on this browser with a one-time link sent to your purchase email.`,
  alternates: { canonical: '/unlock/' },
  robots: { index: false, follow: true },
};

export default function Unlock() {
  return (
    <>
      <SiteHeader />
      <main className="wrap">
        <header className="page-head">
          <h1>Restore a purchase</h1>
          <p className="lede">
            Bought the {LIVE_PRODUCT_NAMES} on another browser or device? Enter the email you
            used at checkout and we will send a one-time link that unlocks this one. No account, no
            password. Nothing about your fee list is sent.
          </p>
          <p className="hint">
            Restoring brings back your purchase, not your data. Your fee list and the documents you
            made are stored only in the browser where you made them, so they do not come across: enter
            the fees again here. Clearing this browser’s site data removes them too.
          </p>
        </header>
        <UnlockForm />
      </main>
      <SiteFooter />
    </>
  );
}
