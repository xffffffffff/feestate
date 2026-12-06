import Link from 'next/link';
import { CheckerCta } from '@/components/CheckerCta';
import { CookDepositCalculator } from '@/components/CookDepositCalculator';
import { CookDepositPlan, LateFeeChart } from '@/components/FeeFigures';
import { LateFeeCalculator, type LateCalcPlace } from '@/components/LateFeeCalculator';
import { lastDayWithin, lateChargesTotal, lateFeeLimit, lateFormulaText } from '@/engine/localLimits';
import { longDate, money } from '@/engine/format';
import type { LocalLayer } from '@/engine/types';
import { ilRuleset as rs } from '@/rules/il';
import type { ContentPage } from '../types';
import { Cite } from './pages-law';
import { SCOPE, chicagoLaw, cookLaw } from './pages-fees';

// Two calculators, added 2026-12-04: the Chicago and suburban Cook County late fee limits, and the
// suburban Cook County deposit cap with its installments. Every statement of law on these pages is
// read from rules/il/local.json or repeats wording the late fee, deposit, pet fee and local pages
// already use; the arithmetic is engine/localLimits.ts, the same as the checker's. Published after the
// Illinois-licensed attorney's reviews (November 26 and December 3, 2026); an Illinois-licensed
// attorney reviewed them on 2026-12-06 (REVIEW_STEPS `pages`), and their tops give that date.

export const TOOLS_ADDED = '2026-12-04';

const layer = (location: 'chicago' | 'cook') => rs.local?.layers[location] as LocalLayer;
const checked = longDate(rs.local?.lastVerified ?? TOOLS_ADDED);

/** The checker's own answers to "Does … cover this unit?" (components/checker/IntakeForm.tsx). */
const EXCLUDED_LABEL = {
  chicago: 'No — this unit is excluded under § 5-12-020',
  cook: 'No — this residence qualifies for an exclusion under § 42-102(a)',
};
const OWN_ORDINANCE_LABEL = 'No — this town has its own qualifying ordinance (§ 42-101(d))';

/** The sentence of the Cook County coverage note that names the towns with their own ordinance. */
export function cookOwnOrdinanceSentence(): string {
  const sentence = layer('cook')
    .coverageNote.split(/(?<=\.) /)
    .find((s) => s.includes('§ 42-101(d)'));
  if (!sentence) throw new Error('Cook County coverage note: no sentence on § 42-101(d)');
  return sentence;
}

/** The most installments for the part of a deposit above one month's rent (§ 42-111(b), tied to local.json by a test). */
export const COOK_DEPOSIT_INSTALLMENTS = 6;

function lateCalcPlaces(): LateCalcPlace[] {
  return (['chicago', 'cook'] as const).map((location) => {
    const l = layer(location);
    const late = l.limits.late!;
    return {
      location,
      label: location === 'chicago' ? 'Chicago' : 'Cook County, outside Chicago',
      shortName: l.shortName,
      source: late.source ?? '',
      base: late.base ?? 0,
      threshold: late.threshold ?? 0,
      rate: late.rate ?? 0,
      excluded: { label: EXCLUDED_LABEL[location], note: l.excludedNote ?? l.exclusion },
      ownOrdinance: location === 'cook' && l.ownOrdinanceNote ? { label: OWN_ORDINANCE_LABEL, note: l.ownOrdinanceNote } : null,
      page: location === 'chicago' ? '/il/chicago-rlto/' : '/il/cook-county-rtlo/',
    };
  });
}

/** What the late fee page says outside Chicago and suburban Cook County. */
const ELSEWHERE =
  'Section 35 sets no late fee cap. FeeState works out local late fee limits only for Chicago and suburban Cook County; other municipalities may have their own rules, which FeeState does not check. A lease in a mobile home park covered by the Mobile Home Landlord and Tenant Rights Act has its own late payment rules (765 ILCS 745/12(a)).';

