'use client';

import {
  frequencyLabel,
  matchName,
  money,
  renamePatch,
  resolveOutcome,
  STATUS_SHORT,
  suggestedPurposes,
  type FeeInput,
  type FeeResult,
  type Frequency,
  type ReportPolicy,
  type Ruleset,
} from '@/engine';
import { MoneyInput, StatusBadge, YesNo, TickIcon } from '@/components/ui/bits';

const REPORT_POLICIES: { value: ReportPolicy; label: string }[] = [
  { value: 'exempt', label: 'No — they are not charged it' },
  { value: 'charged', label: 'Yes — every applicant pays it' },
  { value: 'unsure', label: 'Not settled yet, or not sure whether a report qualifies' },
];

const FREQUENCIES: { value: Frequency; label: string }[] = [
  { value: 'one_time', label: 'One-time' },
  { value: 'monthly', label: 'Every month' },
  { value: 'annual', label: 'Every year' },
  { value: 'per_occurrence', label: 'Each time it applies' },
];

export function FeeCard({
  fee,
  result,
  index,
  rs,
  onChange,
  onRemove,
  isNew = false,
  collapsed = false,
  onToggleCollapse,
}: {
  fee: FeeInput;
  result: FeeResult;
  index: number;
  rs: Ruleset;
  onChange: (patch: Partial<FeeInput>) => void;
  onRemove: () => void;
  /** Just added: highlighted for a moment. */
  isNew?: boolean;
  /** Folded to a one-line summary. Only where the caller can fold cards (onToggleCollapse). */
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}) {
  const uid = `fee-${fee.id}`;
  const purpose = rs.purposes.find((p) => p.id === fee.purpose) ?? null;
  const { outcome } = resolveOutcome(fee, rs);
  const cap = rs.meta.applicationFeeCap;

  const hints = matchName(fee.name, rs);
  const suggestions = suggestedPurposes(fee.name, rs)
    .map((id) => rs.purposes.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  const showNameHint = !fee.purpose && hints.length > 0;

  const showAppEvidence =
    outcome?.type === 'application_fee_cap' && fee.amount !== null && fee.amount > cap;
  const showReportQuestion = outcome?.type === 'application_fee_cap';
  const showDisclosure = outcome?.type === 'disclosure';
  const showTrigger = showDisclosure && fee.optional !== true && fee.frequency === 'per_occurrence';
  const showMismatch =
    result.flags.includes('name_suggests_other_purpose') || fee.confirmedNotWhatNameSuggests;

  return (
    <article id={uid} className={`fee-card${isNew ? ' is-new' : ''}${collapsed ? ' is-collapsed' : ''}`} aria-label={`Fee ${index + 1}`}>
      <header>
        <span className="title">{fee.name.trim() || `Fee ${index + 1}`}</span>
        {isNew ? (
          <span className="new-tag">
            <TickIcon />
            Just added
          </span>
        ) : null}
        {collapsed ? (
          <span className="fee-summary">
            {[money(fee.amount), fee.frequency ? frequencyLabel(fee.frequency) : null, purpose?.label.replace(/\s*\(.*\)\s*$/, '')]
              .filter(Boolean)
              .join(' · ')}
          </span>
        ) : null}
        <span className="spacer" />
        <StatusBadge status={result.status} label={STATUS_SHORT[result.status]} />
        {onToggleCollapse ? (
          <button
            type="button"
            className="btn ghost small"
            aria-expanded={!collapsed}
            aria-controls={`${uid}-body`}
            onClick={onToggleCollapse}
          >
            {collapsed ? 'Edit' : 'Fold'}
          </button>
        ) : null}
        <button type="button" className="btn ghost small" onClick={onRemove} aria-label={`Remove fee ${index + 1}`}>
          Remove
        </button>
      </header>

      <div className="body" id={`${uid}-body`} hidden={collapsed}>
        <div className="grid-3">
          <div className="field">
            <label htmlFor={`${uid}-name`}>Fee name, as written in your lease</label>
            <input
              id={`${uid}-name`}
              type="text"
              autoComplete="off"
              placeholder="e.g. Administrative fee"
              value={fee.name}
              onChange={(e) => onChange(renamePatch(fee, e.target.value))}
            />
          </div>
          <div className="field">
            <label htmlFor={`${uid}-amount`}>Amount</label>
            <MoneyInput id={`${uid}-amount`} value={fee.amount} onChange={(amount) => onChange({ amount })} />
          </div>
          <div className="field">
            <label htmlFor={`${uid}-freq`}>How often</label>
            <select
              id={`${uid}-freq`}
              value={fee.frequency ?? ''}
              onChange={(e) => onChange({ frequency: (e.target.value || null) as Frequency | null })}
            >
              <option value="">Choose…</option>
              {FREQUENCIES.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor={`${uid}-purpose`}>What does this fee pay for?</label>
          <select
            id={`${uid}-purpose`}
            value={fee.purpose ?? ''}
            onChange={(e) =>
              onChange({
                purpose: e.target.value || null,
                subPurpose: null,
                confirmedNotWhatNameSuggests: false,
              })
            }
          >
            <option value="">Choose…</option>
            {rs.purposes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <p className="hint">The law looks at what a fee covers, not what it is called.</p>
          {showNameHint ? (
            <div className="name-hint" role="note">
              <span>{hints[0]!.prompt}</span>
              {suggestions.slice(0, 2).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="btn secondary small"
                  onClick={() => onChange({ purpose: p.id, subPurpose: null })}
                >
                  {p.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {purpose && (purpose.options.length > 0 || showDisclosure) ? (
          <div className="followup">
            {purpose.options.length > 0 ? (
              <fieldset>
                <legend className="legend">{purpose.question}</legend>
                <div className="choices">
                  {purpose.options.map((o) => (
                    <label className="choice" key={o.id}>
                      <input
                        type="radio"
                        name={`${uid}-sub`}
                        checked={fee.subPurpose === o.id}
                        onChange={() => onChange({ subPurpose: o.id, confirmedNotWhatNameSuggests: false })}
                      />
                      <span>{o.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : null}

            {showReportQuestion ? (
              <fieldset>
                <legend className="legend">
                  If an applicant gives you a reusable tenant screening report that meets 765 ILCS
                  705/30, do they pay this fee?
                </legend>
                <div className="choices">
                  {REPORT_POLICIES.map((o) => (
                    <label className="choice" key={o.value}>
                      <input
                        type="radio"
                        name={`${uid}-report`}
                        checked={fee.reportPolicy === o.value}
                        onChange={() => onChange({ reportPolicy: o.value })}
                      />
                      <span>{o.label}</span>
                    </label>
                  ))}
                </div>
                <p className="hint">
                  Section 30 bars a fee to access such a report and an application screening fee for
                  that applicant, whatever the amount.
                </p>
              </fieldset>
            ) : null}

            {showAppEvidence ? (
              <>
                <p className="hint">
                  Over ${cap}. An application fee can exceed ${cap} only for a third-party background
                  check, and only when all three conditions below are met.
                </p>
                <div className="field" style={{ maxWidth: 320 }}>
                  <label htmlFor={`${uid}-cost`}>What did the third-party screening service actually cost?</label>
                  <MoneyInput
                    id={`${uid}-cost`}
                    value={fee.thirdPartyActualCost}
                    onChange={(thirdPartyActualCost) => onChange({ thirdPartyActualCost })}
                    placeholder="From the provider's receipt"
                  />
                </div>
                <YesNo
                  name={`${uid}-upfront`}
                  legend="Do you pay the screening provider up front, before billing the applicant?"
                  value={fee.landlordPaidUpfront}
                  onChange={(landlordPaidUpfront) => onChange({ landlordPaidUpfront })}
                />
                <YesNo
                  name={`${uid}-billed`}
                  legend={`Do you bill the applicant within ${rs.meta.billingWindowDays} days and include the provider's receipt?`}
                  value={fee.billedWithin14DaysWithReceipt}
                  onChange={(billedWithin14DaysWithReceipt) => onChange({ billedWithin14DaysWithReceipt })}
                />
              </>
            ) : null}

            {showDisclosure ? (
              <>
                <YesNo
                  name={`${uid}-optional`}
                  legend="Is this fee optional?"
                  hint="Optional means a tenant can decline it and still rent the unit on the same terms."
                  value={fee.optional}
                  onChange={(optional) => onChange({ optional })}
                />
                {fee.optional !== true ? (
                  <>
                    <YesNo
                      name={`${uid}-firstpage`}
                      legend="Is it stated on the first page of the lease?"
                      value={fee.onFirstPage}
                      onChange={(onFirstPage) => onChange({ onFirstPage })}
                    />
                    <YesNo
                      name={`${uid}-listing`}
                      legend="Is it disclosed in the listing, or on a page the listing links to?"
                      value={fee.inListing}
                      onChange={(inListing) => onChange({ inListing })}
                    />
                    {showTrigger ? (
                      <div className="field">
                        <label htmlFor={`${uid}-trigger`}>When does it apply?</label>
                        <input
                          id={`${uid}-trigger`}
                          type="text"
                          autoComplete="off"
                          maxLength={200}
                          placeholder="e.g. rent still unpaid after the 5th of the month"
                          value={fee.trigger}
                          onChange={(e) => onChange({ trigger: e.target.value })}
                        />
                        <p className="hint">The event that triggers it. It is listed with the fee on the fee page.</p>
                      </div>
                    ) : null}
                  </>
                ) : null}
              </>
            ) : null}
          </div>
        ) : null}

        {showMismatch ? (
          <label className="choice">
            <input
              type="checkbox"
              checked={fee.confirmedNotWhatNameSuggests}
              onChange={(e) => onChange({ confirmedNotWhatNameSuggests: e.target.checked })}
            />
            <span>
              I confirm this fee does not pay for what its name suggests. (If it does, change the
              purpose above instead.)
            </span>
          </label>
        ) : null}

        <p className="mini-result">
          <strong>{result.headline}.</strong> {result.status === 'unknown' ? result.explanation : null}
          {result.status === 'clear' ? 'Based on your answers; the provisions checked are listed in the report.' : null}
        </p>
        {onToggleCollapse && fee.purpose ? (
          <div className="btn-row">
            <button type="button" className="btn secondary small" onClick={onToggleCollapse}>
              Done with this fee
            </button>
          </div>
        ) : null}
      </div>
    </article>
  );
}
