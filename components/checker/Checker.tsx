'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  assessApplicability,
  chargeGroups,
  contextOf,
  emptyFee,
  evaluateFees,
  groupWording,
  summarize,
  type ChargeGroup,
  type FeeInput,
  type FeeResult,
  type Intake,
} from '@/engine';
import { getRuleset } from '@/rules';
import { track } from '@/lib/analytics';
import { locationFromSearch, prefillFromSearch, prefillPlan } from '@/lib/checkerPrefill';
import type { Location } from '@/engine';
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
  const ctx = useMemo(() => contextOf(intake), [intake]);
  const results = useMemo(() => evaluateFees(fees, ctx, rs), [fees, ctx, rs]);
  const summary = summarize(results);
  // Charges added up against one limit (same application, same month, same lease).
  const groups = useMemo(() => chargeGroups(fees, ctx, rs), [fees, ctx, rs]);
  // Fees still missing a fact the check needs: the ones to point the landlord at next.
  const gaps = fees
    .map((fee, i) => ({ fee, r: results[i]! }))
    .filter(({ fee, r }) => fee.name.trim() && needsFacts(r));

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
  // A fee page's "Check your … fee" link (?fee=<page slug>, lib/checkerPrefill.ts): add that fee once,
  // or reuse an unfinished one with the same name, then drop the parameter so a reload does not add it
  // again. Only what the page settles is pre-selected; not counted as the visitor's first input.
  const [prefillNote, setPrefillNote] = useState<{ fee: string; common: string[] } | null>(null);
  // A local page's link (?loc=<location>): answer "Where is the property?" if it is still open;
  // if the saved answer is another place, offer to switch instead of overwriting it.
  const [placeNote, setPlaceNote] = useState<{ label: string; switchTo: Location | null } | null>(null);
  const prefillRead = useRef(false);
  useEffect(() => {
    if (!loaded || prefillRead.current) return;
    prefillRead.current = true;
    const found = prefillFromSearch(slug, window.location.search);
    const place = locationFromSearch(slug, window.location.search);
    if (!found && !place) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('fee');
    url.searchParams.delete('loc');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    if (place) {
      if (intake.location === null || intake.location === place.location) {
        setState((s) => ({ ...s, intake: { ...s.intake, location: place.location } }));
        setPlaceNote({ label: place.label, switchTo: null });
      } else setPlaceNote({ label: place.label, switchTo: place.location });
    }
    if (!found) return;
    // With an empty list, the fees almost every lease has come too (lib/checkerPrefill.ts COMMON_FEES).
    const plan = prefillPlan(slug, found.slug, fees)!;
    const added = plan.add.map((p) => ({ ...emptyFee(newId()), ...p.patch }));
    // The page's fee: the one reused, or the first added.
    const id = plan.reuse ?? added[0]!.id;
    if (added.length) setState((s) => ({ ...s, fees: [...s.fees, ...added] }));
    setFresh(new Set([id, ...added.map((f) => f.id)]));
    setFolded((s) => {
      const n = new Set(s);
      n.delete(id);
      return n;
    });
    setPrefillNote({ fee: plan.pageFee.label, common: plan.common.map((p) => p.label.toLowerCase()) });
    // Step 2 when the property questions are answered. The new card stays highlighted (fresh) but the
    // page is not scrolled to it: the note above the steps says what was added (see below).
    if (intakeDone) setState((s) => ({ ...s, step: 'fees' }));
  }, [loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  // The note is added after the page has already scrolled to #checker (or after Next.js has), and the
  // browser's scroll anchoring then keeps the step bar where it was, which pushes the note up under the
  // sticky header. Once a note is shown, bring the checker's top (the note) back into view; #checker's
  // scroll-margin keeps it below the header.
  const noteShown = Boolean(placeNote || prefillNote);
  useEffect(() => {
    if (!noteShown) return;
    const raf = window.requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'start' }));
    return () => window.cancelAnimationFrame(raf);
  }, [noteShown]);

  useEffect(() => {
    if (fresh.size === 0) return;
    // As long as the card's highlight runs (globals.css, fee-card-new: 3.5s).
    const t = window.setTimeout(() => setFresh(new Set()), 3500);
    return () => window.clearTimeout(t);
  }, [fresh]);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    top.current?.scrollIntoView({ block: 'start' });
  }, [step]);

  // First answer or fee typed in this visit: counted once, name only.
  const firstInput = useRef(false);
  function noteInput() {
    if (firstInput.current || !loaded) return;
    firstInput.current = true;
    track('checker_first_input');
  }
  function setIntake(patch: Partial<Intake>) {
    noteInput();
    setState((s) => ({ ...s, intake: { ...s.intake, ...patch } }));
  }
  function setSeparate(kind: ChargeGroup, signature: string | null) {
    setState((s) => {
      const next = { ...(s.intake.separateCharges ?? {}) };
      if (signature) next[kind] = signature;
      else delete next[kind];
      return { ...s, intake: { ...s.intake, separateCharges: next } };
    });
  }
  /** Unfold the next fee that is missing a fact and put the cursor in it. */
  function showNextGap() {
    const next = gaps[0];
    if (!next) return;
    setFolded((s) => {
      const n = new Set(s);
      n.delete(next.fee.id);
      return n;
    });
    window.setTimeout(() => {
      const uid = `fee-${next.fee.id}`;
      const card = document.getElementById(uid);
      card?.scrollIntoView({ block: 'center' });
      const flags = next.r.flags;
      const wanted = flags.includes('amount_missing') ? `${uid}-amount` : flags.includes('frequency_missing') ? `${uid}-freq` : `${uid}-purpose`;
      const field = document.getElementById(wanted) ?? card?.querySelector<HTMLElement>('input:not([type=hidden]), select');
      field?.focus({ preventScroll: true });
    }, 0);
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
    noteInput();
    const added = patches.map((patch) => ({ ...emptyFee(newId()), ...patch }));
    setState((s) => ({ ...s, fees: [...s.fees, ...added] }));
    setFresh(new Set(added.map((f) => f.id)));
    if (opts.focus && added[0]) setFocusId(added[0].id);
  }
  function updateFee(id: string, patch: Partial<FeeInput>) {
    noteInput();
    setState((s) => ({ ...s, fees: s.fees.map((f) => (f.id === id ? { ...f, ...patch } : f)) }));
  }
  function removeFee(id: string) {
    setState((s) => ({ ...s, fees: s.fees.filter((f) => f.id !== id) }));
  }

  return (
    <div className="checker" id="checker" ref={top}>
      {placeNote ? (
        <p className="checker-note" role="status">
          <span>
            {placeNote.switchTo ? (
              <>
                Your saved answers put the property somewhere other than <strong>{placeNote.label}</strong>.
              </>
            ) : (
              <>
                <strong>{placeNote.label.charAt(0).toUpperCase() + placeNote.label.slice(1)}</strong> is selected as the
                property’s location.
              </>
            )}
          </span>
          {placeNote.switchTo ? (
            <button
              type="button"
              className="btn small"
              onClick={() => {
                setIntake({ location: placeNote.switchTo! });
                setPlaceNote(null);
              }}
            >
              Switch to {placeNote.label}
            </button>
          ) : null}
          <button type="button" className="btn ghost small" onClick={() => setPlaceNote(null)}>
            Dismiss
          </button>
        </p>
      ) : null}
      {prefillNote ? (
        <p className="checker-note" role="status">
          <span>
            <strong>{prefillNote.fee}</strong> is in your fee list
            {prefillNote.common.length
              ? `, with the fees most leases have: ${prefillNote.common.join(', ').replace(/, ([^,]*)$/, ' and $1')}. Remove any you do not charge.`
              : '.'}{' '}
            {intakeDone
              ? 'Say what each pays for and enter the amounts in step 2.'
              : 'Answer the questions about the property and lease first; then fill in the fees in step 2.'}
          </span>
          <button type="button" className="btn ghost small" onClick={() => setPrefillNote(null)}>
            Dismiss
          </button>
        </p>
      ) : null}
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

          {gaps.length > 0 ? (
            <div className="panel info no-print" role="status" style={{ margin: '0 0 10px' }}>
              <strong>
                {gaps.length === 1 ? '1 fee needs' : `${gaps.length} fees need`} more information before the check can
                finish {gaps.length === 1 ? 'it' : 'them'}
              </strong>
              <div className="btn-row" style={{ marginTop: 6 }}>
                <button type="button" className="btn secondary small" onClick={showNextGap}>
                  Go to {gaps[0]!.fee.name.trim() || 'the next one'}
                </button>
                <span className="hint">You can still see the report now; these show as not checked.</span>
              </div>
            </div>
          ) : null}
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

          {groups.map((g) => {
            const w = groupWording(g, fees, ctx, rs);
            return (
              <div key={g.kind} className={`panel ${g.separate ? 'info' : 'warn'}`} role="status">
                <strong>{g.separate ? `Checked one by one: ${w.headline.toLowerCase()} if charged together` : w.headline}</strong>
                {w.explanation}
                <label className="choice" style={{ marginTop: 8 }}>
                  <input type="checkbox" checked={g.separate} onChange={(e) => setSeparate(g.kind, e.target.checked ? g.signature : null)} />
                  <span>{w.confirmLabel}</span>
                </label>
              </div>
            );
          })}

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

/** A fee the check could not finish because a fact is missing (not one it could not classify by law). */
function needsFacts(r: FeeResult): boolean {
  return (
    r.status === 'unknown' &&
    (r.flags.includes('amount_missing') ||
      r.flags.includes('frequency_missing') ||
      r.flags.includes('local_rent_needed') ||
      r.flags.includes('name_suggests_other_purpose') ||
      r.actions.some((a) => a.startsWith('Pick ')))
  );
}