function Sources({ locations }: { locations: ('chicago' | 'cook')[] }) {
  const statute = rs.meta.sources.find((s) => s.id === 'ilcs')!;
  const list = [{ label: statute.label, url: statute.url }, ...locations.flatMap((l) => layer(l).sources)];
  return (
    <>
      <h2 id="sources">Sources</h2>
      <ul>
        {list.map((s) => (
          <li key={s.url}>
            <a href={s.url} rel="noopener noreferrer">
              {s.label}
            </a>
          </li>
        ))}
      </ul>
      <p className="small muted">
        Local rules version {rs.local?.version}, checked {checked}. Ordinances are amended; read the current text before
        relying on this page.
      </p>
    </>
  );
}

// ---------- late fee calculator ----------

/** A worked example from the same arithmetic as the calculator: a flat fee plus a daily charge. */
export function lateExample() {
  const rent = 1500;
  const charges = { flat: 25, percent: null, daily: 5, days: null };
  const late = layer('chicago').limits.late!;
  const limit = lateFeeLimit(late, rent);
  const days = lastDayWithin(charges, rent, limit)!;
  return { rent, charges, limit, days, next: lateChargesTotal({ ...charges, days: days + 1 }, rent) };
}

function LateCalculatorBody() {
  const chicago = layer('chicago');
  const cook = layer('cook');
  const ex = lateExample();
  return (
    <>
      <h2 id="how">How the limit is worked out</h2>
      <p>
        Section 35 of the Illinois Landlord and Tenant Act sets no late fee cap and no grace period.{' '}
        <Cite>765 ILCS 705/35</Cite> Under §35(d), home rule units, non-home rule municipalities and, for
        unincorporated areas, non-home rule counties may regulate rental fees, as long as their rules are no less strict
        than the section. <Cite>§35(d)</Cite> Two local ordinances that FeeState checks cap late fees:
      </p>
      <ul>
        <li>
          <strong>Chicago:</strong> not more than {lateFormulaText(chicago.limits.late!, money)}.{' '}
          <Cite>{chicago.limits.late!.source ?? ''}</Cite>
        </li>
        <li>
          <strong>Suburban Cook County:</strong> not more than {lateFormulaText(cook.limits.late!, money)}.{' '}
          <Cite>{cook.limits.late!.source ?? ''}</Cite>
        </li>
      </ul>
      <LateFeeChart />
      <p>
        Both limits are per month. FeeState adds up all late charges on the same month’s rent, such as a flat fee and a
        daily or percentage charge, and compares the total with the limit. The calculator above and the fee checker do it
        the same way.
      </p>
      <p>
        <strong>Example:</strong> at {money(ex.rent)} monthly rent in Chicago the limit is {money(ex.limit)} a month. A{' '}
        {money(ex.charges.flat)} late fee plus {money(ex.charges.daily)} a day on that month’s rent stays within it for{' '}
        {ex.days} days; on day {ex.days + 1} the total is {money(ex.next)}.
      </p>

      <h2 id="who">Who the limits cover</h2>
      <p>
        Being in Chicago or Cook County does not by itself mean an ordinance covers a unit. Each has its own exclusions.
      </p>
      <p>
        <strong>Chicago:</strong> {chicago.exclusion}
      </p>
      <p>
        <strong>Suburban Cook County:</strong> {cook.exclusion} {cookOwnOrdinanceSentence()}
      </p>
      <p>
        When you are not sure, the calculator works the limit out as if the ordinance covers the unit, as the fee checker
        does. See the <Link href="/il/chicago-rlto/">Chicago</Link> and{' '}
        <Link href="/il/cook-county-rtlo/">Cook County</Link> pages.
      </p>

      <h2 id="over">If a late fee is over the limit</h2>
      <ul>
        {chicago.remedies?.map((r) => (
          <li key={r}>
            <strong>Chicago:</strong> {r}
          </li>
        ))}
        {cook.remedies?.map((r) => (
          <li key={r}>
            <strong>Suburban Cook County:</strong> {r}
          </li>
        ))}
      </ul>

      <h2 id="elsewhere">Elsewhere in Illinois</h2>
      <p>{ELSEWHERE}</p>

      <h2 id="lease">The late fee in the lease and the listing</h2>
      <p>
        Whatever the amount, FeeState treats a late fee the lease imposes as non-optional. Every non-optional fee must be
        explicitly stated on the first page of a lease §35 covers, and disclosed in the listing, or on a web page the
        listing links to, when the unit is listed. <Cite>§35(b)</Cite> {SCOPE} FeeState lists a late fee on the fee page
        in its own section, with what triggers it, outside the totals. See{' '}
        <Link href="/il/late-fee/">late fees under the 2027 law</Link>.
      </p>
      <CheckerCta state="il" slug="late-fee-calculator" />

      <h2 id="not-checked">What the calculator does not check</h2>
      <ul>
        <li>When a late fee may be charged, or any grace period in the lease: it works out only the amount.</li>
        <li>Whether the late fee is on the first page of the lease and in the listing: the fee checker and the first-page generator do that.</li>
        <li>
          The rest of each ordinance. {chicago.coverageNote} {cook.coverageNote.split(/(?<=\.) /).slice(0, 2).join(' ')}
        </li>
        <li>Rules of a municipality with its own ordinance, other than Chicago.</li>
      </ul>

      <h2 id="related">Related pages</h2>
      <ul>
        <li>
          <Link href="/il/late-fee/">Late fees under the 2027 Illinois law</Link>: what §35 asks of a late fee.
        </li>
        <li>
          <Link href="/il/cook-county-security-deposit/">Suburban Cook County security deposits</Link>, with a calculator for the
          cap and the installments.
        </li>
        <li>
          <Link href="/il/first-page-disclosure/">First page of the lease</Link>: what goes on it and in which order.
        </li>
      </ul>

      <Sources locations={['chicago', 'cook']} />
    </>
  );
}

