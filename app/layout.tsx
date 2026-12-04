import type { Metadata, Viewport } from 'next';
import { API_BASE, BRAND, GTM_ID, SITE_URL, STRIPE_PUBLISHABLE_KEY } from '@/lib/site';
import { YOUTUBE_FRAME_ORIGIN } from '@/lib/video';

// Root layout: only what every page needs, public site and admin console alike. The public
// site's stylesheet, checkout dialog, banner and analytics live in app/(site)/layout.tsx; the
// admin console has its own styles in app/admin/layout.tsx, so neither leaks into the other.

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
// Google Tag Manager and the Google Analytics endpoints its GA4 tag sends to.
const gtm = Boolean(GTM_ID);
const gtmScript = gtm ? 'https://www.googletagmanager.com' : '';
const gtmConnect = gtm
  ? 'https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com'
  : '';
const gtmImg = gtm ? 'https://www.googletagmanager.com https://*.google-analytics.com' : '';
const apiOrigin = origin(API_BASE); // empty when the API is same-origin (/api)
// The YouTube player (youtube-nocookie.com), loaded only after a visitor presses play on a video
// (lib/video.ts); the poster before that is served from this site. The privacy page says the same.
// Stripe's own origins, allowed only in builds that can take payments.
const stripe = Boolean(STRIPE_PUBLISHABLE_KEY);
const list = (...parts: string[]) => parts.filter(Boolean).join(' ');
const CSP = [
  "default-src 'self'",
  list("script-src 'self' 'unsafe-inline'", gtmScript, stripe ? 'https://js.stripe.com' : ''),
  "style-src 'self' 'unsafe-inline'",
  list("img-src 'self' data: blob:", gtmImg, stripe ? 'https://*.stripe.com' : ''),
  "font-src 'self' data:",
  list("connect-src 'self'", gtmConnect, apiOrigin, stripe ? 'https://api.stripe.com https://m.stripe.network' : ''),
  list('frame-src', YOUTUBE_FRAME_ORIGIN, stripe ? 'https://js.stripe.com https://hooks.stripe.com https://m.stripe.network' : ''),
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
      <body>{children}</body>
    </html>
  );
}
