'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { lastDayWithin, lateChargesTotal, lateFeeLimit, lateFormulaText, money, type LateCharges } from '@/engine';
import { Choices, MoneyInput } from '@/components/ui/bits';
import { checkerLink } from '@/lib/checkerPrefill';

/**
 * The late fee calculator (/il/late-fee-calculator/). Every number and sentence about the law comes in
 * from the page, which reads rules/il/local.json; the arithmetic is engine/localLimits.ts, the same as
 * the checker's. Nothing typed here is stored or sent anywhere, analytics included.
 */
export interface LateCalcPlace {
  location: 'chicago' | 'cook';
  /** As the checker's location question says it. */
  label: string;
  shortName: string;
  source: string;
  base: number;
  threshold: number;
  rate: number;
  /** The checker's answers to "Does … cover this unit?" that switch the limit off, with what it then says. */
  excluded: { label: string; note: string };
  ownOrdinance: { label: string; note: string } | null;
  /** The page about this ordinance. */
  page: string;
}

type Where = 'chicago' | 'cook' | 'other_il';
type Coverage = 'unsure' | 'covered' | 'excluded' | 'own_ordinance';

export function LateFeeCalculator({
  places,
  checked,
  checkerFee,
  elsewhere,
}: {
  places: LateCalcPlace[];
  /** Long date the local rules were last checked. */
  checked: string;
  /** CHECKER_PREFILL slug for the "check it with your other fees" link. */
  checkerFee: string;
  /** What the page says outside Chicago and suburban Cook County. */
  elsewhere: string;
}) {
  const id = useId();
  const [where, setWhere] = useState<Where | null>(null);
  const [coverage, setCoverage] = useState<Coverage>('unsure');
  const [rent, setRent] = useState<number | null>(null);
  const [charges, setCharges] = useState<LateCharges>({ flat: null, percent: null, daily: null, days: null });
  const place = places.find((p) => p.location === where) ?? null;
  const set = (patch: Partial<LateCharges>) => setCharges((c) => ({ ...c, ...patch }));

  return (
    <div className="calc card no-print">
      <div className="calc-inputs">
        <Choices<Where>
          name={`${id}-where`}
          legend="Where is the property?"
          value={where}
          onChange={(w) => {
            setWhere(w);
            setCoverage('unsure');
          }}
          options={[...places.map((p) => ({ value: p.location as Where, label: p.label })), { value: 'other_il', label: 'Elsewhere in Illinois' }]}
        />
        {place ? (
          <Choices<Coverage>
            name={`${id}-coverage`}
            legend={`Does the ${place.shortName} cover this unit?`}
            value={coverage}
            onChange={setCoverage}
            options={[
              { value: 'unsure', label: 'Not sure — work it out as if it does (the cautious course)' },
              { value: 'covered', label: 'Yes, it covers this unit' },
              { value: 'excluded', label: place.excluded.label },
              ...(place.ownOrdinance ? [{ value: 'own_ordinance' as const, label: place.ownOrdinance.label }] : []),
            ]}
          />
        ) : null}
        <div className="field calc-field">
          <label htmlFor={`${id}-rent`}>Monthly rent</label>
          <MoneyInput id={`${id}-rent`} value={rent} onChange={setRent} />
        </div>
        <fieldset className="calc-charges">
          <legend className="legend">Late charges on one month’s rent</legend>
          <p className="hint">Fill in the ones your lease uses; leave the rest blank.</p>
          <div className="calc-grid">
            <div className="field">
              <label htmlFor={`${id}-flat`}>Flat late fee</label>
              <MoneyInput id={`${id}-flat`} value={charges.flat} onChange={(flat) => set({ flat })} />
            </div>
            <div className="field">
              <label htmlFor={`${id}-percent`}>Percent of the rent</label>
              <NumberInput id={`${id}-percent`} value={charges.percent} step="0.1" suffix="%" onChange={(percent) => set({ percent })} />
            </div>
            <div className="field">
              <label htmlFor={`${id}-daily`}>Daily charge</label>
              <MoneyInput id={`${id}-daily`} value={charges.daily} onChange={(daily) => set({ daily })} />
            </div>
            <div className="field">
              <label htmlFor={`${id}-days`}>Days it runs</label>
              <NumberInput id={`${id}-days`} value={charges.days} step="1" suffix="days" onChange={(days) => set({ days: days === null ? null : Math.floor(days) })} />
            </div>
          </div>
        </fieldset>
      </div>

      <div className="calc-result" aria-live="polite">
        <Result where={where} place={place} coverage={coverage} rent={rent} charges={charges} checked={checked} elsewhere={elsewhere} />
        {where ? (
          <p className="calc-next">
            <Link className="btn secondary small" href={checkerLink('il', { fee: checkerFee, loc: where === 'other_il' ? undefined : where })}>
              Check it with your other fees
            </Link>
            <span className="small muted">Opens the free fee checker with a late fee added. Nothing you type here is saved.</span>
          </p>
        ) : null}
      </div>
    </div>
  );
}

