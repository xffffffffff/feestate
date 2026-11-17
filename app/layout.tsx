import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import { ANALYTICS_DOMAIN, ANALYTICS_SRC, API_BASE, BRAND, SITE_URL, STRIPE_PUBLISHABLE_KEY } from '@/lib/site';
import { CheckoutHost } from '@/components/CheckoutHost';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${BRAND} — landlord fee rules, state by state`,
    template: `%s · ${BRAND}`,
  },
  description:
    'Free self-check tools for landlords: check every rental fee against your state’s fee law. Your fee list stays in your browser.',
  openGraph: { siteName: BRAND, type: 'website', locale: 'en_US' },
  robots: { index: true, follow: true },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#17483f',
};

function origin(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
}

// Content-Security-Policy as a <meta> tag: the site is static, so this is the one place
// that knows which third-party origins the build actually uses. The exported pages carry
// inline bootstrap scripts, hence 'unsafe-inline'; everything else is same-origin only.
// (frame-ancestors cannot be set from <meta>; nginx sends X-Frame-Options instead.)
const analyticsOrigin = origin(ANALYTICS_SRC);
const apiOrigin = origin(API_BASE); // empty when the API is same-origin (/api)
// Stripe's own origins, allowed only in builds that can take payments.
const stripe = Boolean(STRIPE_PUBLISHABLE_KEY);
const list = (...parts: string[]) => parts.filter(Boolean).join(' ');
const CSP = [
  "default-src 'self'",
  list("script-src 'self' 'unsafe-inline'", analyticsOrigin, stripe ? 'https://js.stripe.com' : ''),
  "style-src 'self' 'unsafe-inline'",
  list("img-src 'self' data: blob:", stripe ? 'https://*.stripe.com' : ''),
  "font-src 'self' data:",
  list("connect-src 'self'", analyticsOrigin, apiOrigin, stripe ? 'https://api.stripe.com https://m.stripe.network' : ''),
  list('frame-src', stripe ? 'https://js.stripe.com https://hooks.stripe.com https://m.stripe.network' : "'none'"),
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {process.env.NODE_ENV === 'production' ? <meta httpEquiv="Content-Security-Policy" content={CSP} /> : null}
      </head>
      <body>
        {children}
        {/* The checkout dialog, opened over whatever page the visitor is on. */}
        <CheckoutHost />
        {ANALYTICS_SRC ? (
          <Script src={ANALYTICS_SRC} data-domain={ANALYTICS_DOMAIN || undefined} strategy="afterInteractive" />
        ) : null}
      </body>
    </html>
  );
}
