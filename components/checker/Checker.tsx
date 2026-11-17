'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  assessApplicability,
  emptyFee,
  evaluateFees,
  summarize,
  type FeeInput,
  type Intake,
} from '@/engine';
import { getRuleset } from '@/rules';
import { track } from '@/lib/analytics';
import { AddFees } from './AddFees';
import { FeeCard } from './FeeCard';
import { IntakeForm } from './IntakeForm';
import { Report } from './Report';
import { newId, useCheckerState, type Step } from './useCheckerState';

const PRESETS: { label: string; patch: Partial<FeeInput> }[] = [
  { label: 'Application fee', patch: { name: 'Application fee', frequency: 'one_time', purpose: 'application' } },
  {
    label: 'Security deposit',
    patch: { name: 'Security deposit', frequency: 'one_time', purpose: 'deposit_movein_late', subPurpose: 'deposit' },
  },
  {
    label: 'Move-in fee',
    patch: { name: 'Move-in fee', frequency: 'one_time', purpose: 'deposit_movein_late', subPurpose: 'move_in' },
  },
  {
    label: 'Late fee',
    patch: { name: 'Late fee', frequency: 'per_occurrence', purpose: 'deposit_movein_late', subPurpose: 'late' },
  },
  { label: 'Pet fee', patch: { name: 'Pet fee', frequency: 'monthly', purpose: 'amenities' } },
  { label: 'Parking', patch: { name: 'Parking', frequency: 'monthly', purpose: 'amenities' } },
  // Ambiguous names: no purpose pre-selected on purpose.
  { label: 'Administrative fee', patch: { name: 'Administrative fee' } },
  { label: 'Lease renewal fee', patch: { name: 'Lease renewal fee' } },
  { label: 'Maintenance fee', patch: { name: 'Maintenance fee' } },
];

const STEPS: { id: Step; label: string }[] = [
  { id: 'intake', label: 'Property and lease' },
  { id: 'fees', label: 'Your fees' },
  { id: 'report', label: 'Fix-it report' },
];

