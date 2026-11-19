'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { GTM_ID } from '@/lib/site';

// Google Tag Manager, loaded in the browser after the page is up. Google Analytics runs inside
// the container. Rules:
// - Consent by region (Google Consent Mode): visitors in the EEA, the UK and Switzerland start
//   with analytics storage denied (no analytics cookies; Google gets cookieless pings only).
//   Everywhere else, including the US where the site's users are, analytics storage is granted,
//   so Google Analytics sets its cookies (_ga, _ga_<id>) and visits show in its reports.
//   Advertising storage is denied everywhere: the site runs no ads.
//   The privacy page says exactly this; change both together.
// - Not loaded on /unlock/ (its address can carry a one-time restore token in the #fragment),
//   nor on /admin/, nor on local hosts (previews would count as visits).
// - Events carry a name only (lib/analytics.ts), never fee names, amounts or pasted text.

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

/** EEA countries, the UK and Switzerland (ISO 3166-1 alpha-2): analytics consent denied by default. */
export const CONSENT_REQUIRED_REGIONS = [
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT',
  'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO', 'GB', 'CH',
];

const SKIP_PATHS = ['/unlock', '/admin'];
const LOCAL_HOSTS = /^(localhost|127\.0\.0\.1|\[::1\]|.*\.localhost|.*\.test)$/;

export function Analytics() {
  // Links to /unlock/ are full page loads (components/RestoreLink.tsx). Should the visitor still
  // arrive there inside a page that has loaded the container (back/forward, a link missed), the
  // page is reloaded so it runs without it.
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname || !SKIP_PATHS.some((p) => pathname.startsWith(p))) return;
    if (document.getElementById('gtm-loader')) window.location.reload();
  }, [pathname]);

  useEffect(() => {
    if (!GTM_ID) return;
    if (LOCAL_HOSTS.test(window.location.hostname)) return;
    if (SKIP_PATHS.some((p) => window.location.pathname.startsWith(p))) return;
    if (document.getElementById('gtm-loader')) return;

    window.dataLayer = window.dataLayer || [];
    // gtag() pushes the arguments object, which is what Consent Mode expects.
    // eslint-disable-next-line prefer-rest-params
    const gtag = function gtag(..._args: unknown[]) { window.dataLayer!.push(arguments); };
    const noAds = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
    // The region-specific default wins over the general one for visitors in those regions.
    gtag('consent', 'default', { ...noAds, analytics_storage: 'denied', region: CONSENT_REQUIRED_REGIONS });
    gtag('consent', 'default', { ...noAds, analytics_storage: 'granted' });
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });

    const s = document.createElement('script');
    s.id = 'gtm-loader';
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(GTM_ID)}`;
    document.head.appendChild(s);
  }, []);
  return null;
}
