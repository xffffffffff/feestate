import Link from 'next/link';
import { CHECKER_PREFILL, LOCAL_PREFILL, checkerHref } from '@/lib/checkerPrefill';

/**
 * The direct way into the checker from a fee page ("Check your … fee": the fee is added), a local
 * page ("Check fees for a Chicago rental": the location is chosen), or a local page about one fee
 * (both). lib/checkerPrefill.ts.
 * Marked data-nontext: a button, not page text, so it stays out of llms-full.txt.
 */
export function CheckerCta({ state, slug }: { state: string; slug: string }) {
  const fee = CHECKER_PREFILL[state]?.[slug];
  const place = LOCAL_PREFILL[state]?.[slug];
  if (!fee && !place) return null;
  return (
    <div className="checker-cta no-print" data-nontext="">
      <Link className="btn" href={checkerHref(state, slug)}>
        {fee ? `Check your ${fee.label.toLowerCase()}` : `Check fees for a ${place!.label} rental`}
      </Link>
      <span className="small muted">
        {fee && place
          ? `Opens the free fee checker with this fee added and ${place.label} chosen as the location.`
          : fee
            ? 'Opens the free fee checker with this fee added.'
            : `Opens the free fee checker with ${place!.label} chosen as the location.`}{' '}
        Your fee list stays in your browser.
      </span>
    </div>
  );
}
