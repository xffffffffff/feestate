import Link from 'next/link';
import { CHECKER_PREFILL, checkerHref } from '@/lib/checkerPrefill';

/**
 * "Check your … fee": opens the checker with this page's fee already in the list (lib/checkerPrefill.ts).
 * Marked data-nontext: a button, not page text, so it stays out of llms-full.txt.
 */
export function CheckerCta({ state, slug }: { state: string; slug: string }) {
  const p = CHECKER_PREFILL[state]?.[slug];
  if (!p) return null;
  return (
    <div className="checker-cta no-print" data-nontext="">
      <Link className="btn" href={checkerHref(state, slug)}>
        Check your {p.label.toLowerCase()}
      </Link>
      <span className="small muted">Opens the free fee checker with this fee added. Your fee list stays in your browser.</span>
    </div>
  );
}
