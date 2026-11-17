import { Analytics } from '@/components/Analytics';
import { CheckoutHost } from '@/components/CheckoutHost';
import { SiteBanner } from '@/components/SiteBanner';
import '../globals.css';

// The public site: its stylesheet, the site-wide notice, the checkout dialog and analytics.
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteBanner />
      {children}
      {/* The checkout dialog, opened over whatever page the visitor is on. */}
      <CheckoutHost />
      <Analytics />
    </>
  );
}