export const lateFeeCalculatorPage: ContentPage = {
  slug: 'late-fee-calculator',
  group: 'more',
  title: 'Chicago & Cook County Late Fee Calculator (Illinois)',
  description:
    'Work out the highest late fee per month under Chicago’s RLTO and the Cook County RTLO from the rent, with flat, percentage and daily charges added up.',
  h1: 'Late fee calculator for Chicago and suburban Cook County',
  lede: 'Enter the monthly rent to see the highest late fee per month under the Chicago Residential Landlord and Tenant Ordinance or the Cook County Residential Tenant and Landlord Ordinance, and whether your late charges on one month’s rent stay within it. Section 35 of the Illinois Landlord and Tenant Act sets no late fee cap of its own.',
  short: 'Late fee calculator',
  updated: TOOLS_ADDED,
  published: TOOLS_ADDED,
  aboutLaws: [chicagoLaw, cookLaw],
  ownSources: true,
  Tool: () => (
    <LateFeeCalculator places={lateCalcPlaces()} checked={checked} checkerFee="late-fee-calculator" elsewhere={ELSEWHERE} />
  ),
  Body: LateCalculatorBody,
};

// ---------- suburban Cook County security deposits ----------

function cookDeposit() {
  const d = layer('cook').limits.deposit!;
  const [installments, returned, deductions] = d.confirm ?? [];
  if (d.kind !== 'months_cap' || !installments || !returned || !deductions) throw new Error('Cook County deposit rules changed: check this page');
  return { months: d.months ?? 0, source: d.source ?? '', installments, returned, deductions };
}

