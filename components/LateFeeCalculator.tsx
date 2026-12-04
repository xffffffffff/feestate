'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { lastDayWithin, lateChargesTotal, lateFeeLimit, lateFormulaText, money, round2, type LateCharges } from '@/engine';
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
  // A percentage needs the rent; flat and daily charges add up without it.
  const rentKnown = rent !== null && rent > 0;
  const total = entered && (rentKnown || !charges.percent) ? lateChargesTotal(charges, rent ?? 0) : null;

  if (!where) return <p className="calc-empty">Choose where the property is and enter the monthly rent.</p>;

  // No local limit to compare with: the total of the late charges is the result.
  if (!place || coverage === 'excluded' || coverage === 'own_ordinance') {
    const headline = !place ? 'No local late fee limit is worked out here' : `The ${place.shortName} limit is not applied`;
    const note = !place ? elsewhere : coverage === 'excluded' ? place.excluded.note : place.ownOrdinance!.note;
    return (
      <>
        {total !== null ? (
          <>
            <p className="calc-label">Your late charges on one month’s rent{rentKnown ? ` at ${money(rent!)} rent` : ''}</p>
            <p className="calc-figure">{money(total)}</p>
            <Parts charges={charges} rent={rent} />
          </>
        ) : null}
        <div className={total !== null ? 'calc-note' : undefined}>
          <p className="calc-headline">{headline}</p>
          <p>{note}</p>
        </div>
        {total === null ? (
          <p className="small muted">
            {entered ? 'Enter the monthly rent to work out the percentage.' : 'Add your late charges to add them up.'}
          </p>
        ) : null}
      </>
    );
  }
  if (!rentKnown) {
    return (
      <>
        <p className="calc-headline">Enter the monthly rent to work out the {place.shortName} limit</p>
        <p>
          Under the {place.shortName}, a late fee may not be more than {lateFormulaText(place, money)}. <span className="cite">{place.source}</span>
        </p>
      </>
    );
  }

  const limit = lateFeeLimit(place, rent!);
  const over = total !== null && total > limit;
  const days = total !== null ? lastDayWithin(charges, rent!, limit) : null;
  const limitLabel = `Highest late fee per month at ${money(rent!)} rent`;
  return (
    <>
      {total !== null ? (
        <div className="calc-pair">
          <div>
            <p className="calc-label">{limitLabel}</p>
            <p className="calc-figure">{money(limit)}</p>
          </div>
          <div>
            <p className="calc-label">Your late charges on one month’s rent</p>
            <p className={`calc-figure ${over ? 'over' : 'within'}`}>{money(total)}</p>
          </div>
        </div>
      ) : (
        <>
          <p className="calc-label">{limitLabel}</p>
          <p className="calc-figure">{money(limit)}</p>
        </>
      )}
      <p className="small">
        {coverage === 'unsure' ? 'Worked out as if the ordinance covers this unit. ' : null}
        {capitalize(lateFormulaText(place, money))}, for all late charges on one month’s rent together.{' '}
        <span className="cite">{place.source}</span>
      </p>
      {total !== null ? (
        <div className={`panel ${over ? 'danger' : 'info'} calc-verdict`}>
          <strong>
            <span className={`badge ${over ? 'conditional' : 'clear'}`}>{over ? 'Over a limit' : 'No issue in this check'}</span>{' '}
            {over ? `Above the ${place.shortName} late fee limit` : `Within the ${place.shortName} late fee limit`}
          </strong>
          <Parts charges={charges} rent={rent} />
          {over ? (
            <p>
              Late charges of {money(total)} are {money(round2(total - limit))} over. Reduce them to {money(limit)} or less.
            </p>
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

/** How the total is made up: "$20.00 flat + 10% of $2,323.00 ($232.30) + $22.00 a day × 30 days ($660.00)". */
function Parts({ charges, rent }: { charges: LateCharges; rent: number | null }) {
  const parts: string[] = [];
  if (charges.flat) parts.push(`${money(charges.flat)} flat`);
  if (charges.percent && rent) parts.push(`${charges.percent}% of ${money(rent)} (${money(round2((charges.percent * rent) / 100))})`);
  if (charges.daily) {
    const n = charges.days ?? 0;
    parts.push(`${money(charges.daily)} a day × ${n} day${n === 1 ? '' : 's'} (${money(round2(charges.daily * n))})`);
  }
  // A flat fee alone needs no working.
  if (parts.length === 1 && charges.flat) return null;
  return <p className="small calc-breakdown">{parts.join(' + ')}</p>;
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