export function Checker({ slug }: { slug: string }) {
  const rs = getRuleset(slug);
  const { state, setState, reset, loaded } = useCheckerState(slug);
  const { intake, fees, step } = state;
  const top = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);

  const applicability = useMemo(() => assessApplicability(intake, rs), [intake, rs]);
  const results = useMemo(
    () => evaluateFees(fees, { location: intake.location, monthlyRent: intake.monthlyRent }, rs),
    [fees, intake.location, intake.monthlyRent, rs],
  );
  const summary = summarize(results);

  const intakeDone = intake.location !== null && intake.leaseTiming !== null;
  const notCovered = applicability.outcome === 'exempt' || applicability.outcome === 'not_yet_covered';

  const [fresh, setFresh] = useState<Set<string>>(new Set());
  // Folded fee cards (this visit only). Fees that already have a purpose start folded when the
  // saved list is loaded, so a returning visitor sees a short list instead of every form again.
  const [folded, setFolded] = useState<Set<string>>(new Set());
  const foldedOnLoad = useRef(false);
  useEffect(() => {
    if (!loaded || foldedOnLoad.current) return;
    foldedOnLoad.current = true;
    setFolded(new Set(fees.filter((f) => f.name.trim() && f.purpose).map((f) => f.id)));
  }, [loaded, fees]);
  const toggleFold = (id: string) =>
    setFolded((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  // "+ Add a blank fee" sits under the list, but the new card shows at the top: take the visitor there.
  const [focusId, setFocusId] = useState<string | null>(null);
  useEffect(() => {
    if (!focusId) return;
    const input = document.getElementById(`fee-${focusId}-name`);
    if (input) {
      input.scrollIntoView({ block: 'center' });
      input.focus({ preventScroll: true });
    }
    setFocusId(null);
  }, [focusId]);
  useEffect(() => {
    if (fresh.size === 0) return;
    const t = window.setTimeout(() => setFresh(new Set()), 2000);
    return () => window.clearTimeout(t);
  }, [fresh]);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    top.current?.scrollIntoView({ block: 'start' });
  }, [step]);

  function setIntake(patch: Partial<Intake>) {
    setState((s) => ({ ...s, intake: { ...s.intake, ...patch } }));
  }
  function go(next: Step) {
    if (next === 'fees' && step === 'intake') track('check_started');
    if (next === 'report') track('report_generated');
    setState((s) => ({ ...s, step: next, checkAnyway: s.checkAnyway || (next !== 'intake' && notCovered) }));
  }
  /**
   * Fees are stored in the order they were added (newest last): the report, the documents, the
   * portfolio and the CSV all use that order. Only the cards on this step are shown newest first,
   * so a fee added from the box above lands right under it. New cards are highlighted for a moment.
   */
  function addFees(patches: Partial<FeeInput>[], opts: { focus?: boolean } = {}) {
    const added = patches.map((patch) => ({ ...emptyFee(newId()), ...patch }));
    setState((s) => ({ ...s, fees: [...s.fees, ...added] }));
    setFresh(new Set(added.map((f) => f.id)));
    if (opts.focus && added[0]) setFocusId(added[0].id);
  }
  function updateFee(id: string, patch: Partial<FeeInput>) {
    setState((s) => ({ ...s, fees: s.fees.map((f) => (f.id === id ? { ...f, ...patch } : f)) }));
  }
  function removeFee(id: string) {
    setState((s) => ({ ...s, fees: s.fees.filter((f) => f.id !== id) }));
  }

  return (
    <div className="checker" id="checker" ref={top}>
      <ol className="stepper" aria-label="Steps">
        {STEPS.map((s, i) => {
          const disabled =
            (s.id === 'fees' && !intakeDone) || (s.id === 'report' && (!intakeDone || fees.length === 0));
          return (
            <li key={s.id}>
              <button
                type="button"
                aria-current={step === s.id ? 'step' : undefined}
                disabled={disabled}
                onClick={() => go(s.id)}
              >
                <span className="n">{i + 1}</span>
                {s.label}
              </button>
            </li>
          );
        })}
      </ol>

      {step === 'intake' ? (
        <div className="card">
          <h2>First, the property and the lease</h2>
          <p className="muted">
            Three questions decide whether the law applies at all. Leave a yes/no blank if you are
            not sure.
          </p>

          <IntakeForm rs={rs} intake={intake} onChange={setIntake} />

          {intakeDone && notCovered ? (
            <div className="panel info" role="status">
              <strong>{applicability.headline}</strong>
              {applicability.body.map((b) => (
                <p key={b}>{b}</p>
              ))}
              <ul className="small">
                {applicability.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
              <div className="basis">
                {applicability.citations.map((c) => (
                  <span className="cite" key={c}>
                    {c}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          <div className="btn-row">
            <button type="button" className="btn" disabled={!intakeDone} onClick={() => go('fees')}>
              {intakeDone && notCovered ? 'Check my fees anyway' : 'Continue to your fees'}
            </button>
            {!intakeDone ? <span className="hint">Choose a location and a lease date to continue.</span> : null}
          </div>
        </div>
      ) : null}

      {step === 'fees' ? (
        <div>
          <AddFees presets={PRESETS} onAdd={addFees} />

          {fees.length > 1 ? (
            <p className="hint" style={{ margin: '0 0 10px' }}>
              Newest first. The report lists your fees in the order you added them.
            </p>
          ) : null}
          {fees
            .map((fee, i) => ({ fee, i }))
            .reverse()
            .map(({ fee, i }) => (
              <FeeCard
                key={fee.id}
                fee={fee}
                index={i}
                rs={rs}
                result={results[i]!}
                isNew={fresh.has(fee.id)}
                collapsed={folded.has(fee.id)}
                onToggleCollapse={() => toggleFold(fee.id)}
                onChange={(patch) => updateFee(fee.id, patch)}
                onRemove={() => removeFee(fee.id)}
              />
            ))}

          {fees.length > 0 ? (
            <div className="btn-row" style={{ margin: '4px 0 6px' }}>
              <button type="button" className="btn secondary" onClick={() => addFees([{}], { focus: true })}>
                + Add a blank fee
              </button>
            </div>
          ) : null}

          <div className="card" style={{ marginTop: 16 }}>
            <div className="btn-row">
              <button type="button" className="btn" disabled={fees.length === 0} onClick={() => go('report')}>
                See my fix-it report
              </button>
              <button type="button" className="btn ghost" onClick={() => go('intake')}>
                Back
              </button>
              <span className="hint" aria-live="polite">
                {fees.length === 0 ? 'Add at least one fee.' : summary.headline}
              </span>
            </div>
          </div>
        </div>
      ) : null}

      {step === 'report' ? (
        <Report
          slug={slug}
          intake={intake}
          applicability={applicability}
          fees={fees}
          results={results}
          rs={rs}
          onEdit={() => go('fees')}
          onReset={reset}
        />
      ) : null}

      <p className="small muted no-print" style={{ marginTop: 14 }}>
        Your fee list and any text you paste are processed in your browser by default and are not
        uploaded. The list is saved in this browser so you can come back to it;{' '}
        <button
          type="button"
          className="btn ghost small"
          style={{ padding: '0 4px', textDecoration: 'underline' }}
          onClick={() => {
            if (window.confirm('Clear your answers and fee list from this browser?')) reset();
          }}
        >
          clear it
        </button>
        any time.
      </p>
    </div>
  );
}
