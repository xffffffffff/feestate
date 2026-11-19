'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  emptyFee,
  emptyFirstPageOptions,
  emptyIntake,
  emptyParty,
  normalizeLeaseTiming,
  type FeeInput,
  type FirstPageOptions,
  type Intake,
  type PartyInfo,
  type UtilitiesInfo,
} from '@/engine';
import { getFirstPagePolicy } from '@/rules';

export type Step = 'intake' | 'fees' | 'report';

export type UtilitiesDraft = UtilitiesInfo;

export interface CheckerState {
  intake: Intake;
  fees: FeeInput[];
  step: Step;
  /** User chose to check fees although the property/lease is not covered. */
  checkAnyway: boolean;
  utilities: UtilitiesDraft;
  /** Parties and premises for generated documents. */
  party: PartyInfo;
  firstPage: FirstPageOptions;
}

const VERSION = 1;

export function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

/**
 * First-page options for a state: the page order must be one the state's policy still offers.
 * A saved order that was withdrawn (Illinois: 'lease_first', and 'undecided', after IDHR's reply
 * of 2026-11-16) is replaced by the policy's first option.
 */
function firstPageFor(slug: string | undefined, saved?: Partial<FirstPageOptions>): FirstPageOptions {
  const base = { ...emptyFirstPageOptions(), ...(saved ?? {}) };
  if (!slug) return base;
  const allowed = getFirstPagePolicy(slug).options.map((o) => o.id);
  return allowed.includes(base.pageOrder) ? base : { ...base, pageOrder: allowed[0] ?? base.pageOrder };
}

export function initialState(slug?: string): CheckerState {
  return {
    intake: emptyIntake(),
    fees: [],
    step: 'intake',
    checkAnyway: false,
    utilities: { mode: null, included: '', tenantPays: '' },
    party: emptyParty(),
    firstPage: firstPageFor(slug),
  };
}

function storageKey(slug: string): string {
  return `feestate:${slug}:v${VERSION}`;
}

function load(slug: string): CheckerState | null {
  try {
    const raw = window.localStorage.getItem(storageKey(slug));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CheckerState>;
    const base = initialState(slug);
    const leaseTiming = normalizeLeaseTiming(parsed.intake?.leaseTiming);
    // An answer that no longer exists (the old "on or after") is cleared: go back to that question
    // instead of showing a report that rests on it.
    const timingCleared = leaseTiming === null && parsed.intake?.leaseTiming != null;
    // One monthly rent for the site: an older first-page draft may hold the only one.
    const rent = parsed.intake?.monthlyRent ?? parsed.party?.monthlyRent ?? null;
    return {
      ...base,
      ...parsed,
      ...(timingCleared ? { step: 'intake' as const } : {}),
      intake: {
        ...base.intake,
        ...(parsed.intake ?? {}),
        leaseTiming,
        monthlyRent: rent,
        separateCharges: { ...(parsed.intake?.separateCharges ?? {}) },
      },
      utilities: { ...base.utilities, ...(parsed.utilities ?? {}) },
      party: { ...base.party, ...(parsed.party ?? {}) },
      firstPage: firstPageFor(slug, parsed.firstPage),
      fees: Array.isArray(parsed.fees)
        ? parsed.fees.map((f) => ({ ...emptyFee(f.id ?? newId()), ...f }))
        : [],
    };
  } catch {
    return null;
  }
}

/**
 * Checker state, kept in this browser's localStorage so a landlord can come back
 * to it and so the listing check and first-page draft can reuse the fee list.
 * Nothing here is sent anywhere.
 */
export function useCheckerState(slug: string) {
  const [state, setState] = useState<CheckerState>(() => initialState(slug));
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const saved = load(slug);
    if (saved) setState(saved);
    setLoaded(true);
  }, [slug]);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(storageKey(slug), JSON.stringify(state));
    } catch {
      // private mode or storage full: the tool still works for this visit
    }
  }, [slug, state, loaded]);

  const reset = useCallback(() => {
    try {
      window.localStorage.removeItem(storageKey(slug));
    } catch {
      // ignore
    }
    setState(initialState(slug));
  }, [slug]);

  return { state, setState, loaded, reset };
}
