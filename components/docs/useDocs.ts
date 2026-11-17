'use client';

import { useMemo } from 'react';
import { evaluateFees, groupFees } from '@/engine';
import { getRuleset } from '@/rules';
import { useCheckerState } from '@/components/checker/useCheckerState';

/** The single-checker state plus everything the document builders need. */
export function useDocs(slug: string) {
  const rs = getRuleset(slug);
  const checker = useCheckerState(slug);
  const { fees, intake } = checker.state;
  const results = useMemo(
    () => evaluateFees(fees, { location: intake.location, monthlyRent: intake.monthlyRent }, rs),
    [fees, intake.location, intake.monthlyRent, rs],
  );
  const groups = useMemo(() => groupFees(fees, results), [fees, results]);
  return { rs, ...checker, results, groups };
}
