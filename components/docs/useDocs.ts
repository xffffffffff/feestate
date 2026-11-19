'use client';

import { useCallback, useMemo } from 'react';
import { assessApplicability, contextOf, evaluateFees, groupFees, type DocScope } from '@/engine';
import { getRuleset } from '@/rules';
import { useCheckerState } from '@/components/checker/useCheckerState';

/** The single-checker state plus everything the document builders need. */
export function useDocs(slug: string) {
  const rs = getRuleset(slug);
  const checker = useCheckerState(slug);
  const { fees, intake, party: savedParty } = checker.state;
  const results = useMemo(() => evaluateFees(fees, contextOf(intake), rs), [fees, intake, rs]);
  const groups = useMemo(() => groupFees(fees, results), [fees, results]);
  // Documents say whether the section covers the lease, from the same answers as the report.
  const scope: DocScope = useMemo(() => assessApplicability(intake, rs).outcome, [intake, rs]);

  // One monthly rent for the whole site: the checker's (it sets the local limits). An older
  // first-page draft may still hold its own; when the two differ the landlord picks one.
  const rentConflict =
    savedParty.monthlyRent !== null && intake.monthlyRent !== null && savedParty.monthlyRent !== intake.monthlyRent
      ? { checker: intake.monthlyRent, draft: savedParty.monthlyRent }
      : null;
  const party = useMemo(
    () => ({ ...savedParty, monthlyRent: intake.monthlyRent ?? savedParty.monthlyRent }),
    [savedParty, intake.monthlyRent],
  );
  const { setState } = checker;
  const setRent = useCallback(
    (monthlyRent: number | null) =>
      setState((s) => ({ ...s, intake: { ...s.intake, monthlyRent }, party: { ...s.party, monthlyRent } })),
    [setState],
  );

  return { rs, ...checker, results, groups, scope, party, rentConflict, setRent };
}
