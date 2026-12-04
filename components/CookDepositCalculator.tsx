'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { depositInstallments, depositLimit, money } from '@/engine';
import { Choices, MoneyInput } from '@/components/ui/bits';
import { checkerLink } from '@/lib/checkerPrefill';

/**
 * The suburban Cook County deposit calculator (/il/cook-county-security-deposit/). The cap, the
 * installment rule and every sentence about the law come in from the page, which reads
 * rules/il/local.json; the arithmetic is engine/localLimits.ts, the same as the checker's.
 * Nothing typed here is stored or sent anywhere, analytics included.
 */
type Coverage = 'unsure' | 'covered' | 'excluded' | 'own_ordinance';

export function CookDepositCalculator({
  months,
  source,
  installments,
  installmentRule,
  excluded,
  ownOrdinance,
  checked,
  checkerFee,
}: {
  months: number;
  source: string;
  /** The most installments the tenant may choose for the part above one month's rent. */
  installments: number;
  /** The ordinance's installment rule, as the rules data words it. */
  installmentRule: string;
  excluded: { label: string; note: string };
  ownOrdinance: { label: string; note: string };
  /** Long date the local rules were last checked. */
  checked: string;
  /** CHECKER_PREFILL slug for the "check it with your other fees" link. */
  checkerFee: string;
}) {
  const id = useId();
  const [coverage, setCoverage] = useState<Coverage>('unsure');
  const [rent, setRent] = useState<number | null>(null);
  const [deposit, setDeposit] = useState<number | null>(null);

  return (
    <div className="calc card no-print">
      <div className="calc-inputs">
        <Choices<Coverage>
          name={`${id}-coverage`}
          legend="Does the Cook County RTLO cover this unit?"
          value={coverage}
          onChange={setCoverage}
          options={[
            { value: 'unsure', label: 'Not sure — work it out as if it does (the cautious course)' },
            { value: 'covered', label: 'Yes, it covers this unit' },
            { value: 'excluded', label: excluded.label },
            { value: 'own_ordinance', label: ownOrdinance.label },
          ]}
        />
        <div className="field calc-field">
          <label htmlFor={`${id}-rent`}>Monthly rent</label>
          <MoneyInput id={`${id}-rent`} value={rent} onChange={setRent} />
        </div>
        <div className="field calc-field">
          <label htmlFor={`${id}-deposit`}>Deposits held under the lease</label>
          <MoneyInput id={`${id}-deposit`} value={deposit} onChange={setDeposit} />
          <p className="hint">All of them together, whatever each is called: a pet deposit counts too. Optional.</p>
        </div>
      </div>

      <div className="calc-result" aria-live="polite">
        <Result
          coverage={coverage}
          rent={rent}
          deposit={deposit}
          months={months}
          source={source}
          installments={installments}
          installmentRule={installmentRule}
          excluded={excluded.note}
          ownOrdinance={ownOrdinance.note}
          checked={checked}
        />
        <p className="calc-next">
          <Link className="btn secondary small" href={checkerLink('il', { fee: checkerFee, loc: 'cook' })}>
            Check it with your other fees
          </Link>
          <span className="small muted">Opens the free fee checker with a security deposit added. Nothing you type here is saved.</span>
        </p>
      </div>
    </div>
  );
}

function Result({
  coverage,
  rent,
  deposit,
  months,
  source,
  installments,
  installmentRule,
  excluded,
  ownOrdinance,
  checked,
}: {
  coverage: Coverage;
  rent: number | null;
  deposit: number | null;
  months: number;
  source: string;
  installments: number;
  installmentRule: string;
  excluded: string;
  ownOrdinance: string;
  checked: string;
}) {
  if (coverage === 'excluded' || coverage === 'own_ordinance') {
    return (
      <>
        <p className="calc-headline">The Cook County RTLO deposit cap is not applied</p>
        <p>{coverage === 'excluded' ? excluded : ownOrdinance}</p>
      </>
    );
  }
  if (rent === null || rent <= 0) {
    return (
      <>
        <p className="calc-headline">Enter the monthly rent to work out the deposit cap</p>
        <p>
          A security deposit may not be more than {months} times the monthly rent, whatever it is called.{' '}
          <span className="cite">{source}</span>
        </p>
      </>
    );
  }
  const cap = depositLimit({ months }, rent);
  const over = deposit !== null && deposit > cap;
  const split = deposit !== null && !over ? depositInstallments(deposit, rent, installments) : null;
  return (
    <>
      <p className="calc-label">Highest deposit at {money(rent)} rent</p>
      <p className="calc-figure">{money(cap)}</p>
      <p className="small">
        {coverage === 'unsure' ? 'Worked out as if the ordinance covers this unit. ' : null}
        {months} times the monthly rent, for all deposits under the lease together. <span className="cite">{source}</span>
      </p>
      {deposit !== null ? (
        <div className={`panel ${over ? 'danger' : 'info'} calc-verdict`}>
          <strong>
            <span className={`badge ${over ? 'conditional' : 'clear'}`}>{over ? 'Over a limit' : 'No issue in this check'}</span>{' '}
            {over ? 'Above the Cook County RTLO deposit limit' : 'Within the Cook County RTLO deposit limit'}
          </strong>
          {over ? (
            <p>
              Deposits of {money(deposit)} are {money(Math.round((deposit - cap) * 100) / 100)} over. Reduce them to {money(cap)} or less.
            </p>
          ) : (
            <p className="small">
              Based on your answers, this check found no issue under the provision listed above. It checks only the
              amount of the deposits against {source}; local rules last checked on {checked}. The result depends on your
              answers being accurate and complete, and it does not mean the lease as a whole complies with the law.
            </p>
          )}
        </div>
      ) : (
        <p className="small muted">Add the deposits to compare them with the cap and see the installments.</p>
      )}
      {split ? (
        <div className="calc-split">
          <p className="calc-label">Above one month’s rent: {money(split.above)}</p>
          <p>
            In {installments} equal installments: {split.exact ? '' : 'about '}
            <strong>{money(split.each)}</strong> each.
          </p>
          <p className="small">{installmentRule}</p>
        </div>
      ) : deposit !== null && !over ? (
        <p className="small">Nothing is above one month’s rent, so there is nothing to pay in installments.</p>
      ) : null}
    </>
  );
}
