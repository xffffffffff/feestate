import Link from 'next/link';
import { assessApplicability, emptyFee, evaluateFees, money, type FeeInput, type Frequency, type Location } from '@/engine';
import { STATUS_LABEL } from '@/engine/format';
import { ilRuleset as rs } from '@/rules/il';
import type { ContentPage } from '../types';
import { Cite } from './pages-law';

// Fixed, fictional inputs run through the real engine at build time, so the example cannot drift
// from what the checker says.

function fee(
  id: string,
  name: string,
  amount: number,
  frequency: Frequency,
  purpose: string,
  subPurpose: string | null,
  answers: Partial<FeeInput> = {},
): FeeInput {
  return { ...emptyFee(id), name, amount, frequency, purpose, subPurpose, optional: false, ...answers };
}

interface Scenario {
  id: string;
  title: string;
  about: string;
  location: Location;
  rent: number;
  fees: FeeInput[];
}

const SCENARIOS: Scenario[] = [
  {
    id: 'illinois',
    title: 'Example 1: a rental elsewhere in Illinois',
    about: 'A landlord who does not live in the building, outside Chicago and Cook County, at $1,500 a month.',
    location: 'other_il',
    rent: 1500,
    fees: [
      fee('app', 'Application fee', 45, 'one_time', 'application', 'app_fee', { reportPolicy: 'exempt' }),
      fee('renewal', 'Lease renewal fee', 150, 'one_time', 'renewal', 'renewal'),
      fee('trip', 'Maintenance trip charge', 40, 'per_occurrence', 'maintenance', 'travel', { trigger: 'a maintenance visit' }),
      fee('pet', 'Pet fee', 35, 'monthly', 'amenities', null, { onFirstPage: true, inListing: false }),
    ],
  },
  {
    id: 'chicago',
    title: 'Example 2: a Chicago rental',
    about: 'The same kind of landlord in Chicago, at $1,500 a month, where the RLTO adds its own rules.',
    location: 'chicago',
    rent: 1500,
    fees: [
      fee('late', 'Late fee', 75, 'per_occurrence', 'deposit_movein_late', 'late', { trigger: 'rent still unpaid after the 5th of the month' }),
      fee('deposit', 'Security deposit', 1500, 'one_time', 'deposit_movein_late', 'deposit'),
    ],
  },
  {
    id: 'cook',
    title: 'Example 3: a rental in suburban Cook County',
    about: 'A property covered by the Cook County RTLO, at $1,500 a month.',
    location: 'cook',
    rent: 1500,
    fees: [
      fee('late', 'Late fee', 50, 'per_occurrence', 'deposit_movein_late', 'late', { trigger: 'rent still unpaid after the 5th of the month' }),
      fee('deposit', 'Security deposit', 2500, 'one_time', 'deposit_movein_late', 'deposit'),
      fee('movein', 'Move-in fee', 400, 'one_time', 'deposit_movein_late', 'move_in'),
    ],
  },
];

export const shortCite = (c: string) => c.replace('765 ILCS 705/35', '§35');

/** One fee from a sample scenario with the result the engine gives it. Used by the home page. */
export function sampleResult(scenarioId: string, feeId: string) {
  const scenario = SCENARIOS.find((s) => s.id === scenarioId)!;
  const input = scenario.fees.find((f) => f.id === feeId)!;
  const result = evaluateFees(scenario.fees, { location: scenario.location, monthlyRent: scenario.rent }, rs).find(
    (r) => r.feeId === feeId,
  )!;
  const purpose = rs.purposes.find((p) => p.id === input.purpose);
  const purposeLabel = purpose?.options.find((o) => o.id === input.subPurpose)?.label ?? purpose?.label ?? '';
  return { scenario, input, result, purposeLabel };
}

function Scenario({ s }: { s: Scenario }) {
  const applicability = assessApplicability(
    { location: s.location, ownerOccupied: false, sixOrFewerUnits: false, leaseTiming: 'after', monthlyRent: s.rent },
    rs,
  );
  const results = evaluateFees(s.fees, { location: s.location, monthlyRent: s.rent }, rs);
  return (
    <section>
      <h2 id={s.id}>{s.title}</h2>
      <p>{s.about} The lease is entered into after January 1, 2027.</p>
      <p>
        <strong>{applicability.headline}.</strong> {applicability.body[0]}
      </p>
      {results.map((r) => {
        const input = s.fees.find((f) => f.id === r.feeId)!;
        return (
          <div key={r.feeId} style={{ marginBottom: '1.5em' }}>
            <h3 style={{ fontSize: '1.05rem' }}>
              {input.name}, {money(input.amount ?? 0)}
            </h3>
            <p>
              <span className={`badge ${r.status}`}>{STATUS_LABEL[r.status]}</span>
            </p>
            {r.qualifier ? <p className="small">{r.qualifier}</p> : null}
            <p>{r.explanation}</p>
            {r.actions.length ? (
              <ul>
                {r.actions.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            ) : null}
            <p className="small">
              {r.citations.map((c) => (
                <span key={c}>
                  <Cite>{shortCite(c)}</Cite>{' '}
                </span>
              ))}
            </p>
          </div>
        );
      })}
    </section>
  );
}

export const samplePage: ContentPage = {
  slug: 'sample-report',
  group: 'more',
  title: 'Sample Illinois Rental Fee Check: Worked Examples',
  description:
    'Worked examples of the Illinois fee checker: fictional fees for rentals in Chicago, suburban Cook County and elsewhere in Illinois, with results and citations.',
  h1: 'Sample fee check: three worked examples',
  lede: 'These are the results the fee checker gives for fictional fee lists. They show how a fee, what it pays for and the property’s location lead to a result.',
  short: 'Sample report',
  updated: '2026-11-21',
  Body: () => (
    <>
      <div className="panel info">
        <strong>Fictional examples</strong>
        The properties, fees and amounts are made up. Your result depends on your own lease and what
        each fee actually pays for. <Link href="/il/#checker">Run the fee checker</Link> on your own
        list.
      </div>
      {SCENARIOS.map((s) => (
        <Scenario key={s.id} s={s} />
      ))}
    </>
  ),
};