function Result({
  where,
  place,
  coverage,
  rent,
  charges,
  checked,
  elsewhere,
}: {
  where: Where | null;
  place: LateCalcPlace | null;
  coverage: Coverage;
  rent: number | null;
  charges: LateCharges;
  checked: string;
  elsewhere: string;
}) {
  const entered = [charges.flat, charges.percent, charges.daily].some((v) => v !== null && v > 0);
  const total = rent !== null ? lateChargesTotal(charges, rent) : null;
  const breakdown = rent !== null && entered ? <Breakdown charges={charges} rent={rent} total={total!} /> : null;

  if (!where) return <p className="calc-empty">Choose where the property is and enter the monthly rent.</p>;

  if (!place) {
    return (
      <>
        <p className="calc-headline">No local late fee limit is worked out here</p>
        <p>{elsewhere}</p>
        {breakdown}
      </>
    );
  }
  if (coverage === 'excluded' || coverage === 'own_ordinance') {
    const note = coverage === 'excluded' ? place.excluded.note : place.ownOrdinance!.note;
    return (
      <>
        <p className="calc-headline">The {place.shortName} limit is not applied</p>
        <p>{note}</p>
        {breakdown}
      </>
    );
  }
  if (rent === null || rent <= 0) {
    return (
      <>
        <p className="calc-headline">Enter the monthly rent to work out the {place.shortName} limit</p>
        <p>
          Under the {place.shortName}, a late fee may not be more than {lateFormulaText(place, money)}. <span className="cite">{place.source}</span>
        </p>
      </>
    );
  }

  const limit = lateFeeLimit(place, rent);
  const over = entered && total! > limit;
  const days = entered ? lastDayWithin(charges, rent, limit) : null;
  return (
    <>
      <p className="calc-label">Highest late fee per month at {money(rent)} rent</p>
      <p className="calc-figure">{money(limit)}</p>
      <p className="small">
        {coverage === 'unsure' ? 'Worked out as if the ordinance covers this unit. ' : null}
        {capitalize(lateFormulaText(place, money))}, for all late charges on one month’s rent together.{' '}
        <span className="cite">{place.source}</span>
      </p>
      {entered ? (
        <div className={`panel ${over ? 'danger' : 'info'} calc-verdict`}>
          <strong>
            <span className={`badge ${over ? 'conditional' : 'clear'}`}>{over ? 'Over a limit' : 'No issue in this check'}</span>{' '}
            {over ? `Above the ${place.shortName} late fee limit` : `Within the ${place.shortName} late fee limit`}
          </strong>
          {breakdown}
          {over ? (
            <p>Reduce the late charges on one month’s rent to {money(limit)} or less.</p>
          ) : (
            <p className="small">
              Based on your answers, this check found no issue under the provision listed above. It checks only the
              amount of the late charges on one month’s rent against {place.source}; local rules last checked on {checked}.
              The result depends on your answers being accurate and complete, and it does not mean the lease as a whole
              complies with the law.
            </p>
          )}
          {days !== null ? (
            <p className="small">
              {days === 0
                ? 'With the daily charge, even one day takes the total over the limit.'
                : `With these charges, the daily charge keeps the total within ${money(limit)} for ${days} day${days === 1 ? '' : 's'}.`}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="small muted">Add your late charges to compare them with the limit.</p>
      )}
      <p className="small">
        Who is outside the ordinance, and what happens when a lease goes over the limit:{' '}
        <Link href={place.page}>the {place.shortName} page</Link>.
      </p>
    </>
  );
}

function Breakdown({ charges, rent, total }: { charges: LateCharges; rent: number; total: number }) {
  const parts: string[] = [];
  if (charges.flat) parts.push(`${money(charges.flat)} flat`);
  if (charges.percent) parts.push(`${charges.percent}% of ${money(rent)} (${money(Math.round(charges.percent * rent) / 100)})`);
  if (charges.daily) parts.push(`${money(charges.daily)} a day × ${charges.days ?? 0} (${money(Math.round(charges.daily * (charges.days ?? 0) * 100) / 100)})`);
  return (
    <p className="calc-breakdown">
      Your late charges on one month’s rent: {parts.join(' + ')} = <strong>{money(total)}</strong>
    </p>
  );
}

function NumberInput({
  id,
  value,
  step,
  suffix,
  onChange,
}: {
  id: string;
  value: number | null;
  step: string;
  suffix: string;
  onChange: (v: number | null) => void;
}) {
  return (
    <div className="unit-input" data-unit={suffix}>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={0}
        step={step}
        placeholder="0"
        value={value ?? ''}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === '') return onChange(null);
          const n = Number(raw);
          onChange(Number.isFinite(n) && n >= 0 ? n : null);
        }}
      />
    </div>
  );
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
