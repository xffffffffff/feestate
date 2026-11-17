'use client';

import { useEffect } from 'react';
import { GTM_ID } from '@/lib/site';

// Google Tag Manager, loaded in the browser after the page is up. Google Analytics runs inside
// the container. Three rules:
// - Consent defaults to "denied" for storage, so Google tags run without cookies (Consent Mode).
//   The privacy page promises the tools set no cookies; this keeps that true.
// - Not loaded on /unlock/ (its address can carry a one-time restore token in the #fragment),
//   nor on /admin/, nor on local hosts (previews would count as visits).
// - Events carry a name only (lib/analytics.ts), never fee names, amounts or pasted text.

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

const SKIP_PATHS = ['/unlock', '/admin'];
const LOCAL_HOSTS = /^(localhost|127\.0\.0\.1|\[::1\]|.*\.localhost|.*\.test)$/;

export function Analytics() {
  useEffect(() => {
    if (!GTM_ID) return;
    if (LOCAL_HOSTS.test(window.location.hostname)) return;
    if (SKIP_PATHS.some((p) => window.location.pathname.startsWith(p))) return;
    if (document.getElementById('gtm-loader')) return;

    window.dataLayer = window.dataLayer || [];
    // gtag() pushes the arguments object, which is what Consent Mode expects.
    // eslint-disable-next-line prefer-rest-params
    const gtag = function gtag(..._args: unknown[]) { window.dataLayer!.push(arguments); };
    gtag('consent', 'default', {
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'denied',
    });
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });

    const s = document.createElement('script');
    s.id = 'gtm-loader';
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(GTM_ID)}`;
    document.head.appendChild(s);
  }, []);
  return null;
}
