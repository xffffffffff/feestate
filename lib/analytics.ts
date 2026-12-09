// Anonymous, input-free events only. Never pass fee names, amounts or pasted text here.
// Events go to Google Tag Manager's dataLayer (components/Analytics.tsx loads the container);
// a GA4 event tag in the container forwards them. The admin console reads them back by name.

// The names are listed in server/site.config.js (analytics.events); add new ones there too, and a label in lib/admin/console.ts (labels.events) if the admin should show one.
export type AnalyticsEvent =
  /** First answer or fee typed in the checker (once per visit). */
  | 'checker_first_input'
  /** The fee step was entered. */
  | 'check_started'
  | 'report_generated'
  | 'report_copied'
  | 'report_printed'
  | 'listing_checked'
  | 'draft_printed'
  /** The checkout sheet was opened. */
  | 'checkout_started'
  /** The sheet can take a payment (payments on, form loaded). Once per sheet. */
  | 'checkout_payable'
  /** Unlocked in the sheet. Purchases are counted from paid orders in the admin console, not from this. */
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
