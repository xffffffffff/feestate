// Anonymous, input-free events only. Never pass fee names, amounts or pasted text here.

export type AnalyticsEvent =
  | 'check_started'
  | 'report_generated'
  | 'report_copied'
  | 'report_printed'
  | 'listing_checked'
  | 'draft_printed'
  | 'checkout_started'
  | 'purchase_completed';

declare global {
  interface Window {
    plausible?: (event: string) => void;
  }
}

export function track(event: AnalyticsEvent): void {
  if (typeof window === 'undefined') return;
  try {
    window.plausible?.(event);
  } catch {
    // analytics must never break the tool
  }
}