function CookDepositBody() {
  const cook = layer('cook');
  const d = cookDeposit();
  return (
    <>
      <h2 id="cap">The cap: {d.months} times the monthly rent</h2>
      <p>
        A security deposit may not be more than {d.months} times the monthly rent, whatever it is called.{' '}
        <Cite>{d.source}</Cite> FeeState counts a pet deposit and the security deposit together against that cap.
      </p>
      <CookDepositPlan installments={COOK_DEPOSIT_INSTALLMENTS} />

      <h2 id="installments">Paying the part above one month’s rent</h2>
      <p>{d.installments}</p>
      <p>
        The calculator above shows the split into {COOK_DEPOSIT_INSTALLMENTS}, the most the ordinance names; the tenant
        may choose fewer installments, or pay that part with the rest of the deposit.
      </p>

      <h2 id="return">Returning the deposit</h2>
      <ul>
        <li>{d.returned}</li>
        <li>{d.deductions}</li>
      </ul>

      <h2 id="who">Who the cap covers</h2>
      <p>{cook.exclusion}</p>
      <p>{cookOwnOrdinanceSentence()}</p>
      <p>
        When you are not sure, the calculator works the cap out as if the ordinance covers the unit, as the fee checker
        does. See the <Link href="/il/cook-county-rtlo/">Cook County page</Link> for the rest of the ordinance.
      </p>

      {cook.remedies?.length ? (
        <>
          <h2 id="remedies">If a lease term breaks the ordinance</h2>
          <ul>
            {cook.remedies.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </>
      ) : null}

      <h2 id="state">The state fee law and deposits</h2>
      <p>
        Security deposits are not among the prohibited fees in §35(c)(2)–(11), and the section sets no cap on them.{' '}
        <Cite>§35(c)</Cite> FeeState shows a refundable deposit on its own line on the fee page, outside the fee totals,
        and treats a non-refundable charge labelled a deposit as a fee, checked by what it pays for.{' '}
        <Cite>§35(e)</Cite> {SCOPE}
      </p>
      <p>
        Two more statutes deal with deposits, in Cook County as elsewhere: the Security Deposit Return Act (
        <Cite>765 ILCS 710</Cite>), on deductions for damage and returning the deposit, and the Security Deposit Interest Act
        (<Cite>765 ILCS 715</Cite>), on paying interest for the properties and deposits it covers. FeeState does not check
        them; read them for your property, together with the ordinance.
      </p>
      <CheckerCta state="il" slug="cook-county-security-deposit" />

      <h2 id="related">Related pages</h2>
      <ul>
        <li>
          <Link href="/il/security-deposit/">Security deposits under the 2027 Illinois law</Link>, and the other laws that
          cap or regulate them.
        </li>
        <li>
          <Link href="/il/late-fee-calculator/">Late fee calculator</Link> for Chicago and suburban Cook County.
        </li>
        <li>
          <Link href="/il/pet-fee/">Pet fees and pet deposits</Link>.
        </li>
        <li>
          <Link href="/il/move-in-fee/">Move-in fees</Link>, which the ordinance also regulates.
        </li>
      </ul>

      <Sources locations={['cook']} />
    </>
  );
}

const cookPage = cookDeposit();

export const cookDepositPage: ContentPage = {
  slug: 'cook-county-security-deposit',
  group: 'local',
  title: `Cook County Security Deposit Limit (${cookPage.months} Months’ Rent)`,
  description: `The Cook County RTLO caps security deposits at ${cookPage.months} times the monthly rent. Work out the cap, the installments above one month’s rent, and the return deadline.`,
  h1: `Security deposits in suburban Cook County: the ${cookPage.months}-month cap`,
  lede: `Outside Chicago, most Cook County rentals are covered by the county’s Residential Tenant and Landlord Ordinance. It caps a security deposit at ${cookPage.months} times the monthly rent, whatever it is called, and lets the tenant pay the part above one month’s rent in installments. Section 35 of the Illinois Landlord and Tenant Act sets no cap on deposits.`,
  short: 'Cook County deposits',
  updated: TOOLS_ADDED,
  published: TOOLS_ADDED,
  aboutLaws: [cookLaw],
  ownSources: true,
  Tool: () => {
    const cook = layer('cook');
    return (
      <CookDepositCalculator
        months={cookPage.months}
        source={cookPage.source}
        installments={COOK_DEPOSIT_INSTALLMENTS}
        installmentRule={cookPage.installments}
        excluded={{ label: EXCLUDED_LABEL.cook, note: cook.excludedNote ?? cook.exclusion }}
        ownOrdinance={{ label: OWN_ORDINANCE_LABEL, note: cook.ownOrdinanceNote ?? '' }}
        checked={checked}
        checkerFee="cook-county-security-deposit"
      />
    );
  },
  Body: CookDepositBody,
};

export const toolPages: ContentPage[] = [lateFeeCalculatorPage, cookDepositPage];

