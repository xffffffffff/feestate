// Anonymous, input-free events only. Never pass fee names, amounts or pasted text here.
// Events go to Google Tag Manager's dataLayer (components/Analytics.tsx loads the container);
// a GA4 event tag in the container forwards them. The admin console reads them back by name.

export type AnalyticsEvent =
  | 'check_started'
  | 'report_generated'
  | 'report_copied'
  | 'report_printed'
  | 'listing_checked'
  | 'draft_printed'
  | 'checkout_started'
  | 'purchase_completed';

export function track(event: AnalyticsEvent): void {
  if (typeof window === 'undefined') return;
  try {
    // Only once the container has been loaded on this page (not on local hosts, /unlock, /admin).
    if (!document.getElementById('gtm-loader')) return;
    (window as unknown as { dataLayer?: unknown[] }).dataLayer?.push({ event });
  } catch {
    // analytics must never break the tool
  }
}
