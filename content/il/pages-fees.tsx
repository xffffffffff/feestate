import Link from 'next/link';
import { money } from '@/engine/format';
import type { LocalLayer, Location } from '@/engine/types';
import { ilRuleset } from '@/rules/il';
import { AdminSplitDemo, AmenityDecision, DepositLimits, FeePageDemo, InsuranceDecision, LateFeeChart, MoveInRules } from '@/components/FeeFigures';
import { CheckerCta } from '@/components/CheckerCta';
import { checkerHref } from '@/lib/checkerPrefill';
import type { ContentPage } from '../types';
import { citationUrl } from './citations';
import { Cite } from './pages-law';

// Guides for common fees that §35 does not prohibit by name: late fees, security deposits,
// administrative fees and amenity fees. Written 2026-11-23 from the rules data (purposes.json,
// rules.json il-not-prohibited-disclose, il-705-35-b-*, il-705-35-e-substance, local.json) and the
// wording the FAQ and the first-page guide already use; local figures are read from local.json so
// the pages cannot drift from the checker. Sentences that are our interpretation say so.
// Reviewed by the Illinois-licensed attorney with the whole site on 2026-11-26 (REVIEW_STEPS); not in
// ILLINOIS_REVIEW_BY_PAGE, which records the earlier written answers.

const UPDATED = '2026-11-23';
const rs = ilRuleset;

/** For answers that can be quoted alone (same sentence as the FAQ page). */
const SCOPE =
  'Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units.';
const LEDE_SCOPE =
  'This applies to Illinois residential leases entered into after January 1, 2027; units in owner-occupied premises with six or fewer units are exempt.';

const layer = (location: Extract<Location, 'chicago' | 'cook'>) => rs.local?.layers[location] as LocalLayer;

function lateLimit(location: Extract<Location, 'chicago' | 'cook'>) {
  const late = layer(location).limits.late!;
  const base = late.base ?? 0;
  const threshold = late.threshold ?? 0;
  const rate = late.rate ?? 0;
  return {
    text: `${money(base)} per month for the first ${money(threshold)} of monthly rent, plus ${rate * 100}% per month of the rent above ${money(threshold)}`,
    cap: (rent: number) => Math.round((base + rate * Math.max(0, rent - threshold)) * 100) / 100,
    source: late.source,
  };
}

const chicagoLaw = {
  name: 'Chicago Residential Landlord and Tenant Ordinance',
  identifier: 'Chicago Municipal Code ch. 5-12',
  url: citationUrl('Chicago Municipal Code ch. 5-12'),
  jurisdiction: 'Chicago, Illinois',
};
const cookLaw = {
  name: 'Cook County Residential Tenant and Landlord Ordinance',
  identifier: 'Cook County Code ch. 42, art. IV',
  url: citationUrl('Cook County Code ch. 42, art. IV'),
  jurisdiction: 'Cook County, Illinois',
};

function Questions({ faqs }: { faqs: { q: string; a: string }[] }) {
  return (
    <>
      <h2 id="questions">Questions landlords ask</h2>
      {faqs.map((f) => (
        <div key={f.q}>
          <h3 style={{ fontSize: '1.05rem' }}>{f.q}</h3>
          <p>{f.a}</p>
        </div>
      ))}
    </>
  );
}

// ---------- late fees ----------

const LATE_FAQS = [
  {
    q: 'Is there a late fee cap in Illinois in 2027?',
    a: 'Section 35 of 765 ILCS 705/35 sets no late fee cap and no grace period; both appeared in an earlier version of the bill and were removed. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. Local ordinances can limit late fees: Chicago’s RLTO (§ 5-12-140(h)) and suburban Cook County’s RTLO (§ 42-104(f)(9)) each set a formula.',
  },
  {
    q: 'Does a late fee have to be on the first page of the lease?',
    a: 'Section 35(b) of 765 ILCS 705/35 requires every non-optional fee to be stated on the first page of the lease, and a tenant is not liable for a fee not stated there. It applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. FeeState treats a late fee the lease imposes as non-optional and lists it with what triggers it, outside any total.',
  },
  {
    q: 'Is a late fee one of the prohibited fees?',
    a: 'No. A late fee is not among the fees §35(c)(2)–(11) of 765 ILCS 705/35 prohibits, and Section 35 neither bans nor caps it. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. FeeState treats a late fee the lease imposes as non-optional, to be disclosed under §35(b). Local ordinances, such as Chicago’s and suburban Cook County’s, may limit the amount.',
  },
];

function LateBody() {
  const chicago = lateLimit('chicago');
  const cook = lateLimit('cook');
  return (
    <>
      <h2 id="rule">What §35 says about late fees</h2>
      <p>
        A late fee is not one of the ten fees §35(c)(2)–(11) prohibits. The section sets no cap on
        its amount and no grace period. A late fee cap and a five-day grace period were proposed in an
        earlier version of the bill and removed before it passed. <Cite>§35(c)</Cite>
      </p>
      <p>
        What the section does require is disclosure. Every non-optional fee, one-time or recurring,
        must be explicitly stated on the first page of the lease, and a tenant is not liable for a fee
        that is not stated there. <Cite>§35(b)</Cite> Non-optional fees must also be disclosed clearly
        and conspicuously in the listing for the unit, or on a web page the listing links to, when the
        unit is listed. <Cite>§35(b)(1)</Cite>
      </p>
      <p>
        Section 35 does not define “non-optional” and does not expressly classify a charge that applies
        only when something happens. FeeState treats a late fee the lease imposes as non-optional: the
        tenant cannot decline it and still rent the unit on the same terms.
      </p>

      <CheckerCta state="il" slug="late-fee" />

      <h2 id="first-page">How FeeState lists it on the fee page</h2>
      <p>
        Section 35 does not say how a charge that applies only when something happens should be set
        out. The cautious course, which FeeState follows for a lease §35 covers:
      </p>
      <ul>
        <li>
          List it in its own section of the fee page, with what triggers it (for example, rent still
          unpaid after a set day of the month) and its amount or formula.
        </li>
        <li>Leave it out of any total of fees due: it is owed only if the trigger happens.</li>
        <li>Use the same name and amount in the listing, or on the page the listing links to.</li>
      </ul>
      <p>
        The <Link href={checkerHref('il', 'late-fee')}>fee checker</Link> asks when a late fee applies and holds it until
        it has that trigger. The <Link href="/il/first-page-disclosure/">first-page generator</Link>{' '}
        lists it in the section for fees charged only when something happens. Where the fee page goes in
        the lease is explained in{' '}
        <Link href="/il/first-page-disclosure/#conflict">the fee page and the Safer Homes summary</Link>.
      </p>
      <FeePageDemo
        focus="per-use"
        tag="Outside every total"
        label="Fictional example of a fee page from FeeState’s first-page generator. A summary shows one-time fees of $425, recurring fees of $55 a month, one fee charged only when it applies, and a $1,450 refundable deposit. Below the recurring fees, a section for fees charged only when they apply lists a $50 late fee, charged if rent is still unpaid after the 5th of the month, and says it is not included in any total. That section is highlighted: Outside every total."
        caption="Fictional example, made by FeeState’s first-page generator from made-up fees. The $50 late fee sits in its own section with what triggers it, and the totals above leave it out."
      />

      <h2 id="local">Local late fee limits</h2>
      <p>
        Under §35(d), home rule units, non-home rule municipalities and, for unincorporated areas,
        non-home rule counties may regulate rental fees, as long as their rules are no less strict than
        the section. <Cite>§35(d)</Cite> Two local ordinances that FeeState checks cap late fees:
      </p>
      <ul>
        <li>
          <strong>Chicago:</strong> not more than {chicago.text}. <Cite>{chicago.source}</Cite>
        </li>
        <li>
          <strong>Suburban Cook County:</strong> not more than {cook.text}. <Cite>{cook.source}</Cite>
        </li>
      </ul>
      <LateFeeChart />
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Monthly rent</th>
              <th>Chicago: highest late fee per month</th>
              <th>Suburban Cook County: highest late fee per month</th>
            </tr>
          </thead>
          <tbody>
            {[800, 1200, 1500, 2000, 2500].map((rent) => (
              <tr key={rent}>
                <td>{money(rent)}</td>
                <td>{money(chicago.cap(rent))}</td>
                <td>{money(cook.cap(rent))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Both limits are per month. When checking them, FeeState adds up all late charges on the same
        month’s rent, such as a flat fee and a daily or percentage charge. Each ordinance has its own
        exclusions, and the county ordinance does not apply in a municipality with its own qualifying
        ordinance. See the <Link href="/il/chicago-rlto/">Chicago</Link> and{' '}
        <Link href="/il/cook-county-rtlo/">Cook County</Link> pages for who is covered and what
        happens when a lease goes over the limit. Other municipalities may have their own rules, which
        FeeState does not check.
      </p>
      <p>
        A lease in a mobile home park covered by the Mobile Home Landlord and Tenant Rights Act has its
        own late payment rules. <Cite>765 ILCS 745/12(a)</Cite>
      </p>

      <h2 id="do">What to do</h2>
      <ul>
        <li>Decide whether the lease imposes a late fee, and write down what triggers it and its amount or formula.</li>
        <li>
          For each lease §35 covers, put it on the fee page, in its own section and outside the
          totals.
        </li>
        <li>Put it in the listing, or on the page the listing links to, when the unit is listed.</li>
        <li>In Chicago or suburban Cook County, keep all late charges on one month’s rent within the local formula.</li>
        <li>Check renewals: a new lease agreement entered into at renewal is covered too.</li>
      </ul>

      <Questions faqs={LATE_FAQS} />

      <h2 id="related">Related pages</h2>
      <ul>
        <li>
          <Link href="/il/first-page-disclosure/">First page of the lease</Link>: what goes on it and in
          which order.
        </li>
        <li>
          <Link href="/il/security-deposit/">Security deposits</Link>, which Chicago and suburban Cook
          County also regulate.
        </li>
        <li>
          <Link href="/il/banned-fees/">The ten prohibited fees</Link>.
        </li>
      </ul>
    </>
  );
}

export const lateFeePage: ContentPage = {
  slug: 'late-fee',
  group: 'more',
  title: 'Illinois Late Fees Under the 2027 Rental Fee Law',
  description:
    'Illinois §35 sets no late fee cap or grace period. FeeState lists a late fee with its trigger, outside totals. Chicago and suburban Cook County cap late fees.',
  h1: 'Late fees under the 2027 Illinois rental fee law',
  lede: `Section 35 of the Illinois Landlord and Tenant Act sets no late fee cap and no grace period; both were in an earlier version of the bill and were removed. FeeState treats a late fee the lease imposes as non-optional and lists it on the fee page and in the listing. ${LEDE_SCOPE}`,
  short: 'Late fees',
  updated: UPDATED,
  published: UPDATED,
  faqs: LATE_FAQS,
  aboutLaws: [chicagoLaw, cookLaw],
  Body: LateBody,
};

// ---------- security deposits ----------

const DEPOSIT_FAQS = [
  {
    q: 'Is there a security deposit limit in Illinois in 2027?',
    a: 'Section 35 of 765 ILCS 705/35 sets no cap on security deposits; a deposit limit appeared in an earlier draft and was removed. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. Other laws can cap deposits: suburban Cook County’s RTLO at 1.5 months’ rent, and the Mobile Home Landlord and Tenant Rights Act at one month’s rent in a mobile home park it covers.',
  },
  {
    q: 'Does a security deposit go on the first page of the lease?',
    a: 'Section 35(b) of 765 ILCS 705/35 requires non-optional fees on the first page of the lease but does not expressly say whether a refundable security deposit is a fee. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. FeeState shows a refundable deposit on its own line, outside the fee totals, and treats a non-refundable charge labelled a deposit as a fee.',
  },
  {
    q: 'Can I charge a security deposit and a move-in fee?',
    a: 'Section 35 of 765 ILCS 705/35 does not prohibit charging both; several Senate amendments to the bill proposed that bar, and the enacted text contains none. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. A non-optional move-in fee must be disclosed under §35(b). In suburban Cook County, a move-in fee needs an itemized list of its costs and cannot be a deposit under another name.',
  },
];

function DepositBody() {
  const cook = layer('cook').limits.deposit!;
  const chicago = layer('chicago').limits.deposit!;
  return (
    <>
      <h2 id="rule">What §35 says about deposits</h2>
      <p>
        Security deposits are not among the prohibited fees in §35(c)(2)–(11). The section sets no
        cap on them and does not prohibit charging a deposit and a move-in fee together. A deposit
        limit and a bar on charging both were proposed in versions of the bill; neither is in the
        enacted text. <Cite>§35(c)</Cite>
      </p>
      <p>
        Section 35 does not expressly say whether a refundable deposit is a fee. A landlord may not
        rename a fee to avoid the section. <Cite>§35(e)</Cite> So FeeState treats a non-refundable
        charge labelled a deposit as a fee and checks what it pays for.
      </p>

      <CheckerCta state="il" slug="security-deposit" />

      <h2 id="first-page">How FeeState shows it on the fee page</h2>
      <ul>
        <li>
          <strong>A refundable deposit:</strong> on its own line with its amount, outside the fee
          totals. Section 35 does not say where a deposit goes; this keeps it apart from the fees.
        </li>
        <li>
          <strong>A non-refundable “deposit”:</strong> with the fees. A non-optional fee has to be
          stated on the first page of a lease §35 covers, and a tenant is not liable for a fee that is
          not stated there. <Cite>§35(b)</Cite> Non-optional fees also go in the listing or on a page it
          links to. <Cite>§35(b)(1)</Cite>
        </li>
      </ul>
      <p>
        The <Link href="/il/first-page-disclosure/">first-page generator</Link> puts a refundable
        deposit on its own line, outside every total. Where the fee page goes in the lease is explained
        in <Link href="/il/first-page-disclosure/#conflict">the fee page and the Safer Homes summary</Link>.
      </p>
      <FeePageDemo
        focus="deposit"
        tag="Its own line"
        label="Fictional example of a fee page from FeeState’s first-page generator. A summary shows one-time fees of $425, recurring fees of $55 a month, one fee charged only when it applies, and a $1,450 refundable deposit. The one-time fees table follows, then the refundable security deposit of $1,450 in a section of its own, which says it is shown on its own line and not included in any fee total. That section is highlighted: Its own line."
        caption="Fictional example, made by FeeState’s first-page generator from made-up fees. The $1,450 refundable deposit has a section of its own, outside the fee totals."
      />

      <h2 id="caps">Laws that do cap or regulate deposits</h2>
      <DepositLimits />
      <h3>Suburban Cook County</h3>
      <p>
        A security deposit may not be more than {cook.months} times the monthly rent, whatever it is
        called. <Cite>{cook.source}</Cite> The ordinance also sets how the part above one month’s rent
        can be paid, when the deposit is returned and how damage deductions are itemized: see the{' '}
        <Link href="/il/cook-county-rtlo/#deposit">Cook County page</Link>.
      </p>
      <h3>Chicago</h3>
      <p>
        {chicago.note} <Cite>{chicago.source}</Cite> That includes a receipt, where the deposit is kept,
        interest, the return deadline and itemized deductions: see the{' '}
        <Link href="/il/chicago-rlto/#deposit">Chicago page</Link>.
      </p>
      <h3>Mobile home parks</h3>
      <p>
        The Mobile Home Landlord and Tenant Rights Act caps a deposit at one month’s rent for a lease in
        a mobile home park it covers. <Cite>765 ILCS 745/12(b)</Cite>
      </p>
      <h3>Other Illinois deposit laws</h3>
      <p>
        Two more statutes deal with deposits, in Chicago and Cook County as elsewhere: the Security
        Deposit Return Act (<Cite>765 ILCS 710</Cite>), on deductions for damage and returning the
        deposit, and the Security Deposit Interest Act (<Cite>765 ILCS 715</Cite>), on paying interest
        for the properties and deposits it covers. FeeState does not check them; read them for your
        property, together with any local ordinance.
      </p>
      <p>
        Each ordinance has its own exclusions. See the <Link href="/il/chicago-rlto/">Chicago</Link> and{' '}
        <Link href="/il/cook-county-rtlo/">Cook County</Link> pages for who is covered.
      </p>

      <h2 id="do">What to do</h2>
      <ul>
        <li>
          Decide whether each deposit you take is refundable. A non-refundable charge called a deposit
          is checked as a fee, by what it pays for.
        </li>
        <li>
          For each lease §35 covers, show a refundable deposit on its own line on the fee page, outside
          the fee totals, and list a non-refundable one with the fees.
        </li>
        <li>In suburban Cook County, keep the deposit within 1.5 months’ rent, whatever it is called.</li>
        <li>In Chicago and suburban Cook County, hold and return the deposit as the ordinance requires.</li>
        <li>Check renewals: a new lease agreement entered into at renewal is covered too.</li>
      </ul>

      <Questions faqs={DEPOSIT_FAQS} />

      <h2 id="related">Related pages</h2>
      <ul>
        <li>
          <Link href="/il/late-fee/">Late fees</Link>, which Chicago and suburban Cook County also limit.
        </li>
        <li>
          <Link href="/il/move-in-move-out-inspection-fee/">Move-in and move-out walk-through fees</Link>,
          which §35 does prohibit.
        </li>
        <li>
          <Link href="/il/move-in-fee/">Move-in fees</Link>, which can be charged together with a deposit.
        </li>
        <li>
          <Link href="/il/pet-fee/">Pet fees</Link>, including pet deposits.
        </li>
        <li>
          <Link href="/il/faq/">FAQ</Link>: move-in fees, deposits and the limits that were proposed but
          not enacted.
        </li>
      </ul>
    </>
  );
}

export const securityDepositPage: ContentPage = {
  slug: 'security-deposit',
  group: 'more',
  title: 'Illinois Security Deposits and the 2027 Fee Law',
  description:
    'Illinois §35 sets no deposit cap and does not say if a refundable deposit is a fee; FeeState shows it apart from fee totals. Other laws may cap deposits.',
  h1: 'Security deposits under the 2027 Illinois rental fee law',
  lede: `Section 35 sets no cap on security deposits and does not prohibit charging a deposit together with a move-in fee; both limits were proposed in versions of the bill and are not in the enacted text. It does not expressly say whether a refundable deposit is a fee, and other laws still regulate deposits. ${LEDE_SCOPE}`,
  short: 'Security deposits',
  updated: '2026-11-26',
  published: UPDATED,
  faqs: DEPOSIT_FAQS,
  aboutLaws: [
    cookLaw,
    chicagoLaw,
    { name: 'Mobile Home Landlord and Tenant Rights Act', identifier: '765 ILCS 745', url: null, jurisdiction: 'Illinois' },
  ],
  Body: DepositBody,
};

// ---------- administrative fees ----------

const ADMIN_FAQS = [
  {
    q: 'Are administrative fees banned in Illinois in 2027?',
    a: 'It depends on what the fee pays for. “Administrative fee” is not listed in §35(c) of 765 ILCS 705/35, and §35(e) bars renaming a fee to avoid the section. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. A part paying for lease renewal, routine upkeep of the unit, or contacting the owner or property manager about matters directly related to the tenancy is prohibited.',
  },
  {
    q: 'Can I charge an application processing fee on top of the application fee?',
    a: 'Section 35(c)(2) of 765 ILCS 705/35 bars an add-on imposed at the time of application if it is intended to duplicate screening costs or to include costs unrelated to screening, and §35(e) bars renaming a fee to evade the section. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. The application fee itself is limited by §35(c)(1): $50, unless a third-party background check meets its conditions.',
  },
  {
    q: 'What if one administrative fee covers several things?',
    a: 'Under §35(e) of 765 ILCS 705/35, what a fee covers decides the result, not its name. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. It does not say how to split a mixed charge. FeeState’s approach: check each part by what it pays for, and if a part cannot be reliably separated, hold the whole charge until it can.',
  },
];

const ADMIN_PARTS: { pays: string; result: React.ReactNode }[] = [
  {
    pays: 'Screening the applicant (background or credit check)',
    result: (
      <>
        An application fee: capped at $50, with a narrow exception for a third-party background check.{' '}
        <Cite>§35(c)(1)</Cite> See <Link href="/il/application-fee/">the application fee page</Link>.
      </>
    ),
  },
  {
    pays: 'An add-on to the application fee, charged at application and intended to duplicate screening costs or include costs unrelated to screening',
    result: (
      <>
        Prohibited. <Cite>§35(c)(2)</Cite> See <Link href="/il/application-add-on-fee/">application add-on fees</Link>.
      </>
    ),
  },
  {
    pays: 'Renewing or modifying the lease',
    result: (
      <>
        Prohibited. <Cite>§35(c)(3)</Cite> See <Link href="/il/lease-renewal-fee/">lease renewal fees</Link>.
      </>
    ),
  },
  {
    pays: 'An eviction notice or filing, before a court grants an eviction order',
    result: (
      <>
        Prohibited. The same paragraph does not limit recovering court costs and filing fees.{' '}
        <Cite>§35(c)(4)</Cite> See <Link href="/il/eviction-notice-fee/">eviction notice fees</Link>.
      </>
    ),
  },
  {
    pays: 'The tenant contacting the owner or property manager about maintenance, service, lease questions or other matters directly related to the tenancy',
    result: (
      <>
        Prohibited. <Cite>§35(c)(6)</Cite> See <Link href="/il/landlord-contact-fee/">landlord contact fees</Link>.
      </>
    ),
  },
  {
    pays: 'Routine maintenance and upkeep of the unit',
    result: (
      <>
        Prohibited. <Cite>§35(c)(9)</Cite> See <Link href="/il/routine-maintenance-fee/">routine maintenance fees</Link>.
      </>
    ),
  },
  {
    pays: 'A specific service that is not on the prohibited list',
    result: (
      <>
        Section 35 does not prohibit it by name; if it is charged at application, the application fee
        rules above still apply. A non-optional fee goes on the first page of a lease §35 covers, and in
        the listing or a page it links to. <Cite>§35(b)</Cite>
      </>
    ),
  },
  {
    pays: 'General office overhead, with no single service',
    result: (
      <>
        Cannot be classified by its name. FeeState’s approach: break it down into what it pays for, and
        if a part cannot be reliably separated, hold the whole charge until it can.
      </>
    ),
  },
];

function AdminBody() {
  return (
    <>
      <h2 id="rule">What §35 says</h2>
      <p>
        “Administrative fee” is not one of the fees §35(c) lists. The section lists what a fee may not
        pay for, and a landlord may not rename a fee to avoid it. So what decides the result is what the
        charge actually covers, not what it is called. <Cite>§35(e)</Cite>
      </p>
      <p>
        The <Link href={checkerHref('il', 'admin-fee')}>fee checker</Link> does not give a result for a fee from its name
        alone. It asks what the fee pays for; a general administrative charge with no single service
        stays at “not enough information” until it is broken down.
      </p>

      <CheckerCta state="il" slug="admin-fee" />

      <h2 id="parts">Break it down by what it pays for</h2>
      <AdminSplitDemo />
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>The charge pays for</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody>
            {ADMIN_PARTS.map((p) => (
              <tr key={p.pays}>
                <td>{p.pays}</td>
                <td>{p.result}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        These rows follow the checker’s answers for the same purposes. Section 35 does not say how to
        split a charge that covers several things; FeeState checks it part by part, and treats a part
        that pays for a prohibited item as prohibited, whatever the rest pays for.
      </p>

      <h2 id="do">What to do</h2>
      <ul>
        <li>For each administrative or processing fee, write down what it actually pays for.</li>
        <li>Take out any part that pays for an item on the prohibited list, in the leases §35 covers and in your listings.</li>
        <li>
          Keep a part that pays for something else only if you can say what it is. If it is non-optional,
          state it on the first page of a lease §35 covers, and in the listing or a page it links to.
        </li>
        <li>
          Do not move the same charge under another name. The section limits fees; it does not set the
          rent.
        </li>
        <li>Check renewals: a new lease agreement entered into at renewal is covered too.</li>
      </ul>

      <Questions faqs={ADMIN_FAQS} />

      <h2 id="related">Related pages</h2>
      <ul>
        <li>
          <Link href="/il/banned-fees/">The ten prohibited fees</Link>, item by item.
        </li>
        <li>
          <Link href="/il/amenity-fee/">Amenity fees</Link>, another name that does not decide the result.
        </li>
        <li>
          <Link href="/il/first-page-disclosure/">First page of the lease</Link>, for the fees you keep.
        </li>
      </ul>
    </>
  );
}

export const adminFeePage: ContentPage = {
  slug: 'admin-fee',
  group: 'more',
  title: 'Illinois Administrative Fees Under the 2027 Fee Law',
  description:
    'An “administrative fee” is not on Illinois §35’s list, and the name settles nothing: under §35(e) what the fee pays for decides. Check each part of the charge.',
  h1: 'Administrative fees: what the fee pays for decides',
  lede: `“Administrative fee” is not one of the fees §35 lists, and the name alone settles nothing: a landlord may not rename a fee to avoid the section, so what the fee pays for decides the result. ${LEDE_SCOPE}`,
  short: 'Administrative fees',
  updated: UPDATED,
  published: UPDATED,
  faqs: ADMIN_FAQS,
  Body: AdminBody,
};

// ---------- amenity fees ----------

const AMENITY_FAQS = [
  {
    q: 'Does the 2027 Illinois law ban amenity fees?',
    a: 'No. Section 35 of 765 ILCS 705/35 does not list amenity fees among the fees it prohibits in §35(c)(2)–(11), and it sets no cap on them. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. A non-optional amenity fee must be stated on the first page and in the listing or a page it links to; under §35(e) a renamed prohibited fee stays prohibited.',
  },
  {
    q: 'Does an optional amenity fee go on the first page?',
    a: 'Section 35(b) of 765 ILCS 705/35 asks for non-optional fees on the first page, but its next sentence says a tenant is not liable for “a fee” not stated there, so whether an optional fee left off can be collected is not assured. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. FeeState recommends listing the optional fees the tenant chose, with their prices, separately.',
  },
  {
    q: 'What if an amenity fee pays for upkeep of the unit?',
    a: 'Section 35(c)(9) of 765 ILCS 705/35 bars a fee for routine maintenance and upkeep of the unit, and §35(e) bars renaming a fee to avoid the section, so a fee solely for that upkeep is prohibited. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. For a mixed amenity fee, FeeState treats the part paying for that upkeep as prohibited.',
  },
];

function AmenityBody() {
  return (
    <>
      <h2 id="rule">What §35 says</h2>
      <p>
        Amenity fees are not among the prohibited fees in §35(c)(2)–(11), and the section sets no cap on
        them. <Cite>§35(c)</Cite> What it asks depends on whether the fee is non-optional. Every
        non-optional fee, one-time or recurring, must be explicitly stated on the first page of the
        lease, and a tenant is not liable for a fee that is not stated there. <Cite>§35(b)</Cite>{' '}
        Non-optional fees must also be disclosed clearly and conspicuously in the listing, or on a web
        page the listing links to, when the unit is listed. <Cite>§35(b)(1)</Cite>
      </p>
      <p>
        <strong>Non-optional</strong> is not defined in the statute. This site reads it as a fee the
        tenant cannot decline while still renting the unit on the same terms: a monthly amenity fee
        every tenant must pay is non-optional; a garage space a tenant may take or leave is optional.
      </p>
      <AmenityDecision />

      <CheckerCta state="il" slug="amenity-fee" />

      <h2 id="required">Required or optional</h2>
      <ul>
        <li>
          <strong>Required of every tenant</strong> (a monthly amenity or “community” fee in every
          lease): for a lease §35 covers, state it on the first page with its amount and how often it is
          charged, and put it in the listing or on a page the listing links to.
        </li>
        <li>
          <strong>Optional</strong> (a parking space, storage unit or gym membership the tenant can
          decline): the first sentence of §35(b) asks for the non-optional fees, but the second says a
          tenant is not liable for “a fee” not stated on the first page, so whether an optional fee left
          off can be collected is not assured. Section 35 does not say how optional fees are set out;
          FeeState recommends listing the ones the tenant has chosen, with their prices, in a separate,
          clearly labelled section. The{' '}
          <Link href="/il/first-page-disclosure/">first-page generator</Link> does this unless you turn
          it off.
        </li>
      </ul>
      <FeePageDemo
        focus="optional"
        tag="Optional, listed apart"
        label="Fictional example of a fee page from FeeState’s first-page generator. One-time fees (a $350 move-in fee and a $75 key and fob fee) and recurring fees (a $35 pet fee and $20 for trash and recycling a month) come first. A separate section, Optional fees, not required to rent the unit, lists garage parking at $150 a month. That section is highlighted: Optional, listed apart."
        caption="Fictional example, made by FeeState’s first-page generator from made-up fees. Required amenity fees, such as the key and fob fee and the pet fee, are listed with the non-optional fees; the garage space the tenant chose is listed apart."
      />
      <p>
        Our reading: a fee is optional only if the tenant can really decline it. An amenity the tenant
        cannot opt out of, for example because it is billed with the rent to every unit, is
        non-optional whatever the lease calls it.
      </p>

      <h2 id="name">The name does not decide</h2>
      <p>
        A landlord may not rename a fee to avoid the section. <Cite>§35(e)</Cite> So an “amenity fee”
        that pays for an item on the prohibited list is a prohibited fee under another name. Section 35
        does not say how to split a bundled package; our reading is that the part paying for a
        prohibited item is prohibited. Examples of prohibited charges to check for in an amenity package:
      </p>
      <ul>
        <li>
          Routine maintenance and upkeep of the unit. <Cite>§35(c)(9)</Cite> See{' '}
          <Link href="/il/routine-maintenance-fee/">routine maintenance fees</Link>.
        </li>
        <li>
          A maintenance hotline service, or calls to it about maintenance or service requests, lease
          questions or other matters directly related to the tenancy. <Cite>§35(c)(8)</Cite> See{' '}
          <Link href="/il/maintenance-hotline-fee/">maintenance hotline fees</Link>.
        </li>
        <li>
          Pest abatement where the tenant in no way contributed to the infestation.{' '}
          <Cite>§35(c)(10)</Cite> See <Link href="/il/pest-control-fee/">pest control fees</Link>.
        </li>
      </ul>
      <p>
        The <Link href={checkerHref('il', 'amenity-fee')}>fee checker</Link> does not give a result for a fee from its name
        alone. If the name points at a prohibited item and the purpose you choose does not, it asks you
        to confirm before it goes further.
      </p>

      <h2 id="utilities">Utilities are a separate question</h2>
      <p>
        Separately from any fee, the lease disclosure or the listing must state{' '}
        <Link href="/il/utility-fee/">whether utilities are included in the rent</Link>.{' '}
        <Cite>§35(b)(2)</Cite>
      </p>

      <h2 id="do">What to do</h2>
      <ul>
        <li>For each amenity charge, decide whether a tenant can decline it and still rent the unit on the same terms.</li>
        <li>
          State each required one on the first page of each lease §35 covers, with its amount and how
          often it is charged, and in the listing or a page it links to.
        </li>
        <li>FeeState recommends listing the optional ones a tenant chooses in their own section, with their prices.</li>
        <li>Take out any part of an amenity or package fee that pays for an item on the prohibited list.</li>
        <li>Check renewals: a new lease agreement entered into at renewal is covered too.</li>
      </ul>

      <Questions faqs={AMENITY_FAQS} />

      <h2 id="related">Related pages</h2>
      <ul>
        <li>
          <Link href="/il/admin-fee/">Administrative fees</Link>, checked part by part the same way.
        </li>
        <li>
          <Link href="/il/pet-fee/">Pet fees</Link> and <Link href="/il/utility-fee/">utility charges</Link>,
          two common kinds.
        </li>
        <li>
          <Link href="/il/listing-disclosure/">Listings</Link>: what the ad has to show.
        </li>
        <li>
          <Link href="/il/banned-fees/">The ten prohibited fees</Link>.
        </li>
      </ul>
    </>
  );
}

export const amenityFeePage: ContentPage = {
  slug: 'amenity-fee',
  group: 'more',
  title: 'Illinois Amenity Fees Under the 2027 Rental Fee Law',
  description:
    'Illinois §35 does not ban amenity fees by name. Required ones go on a covered lease’s first page and in the listing or a linked page. Check what each pays for.',
  h1: 'Amenity fees under the 2027 Illinois rental fee law',
  lede: `Amenity fees, for a gym, a pool, parking or storage, are not among the fees §35 prohibits. What the section asks depends on whether the tenant can decline the fee, and on what it actually pays for. ${LEDE_SCOPE}`,
  short: 'Amenity fees',
  updated: '2026-11-26',
  published: UPDATED,
  faqs: AMENITY_FAQS,
  Body: AmenityBody,
};

// ---------- pages added on 2026-11-26, after that day's whole-site review ----------
// Move-in fees, utility charges and pet fees. Written from the same rules data (il-not-prohibited-
// disclose, il-705-35-b-*, il-705-35-c-9, il-705-35-c-11, il-705-35-e-substance, purposes.json,
// local.json move_in and deposit) and the wording the FAQ, the guides above and the Cook County page
// already use. The attorney's review of November 26, 2026 did not cover them (changelog.ts
// PUBLISHED_AFTER_REVIEW); an Illinois-licensed attorney reviewed them on 2026-12-03 (REVIEW_STEPS
// `pages`), and their tops give that date.

const ADDED = '2026-11-26';

const MOVE_IN_FAQS = [
  {
    q: 'Are move-in fees banned in Illinois in 2027?',
    a: 'No. Section 35 of 765 ILCS 705/35 does not list move-in fees among the fees it prohibits in §35(c)(2)–(11), and it sets no cap on them; a ban or cap appeared in earlier drafts and was removed. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. A non-optional move-in fee must be stated on the first page of the lease and in the listing.',
  },
  {
    q: 'Can I charge a move-in fee and a security deposit?',
    a: 'Section 35 of 765 ILCS 705/35 does not prohibit charging both; several Senate amendments to the bill proposed that bar, and the enacted text contains none. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. In suburban Cook County, a move-in fee needs an itemized list of its estimated costs and cannot be a security deposit under another name.',
  },
  {
    q: 'Is a move-in fee the same as a move-in inspection fee?',
    a: 'No. Section 35(c)(11) of 765 ILCS 705/35 prohibits a fee or fine for an in-person move-in or move-out walk-through, and §35(e) bars renaming a fee to avoid the section, so a “move-in fee” that pays for that walk-through is prohibited. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. A move-in fee for other costs is not on the prohibited list.',
  },
];

function MoveInBody() {
  const cook = layer('cook').limits.move_in!;
  const chicago = layer('chicago').limits.move_in!;
  return (
    <>
      <h2 id="rule">What §35 says about move-in fees</h2>
      <p>
        A move-in fee is not one of the ten fees §35(c)(2)–(11) prohibits, and the section sets no cap on
        its amount. It does not prohibit charging a move-in fee together with a security deposit. A ban or
        cap on move-in fees appeared in earlier drafts, and several Senate amendments proposed barring a
        deposit and a move-in fee together; none of these is in the enacted text. <Cite>§35(c)</Cite>
      </p>
      <p>
        What the section does require is disclosure. Every non-optional fee, one-time or recurring, must
        be explicitly stated on the first page of the lease, and a tenant is not liable for a fee that is
        not stated there. <Cite>§35(b)</Cite> Non-optional fees must also be disclosed clearly and
        conspicuously in the listing for the unit, or on a web page the listing links to, when the unit is
        listed. <Cite>§35(b)(1)</Cite>
      </p>
      <p>
        Section 35 does not define “non-optional”. A move-in fee every new tenant must pay is one the
        tenant cannot decline while still renting the unit on the same terms, so FeeState treats it as
        non-optional.
      </p>

      <CheckerCta state="il" slug="move-in-fee" />

      <h2 id="pays-for">What it pays for still matters</h2>
      <p>
        A landlord may not rename a fee to avoid the section; what the fee actually covers decides, not
        what it is called. <Cite>§35(e)</Cite> So a charge called a move-in fee is a prohibited fee under
        another name if it pays for an item on the prohibited list, such as:
      </p>
      <ul>
        <li>
          An in-person move-in or move-out walk-through. <Cite>§35(c)(11)</Cite> See{' '}
          <Link href="/il/move-in-move-out-inspection-fee/">walk-through fees</Link>.
        </li>
        <li>
          Routine maintenance and upkeep of the unit. <Cite>§35(c)(9)</Cite> See{' '}
          <Link href="/il/routine-maintenance-fee/">routine maintenance fees</Link>.
        </li>
      </ul>
      <p>
        Section 35 does not say how to split a fee that covers several things. Our reading, as for
        administrative and amenity fees: the part that pays for a prohibited item is prohibited, whatever
        the rest pays for. In the <Link href={checkerHref('il', 'move-in-fee')}>fee checker</Link>, enter
        that part as a fee of its own, under what it pays for.
      </p>

      <h2 id="first-page">How FeeState lists it on the fee page</h2>
      <p>
        The <Link href="/il/first-page-disclosure/">first-page generator</Link> lists a non-optional
        move-in fee with the other one-time fees, with its amount, and counts it in their total. A
        refundable security deposit goes on its own line, outside the fee totals. Section 35 does not
        prescribe this layout; it is FeeState’s. Where the fee page goes in the lease is explained in{' '}
        <Link href="/il/first-page-disclosure/#conflict">the fee page and the Safer Homes summary</Link>.
      </p>
      <FeePageDemo
        focus="one-time"
        tag="With the one-time fees"
        label="Fictional example of a fee page from FeeState’s first-page generator. A summary shows one-time fees of $425, recurring fees of $55 a month, one fee charged only when it applies, and a $1,450 refundable deposit. The one-time fees table lists a $350 move-in fee and a $75 key and fob fee, with a total of $425. That section is highlighted: With the one-time fees. Below it, the refundable security deposit of $1,450 has a section of its own, outside every fee total."
        caption="Fictional example, made by FeeState’s first-page generator from made-up fees. The $350 move-in fee is listed with the one-time fees and counted in their $425 total; the $1,450 refundable deposit has its own section, outside the totals."
      />

      <h2 id="local">Local rules</h2>
      <p>
        Under §35(d), home rule units, non-home rule municipalities and, for unincorporated areas,
        non-home rule counties may regulate rental fees, as long as their rules are no less strict than
        the section. <Cite>§35(d)</Cite>
      </p>
      <MoveInRules />
      <h3>Suburban Cook County</h3>
      <p>
        Move-in fees are allowed only within these conditions. <Cite>{cook.source ?? ''}</Cite>
      </p>
      <ul>
        {[...(cook.actions ?? []), ...(cook.confirm ?? [])].map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
      <p>
        The county ordinance does not apply in a municipality with its own qualifying ordinance, and it
        has its own exclusions: see the <Link href="/il/cook-county-rtlo/#move-in">Cook County page</Link>.
      </p>
      <h3>Chicago</h3>
      <p>
        {chicago.note} The <Link href="/il/chicago-rlto/">Chicago page</Link> says what FeeState checks
        there.
      </p>
      <p>Other municipalities may have their own rules, which FeeState does not check.</p>

      <h2 id="do">What to do</h2>
      <ul>
        <li>
          Write down what the move-in fee pays for, and take out any part that pays for a walk-through or
          for routine upkeep of the unit.
        </li>
        <li>
          For each lease §35 covers, state a non-optional move-in fee on the first page with its amount,
          and in the listing or on a page the listing links to.
        </li>
        <li>Keep a refundable security deposit apart from it: on its own line, outside the fee totals.</li>
        <li>
          In suburban Cook County, give the tenant the itemized list of estimated costs, keep the fee within
          the reasonable cost of the move-in expenses, and keep deposits within 1.5 months’ rent, whatever
          they are called.
        </li>
      </ul>

      <Questions faqs={MOVE_IN_FAQS} />

      <h2 id="related">Related pages</h2>
      <ul>
        <li>
          <Link href="/il/security-deposit/">Security deposits</Link>, which can be charged with a move-in fee.
        </li>
        <li>
          <Link href="/il/move-in-move-out-inspection-fee/">Move-in and move-out walk-through fees</Link>, which
          §35 does prohibit.
        </li>
        <li>
          <Link href="/il/first-page-disclosure/">First page of the lease</Link>: what goes on it and in which
          order.
        </li>
      </ul>
    </>
  );
}

export const moveInFeePage: ContentPage = {
  slug: 'move-in-fee',
  group: 'more',
  title: 'Illinois Move-In Fees Under the 2027 Rental Fee Law',
  description:
    'Illinois §35 does not ban or cap move-in fees or bar charging one with a deposit. A non-optional move-in fee goes on the first page and in the listing.',
  h1: 'Move-in fees under the 2027 Illinois rental fee law',
  lede: `Section 35 of the Illinois Landlord and Tenant Act does not ban or cap move-in fees, and it does not prohibit charging one together with a security deposit. A non-optional move-in fee must be on the first page of the lease and in the listing, and what it pays for still matters. ${LEDE_SCOPE}`,
  short: 'Move-in fees',
  updated: ADDED,
  published: ADDED,
  faqs: MOVE_IN_FAQS,
  aboutLaws: [cookLaw, chicagoLaw],
  Body: MoveInBody,
};

const UTILITY_FAQS = [
  {
    q: 'Can Illinois landlords charge tenants for utilities in 2027?',
    a: 'Section 35 of 765 ILCS 705/35 does not list utility charges among the fees it prohibits in §35(c)(2)–(11), and it sets no amount for them. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. The lease disclosure or the listing must state whether utilities are included in the rent, and a non-optional utility fee goes on the first page of the lease.',
  },
  {
    q: 'Does the lease have to say whether rent includes utilities?',
    a: 'Section 35(b)(2) of 765 ILCS 705/35 requires the lease disclosure or the listing to state whether utilities are included in the rent. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. FeeState’s first-page generator adds a utilities line naming what the rent includes and what the tenant pays, and its listing check looks for that statement in the ad.',
  },
  {
    q: 'Can a utility fee include maintenance costs?',
    a: 'Section 35(c)(9) of 765 ILCS 705/35 bars a fee for routine, ordinary maintenance and upkeep, and §35(e) bars renaming a fee to avoid the section. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. For a utility charge that also pays for that upkeep, FeeState treats the upkeep part as prohibited and checks the rest as a utility charge.',
  },
];

function UtilityBody() {
  return (
    <>
      <h2 id="rule">What §35 says about utilities</h2>
      <p>Section 35 asks two separate things about utilities.</p>
      <ul>
        <li>
          <strong>Whether the rent includes utilities.</strong> The lease disclosure or the listing must
          state whether utilities are included in the rent. <Cite>§35(b)(2)</Cite> The statement is
          required separately from any utility fee.
        </li>
        <li>
          <strong>A utility fee you charge.</strong> A charge for utilities is not one of the fees
          §35(c)(2)–(11) prohibits, and the section sets no amount for it. <Cite>§35(c)</Cite> Like any
          non-optional fee, a non-optional one must be explicitly stated on the first page of the lease,
          and a tenant is not liable for a fee that is not stated there. <Cite>§35(b)</Cite> Non-optional
          fees must also be disclosed clearly and conspicuously in the listing, or on a web page the
          listing links to, when the unit is listed. <Cite>§35(b)(1)</Cite>
        </li>
      </ul>
      <p>
        Section 35 does not define “non-optional”. A utility charge billed to every unit, such as a monthly
        trash or water and sewer charge, is one the tenant cannot decline while still renting the unit on
        the same terms, so FeeState treats it as non-optional.
      </p>
      <p>
        Section 35 does not say how utility costs may be measured, divided among units or billed, or what
        they may cost. Other laws and local ordinances may deal with utility billing; FeeState does not
        check them.
      </p>

      <CheckerCta state="il" slug="utility-fee" />

      <h2 id="first-page">How FeeState shows utilities on the fee page</h2>
      <p>
        The <Link href="/il/first-page-disclosure/">first-page generator</Link> does both things. It lists a
        non-optional utility charge, such as a monthly trash charge, with the recurring fees and counts it
        in their total, and it adds a utilities line saying what the rent includes and what the tenant
        pays. Section 35 does not prescribe this format; it is FeeState’s.
      </p>
      <FeePageDemo
        focus="utilities"
        tag="Utilities line"
        label="Fictional example of a fee page from FeeState’s first-page generator. A summary shows one-time fees of $425, recurring fees of $55 a month, one fee charged only when it applies, and a $1,450 refundable deposit. The recurring fees table lists a $35 pet fee and $20 a month for trash and recycling, with a total of $55 a month. Below it, a utilities line reads: Rent includes: water, sewer. Tenant pays: electric, gas, internet. That line is highlighted: Utilities line."
        caption="Fictional example, made by FeeState’s first-page generator from made-up fees. The $20 monthly trash and recycling charge is listed with the recurring fees; the utilities line says what the rent includes and what the tenant pays."
      />

      <h2 id="listing">In the listing</h2>
      <p>
        When the unit is listed, a non-optional utility fee goes in the listing or on a page it links to.{' '}
        <Cite>§35(b)(1)</Cite> The lease disclosure or the listing must say whether utilities are
        included in the rent. <Cite>§35(b)(2)</Cite> The{' '}
        <Link href="/il/listing-disclosure/">listing check</Link> looks for a statement about utilities in
        the ad text and says so when it finds none; it cannot tell whether the statement is complete.
      </p>

      <h2 id="name">The name does not decide</h2>
      <p>
        A landlord may not rename a fee to avoid the section. <Cite>§35(e)</Cite> A “utility” or “service”
        charge that pays for routine, ordinary maintenance and upkeep is a prohibited fee under another
        name. <Cite>§35(c)(9)</Cite> Section 35 does not say how to split a charge that covers several
        things; our reading is that the part paying for a prohibited item is prohibited. See{' '}
        <Link href="/il/routine-maintenance-fee/">routine maintenance fees</Link>.
      </p>

      <h2 id="do">What to do</h2>
      <ul>
        <li>
          Decide what the rent includes, and state it in the lease disclosure or the listing. FeeState’s
          first-page generator puts it on the fee page; the listing check looks for it in the ad.
        </li>
        <li>For each utility charge you bill, write down what it covers and whether every tenant must pay it.</li>
        <li>
          State each non-optional one on the first page of each lease §35 covers, with its amount and how
          often it is charged, and in the listing or a page it links to.
        </li>
        <li>Take out any part of a utility charge that pays for routine upkeep.</li>
        <li>Check the other laws and local rules on utility billing that apply to your property.</li>
      </ul>

      <Questions faqs={UTILITY_FAQS} />

      <h2 id="related">Related pages</h2>
      <ul>
        <li>
          <Link href="/il/listing-disclosure/">Listings</Link>: what the ad has to show.
        </li>
        <li>
          <Link href="/il/first-page-disclosure/">First page of the lease</Link>, with the utilities line.
        </li>
        <li>
          <Link href="/il/amenity-fee/">Amenity fees</Link>, such as parking and storage.
        </li>
      </ul>
    </>
  );
}

export const utilityFeePage: ContentPage = {
  slug: 'utility-fee',
  group: 'more',
  title: 'Illinois Utility Charges Under the 2027 Rental Fee Law',
  description:
    'Illinois §35 does not ban utility charges, but the lease or listing must say if rent includes utilities, and a non-optional utility fee goes on the first page.',
  h1: 'Utility charges under the 2027 Illinois rental fee law',
  lede: `Section 35 does not prohibit charging tenants for utilities, and it sets no amount. It does require the lease disclosure or the listing to state whether utilities are included in the rent, and a non-optional utility fee must be on the first page of the lease. ${LEDE_SCOPE}`,
  short: 'Utility charges',
  updated: ADDED,
  published: ADDED,
  faqs: UTILITY_FAQS,
  Body: UtilityBody,
};

const PET_FAQS = [
  {
    q: 'Can Illinois landlords charge pet fees or pet rent in 2027?',
    a: 'Section 35 of 765 ILCS 705/35 does not list pet fees or monthly pet rent among the fees it prohibits in §35(c)(2)–(11), and it sets no cap on them. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. A non-optional pet fee must be stated on the first page of the lease and in the listing. Other laws govern charges for assistance animals.',
  },
  {
    q: 'Does a pet fee have to be on the first page of the lease?',
    a: 'Section 35(b) of 765 ILCS 705/35 requires every non-optional fee on the first page of the lease, and a tenant is not liable for a fee not stated there; the section does not define non-optional. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. FeeState treats a pet fee or pet rent the lease charges a tenant who keeps a pet as non-optional for that tenant.',
  },
  {
    q: 'Is a pet deposit a fee?',
    a: 'Section 35 of 765 ILCS 705/35 does not expressly say whether a refundable deposit is a fee, and §35(e) bars renaming a fee to avoid the section. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. FeeState shows a refundable pet deposit like a security deposit, outside the fee totals, treats a non-refundable one as a fee, and counts pet deposits toward suburban Cook County’s deposit cap.',
  },
];

function PetBody() {
  const cook = layer('cook').limits.deposit!;
  return (
    <>
      <h2 id="rule">What §35 says about pet fees</h2>
      <p>
        Pet fees and monthly pet rent are not among the prohibited fees in §35(c)(2)–(11), and the section
        sets no cap on them. <Cite>§35(c)</Cite> What it asks is disclosure. Every non-optional fee,
        one-time or recurring, must be explicitly stated on the first page of the lease, and a tenant is not
        liable for a fee that is not stated there. <Cite>§35(b)</Cite> Non-optional fees must also be
        disclosed clearly and conspicuously in the listing, or on a web page the listing links to, when the
        unit is listed. <Cite>§35(b)(1)</Cite>
      </p>
      <p>
        <strong>Non-optional</strong> is not defined in the statute. This site reads it as a fee the tenant
        cannot decline while still renting the unit on the same terms. A tenant who keeps a pet cannot
        decline the pet fee or pet rent the lease sets for it, so FeeState treats that charge as
        non-optional for that tenant and lists it on the first page of that tenant’s lease. In the listing,
        FeeState recommends showing it with what it applies to, for example $35 a month per pet.
      </p>

      <CheckerCta state="il" slug="pet-fee" />

      <h2 id="first-page">How FeeState lists it on the fee page</h2>
      <p>
        The <Link href="/il/first-page-disclosure/">first-page generator</Link> lists monthly pet rent with
        the recurring fees, and a one-time pet fee with the one-time fees, and counts each in its total.
        Section 35 does not prescribe this layout; it is FeeState’s.
      </p>
      <FeePageDemo
        focus="recurring"
        tag="Pet fee, per month"
        label="Fictional example of a fee page from FeeState’s first-page generator. A summary shows one-time fees of $425, recurring fees of $55 a month, one fee charged only when it applies, and a $1,450 refundable deposit. The one-time fees table lists a $350 move-in fee and a $75 key and fob fee. The recurring fees table lists a $35 pet fee and $20 a month for trash and recycling, with a total of $55 a month. That section is highlighted: Pet fee, per month."
        caption="Fictional example, made by FeeState’s first-page generator from made-up fees. The $35 monthly pet fee is listed with the recurring non-optional fees and counted in their $55 monthly total."
      />

      <h2 id="deposit">Pet deposits</h2>
      <p>
        Section 35 does not expressly say whether a refundable deposit is a fee, and a landlord may not
        rename a fee to avoid the section. <Cite>§35(e)</Cite> So FeeState treats a refundable pet deposit
        like a security deposit, on its own line outside the fee totals, and treats a non-refundable charge
        called a pet deposit as a fee, checked by what it pays for. See{' '}
        <Link href="/il/security-deposit/">security deposits</Link>.
      </p>
      <p>
        In suburban Cook County, a security deposit may not be more than {cook.months} times the monthly
        rent, whatever it is called. <Cite>{cook.source ?? ''}</Cite> FeeState counts a pet deposit and the
        security deposit together against that cap.
      </p>

      <h2 id="name">The name does not decide</h2>
      <p>
        A landlord may not rename a fee to avoid the section. <Cite>§35(e)</Cite> If a pet charge pays for
        an item on the prohibited list, such as routine, ordinary maintenance and upkeep, that part is a
        prohibited fee under another name. <Cite>§35(c)(9)</Cite> A charge for pest treatment is checked
        under §35(c)(10), by whether the tenant contributed to the infestation: see{' '}
        <Link href="/il/pest-control-fee/">pest control fees</Link>.
      </p>

      <h2 id="assistance">Assistance animals</h2>
      <p>
        This page is about pets. Charges for assistance animals, including service animals, are governed by
        other laws, such as fair housing laws. This page does not cover them, and FeeState does not check
        them.
      </p>
      <p>
        Local ordinances may have their own rules on pets and pet charges. Apart from counting pet deposits
        toward suburban Cook County’s deposit cap, FeeState does not check them.
      </p>

      <h2 id="do">What to do</h2>
      <ul>
        <li>List each pet charge: a one-time pet fee, monthly pet rent, or a refundable or non-refundable deposit.</li>
        <li>
          For each lease §35 covers where the tenant keeps a pet, state the pet fee or pet rent on the first
          page, with its amount and how often it is charged.
        </li>
        <li>FeeState recommends showing it in the listing, or a page the listing links to, with what it applies to.</li>
        <li>
          Show a refundable pet deposit on its own line, outside the fee totals; in suburban Cook County, keep
          all deposits together within {cook.months} months’ rent.
        </li>
        <li>For an assistance animal, check the laws that govern it before charging anything.</li>
      </ul>

      <Questions faqs={PET_FAQS} />

      <h2 id="related">Related pages</h2>
      <ul>
        <li>
          <Link href="/il/amenity-fee/">Amenity fees</Link>: required or optional, and what each pays for.
        </li>
        <li>
          <Link href="/il/security-deposit/">Security deposits</Link>, and the laws that cap them.
        </li>
        <li>
          <Link href="/il/listing-disclosure/">Listings</Link>: what the ad has to show.
        </li>
      </ul>
    </>
  );
}

export const petFeePage: ContentPage = {
  slug: 'pet-fee',
  group: 'more',
  title: 'Illinois Pet Fees and Pet Rent Under the 2027 Fee Law',
  description:
    'Illinois §35 does not ban pet fees or pet rent. A non-optional pet fee goes on the lease’s first page and in the listing; a refundable deposit stays apart.',
  h1: 'Pet fees and pet rent under the 2027 Illinois rental fee law',
  lede: `Pet fees and monthly pet rent are not among the fees §35 prohibits, and the section sets no cap on them. What it asks is disclosure: a non-optional pet fee goes on the first page of the lease and in the listing. Charges for assistance animals are governed by other laws. ${LEDE_SCOPE}`,
  short: 'Pet fees',
  updated: ADDED,
  published: ADDED,
  faqs: PET_FAQS,
  aboutLaws: [cookLaw],
  Body: PetBody,
};

// ---------- renters insurance, added on 2026-11-28 ----------
// Section 35 does not mention insurance, and the rules data has no insurance category: the user chose
// the page without a checker category (2026-11-28), so a charge for coverage can only be entered under
// "Other, or not sure" and stays unchecked. The page says what §35 does not say, applies the general
// fee rules the other guides already restate (il-705-35-b-*, the prohibited list, il-705-35-e-
// substance) to a charge the landlord bills, and marks FeeState's recommendations as such. Published
// after the review of November 26, 2026, which therefore does not cover it; reviewed by an Illinois-
// licensed attorney on 2026-12-03 with the three guides above (REVIEW_STEPS `pages`).

const INSURANCE_ADDED = '2026-11-28';

const INSURANCE_FAQS = [
  {
    q: 'Can an Illinois landlord require renters insurance?',
    a: 'Section 35 of 765 ILCS 705/35, the 2027 rental fee law, does not mention renters insurance. It does not require tenants to carry it, it does not say whether a lease may require it, and insurance is not among the fees it prohibits in §35(c)(2)–(11). Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. Other laws and local ordinances may bear on the question.',
  },
  {
    q: 'Can a landlord charge tenants a fee for renters insurance?',
    a: 'A charge the landlord bills for insurance coverage is not among the fees §35(c)(2)–(11) of 765 ILCS 705/35 prohibits, and Section 35 sets no cap on it. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. A non-optional one must be stated on the first page of the lease and in the listing; a tenant is not liable for a fee not stated there.',
  },
  {
    q: 'Does a renters insurance requirement go on the first page of the lease?',
    a: 'Section 35(b) of 765 ILCS 705/35 requires every non-optional fee on the first page of the lease, but it does not say whether a premium the tenant pays an insurance company is a fee. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. FeeState treats a charge the landlord bills for coverage as a fee and recommends stating it there, with its amount.',
  },
];

function InsuranceBody() {
  return (
    <>
      <h2 id="rule">What §35 says about renters insurance</h2>
      <p>
        Section 35 does not mention renters insurance. It does not require tenants to carry a policy, and it
        does not say whether a lease may require one. Insurance is not among the ten fees §35(c)(2)–(11)
        prohibits. <Cite>§35(c)</Cite>
      </p>
      <p>
        What the section regulates is fees. Every non-optional fee, one-time or recurring, must be explicitly
        stated on the first page of the lease, and a tenant is not liable for a fee that is not stated there.{' '}
        <Cite>§35(b)</Cite> Non-optional fees must also be disclosed clearly and conspicuously in the listing
        for the unit, or on a web page the listing links to, when the unit is listed. <Cite>§35(b)(1)</Cite> A
        landlord may not rename a fee to avoid the section; what the fee actually covers decides.{' '}
        <Cite>§35(e)</Cite>
      </p>
      <p>
        So what §35 asks depends on who bills the tenant for the coverage, and on whether the tenant can
        decline the charge.
      </p>
      <InsuranceDecision />

      <h2 id="tenant-policy">A policy the tenant buys</h2>
      <p>
        A lease may require the tenant to buy a renters policy from an insurance company and show proof of
        it. Section 35 does not mention a lease term like this. It does not say whether the premium a tenant
        pays an insurance company is a fee under the section, and it neither prohibits nor caps such a
        premium. FeeState’s tools check the fees a landlord charges; they do not check an insurance
        requirement.
      </p>
      <p>
        Other laws and local ordinances may bear on what a lease can require. FeeState does not check them.
      </p>

      <h2 id="landlord-charge">A charge the landlord bills for coverage</h2>
      <p>
        A landlord may instead bill tenants for coverage it arranges: a monthly charge for a policy or program
        the landlord provides, sometimes only for tenants who do not show a policy of their own. FeeState
        treats a charge like this as a fee. It is not one of the fees §35(c)(2)–(11) prohibits, and the
        section sets no amount for it. <Cite>§35(c)</Cite>
      </p>
      <p>
        <strong>Non-optional</strong> is not defined in the statute. This site reads it as a fee the tenant
        cannot decline while still renting the unit on the same terms.
      </p>
      <ul>
        <li>
          <strong>Charged to every tenant.</strong> FeeState treats it as non-optional. For a lease §35
          covers, state it on the first page with its amount and how often it is charged, and put it in the
          listing or on a page the listing links to. <Cite>§35(b)</Cite> <Cite>§35(b)(1)</Cite>
        </li>
        <li>
          <strong>Avoidable by showing a policy of their own.</strong> Section 35 does not say whether a
          charge like this is non-optional. The second sentence of §35(b)
          says a tenant is not liable for “a fee” not stated on the first page, so whether a charge left off
          the first page can be collected is not assured. FeeState recommends treating it as non-optional:
          state it on the first page with its amount and how the tenant can avoid it, and put it in the
          listing.
        </li>
        <li>
          <strong>Truly optional</strong> (coverage offered to a tenant whose lease does not require any):
          Section 35 does not say how optional fees are set out. FeeState recommends listing it, with its price,
          in a separate, clearly labelled section of the fee page if the tenant takes it, as for{' '}
          <Link href="/il/amenity-fee/#required">optional amenity fees</Link>.
        </li>
      </ul>

      <h2 id="name">The name does not decide</h2>
      <p>
        A landlord may not rename a fee to avoid the section. <Cite>§35(e)</Cite> A charge called insurance is
        checked by what it actually pays for. If part of it pays for an item on the prohibited list, such as
        routine, ordinary maintenance and upkeep, that part is a prohibited fee under another name.{' '}
        <Cite>§35(c)(9)</Cite> Section 35 does not say how to split a charge that covers several things; our
        reading, as for <Link href="/il/admin-fee/">administrative fees</Link>, is that the part paying for a
        prohibited item is prohibited.
      </p>

      <h2 id="checker">In the fee checker</h2>
      <p>
        The fee checker sorts fees by what they pay for, and it has no category for insurance. A charge for
        coverage entered under “Other, or not sure” is shown as not enough information. The first-page
        generator leaves a charge the checker holds off the fee page, and while any fee is held it states no
        totals. So FeeState cannot check a charge for coverage or put it on the fee page for you. The checker
        still checks the other fees on the list: take the insurance charge out before you make the fee page,
        then add it, with its amount in the totals, yourself.
      </p>

      <CheckerCta state="il" slug="renters-insurance" />

      <h2 id="do">What to do</h2>
      <ul>
        <li>Decide whether the lease requires insurance, and whether the tenant buys it or you bill for it.</li>
        <li>For a policy the tenant buys, write the requirement in the lease; FeeState does not check it.</li>
        <li>
          For a charge you bill, write down what it pays for, and take out any part that pays for an item on
          the prohibited list.
        </li>
        <li>
          For each lease §35 covers, state a non-optional charge on the first page with its amount and how
          often it is charged, and in the listing or a page it links to. FeeState recommends doing the same for
          a charge the tenant can avoid only by showing a policy of their own.
        </li>
        <li>Check the other laws and local rules that apply to your property.</li>
      </ul>

      <Questions faqs={INSURANCE_FAQS} />

      <h2 id="related">Related pages</h2>
      <ul>
        <li>
          <Link href="/il/amenity-fee/">Amenity fees</Link>: required or optional, and what each pays for.
        </li>
        <li>
          <Link href="/il/first-page-disclosure/">First page of the lease</Link>: what goes on it and in which
          order.
        </li>
        <li>
          <Link href="/il/listing-disclosure/">Listings</Link>: what the ad has to show.
        </li>
        <li>
          <Link href="/il/banned-fees/">The ten prohibited fees</Link>.
        </li>
      </ul>
    </>
  );
}

export const rentersInsurancePage: ContentPage = {
  slug: 'renters-insurance',
  group: 'more',
  title: 'Illinois Renters Insurance Requirements and the 2027 Fee Law',
  description:
    'Illinois §35 does not mention renters insurance. A charge the landlord bills for coverage is checked like any fee: a non-optional one goes on the first page.',
  h1: 'Renters insurance and the 2027 Illinois rental fee law',
  lede: `Section 35 of the Illinois Landlord and Tenant Act does not mention renters insurance: it does not require tenants to carry it or say whether a lease may require it, and insurance is not among the fees it prohibits. What it regulates is fees, so a charge the landlord bills for coverage is checked like any other fee. ${LEDE_SCOPE}`,
  short: 'Renters insurance',
  updated: INSURANCE_ADDED,
  published: INSURANCE_ADDED,
  faqs: INSURANCE_FAQS,
  Body: InsuranceBody,
};

export const feeGuidePages: ContentPage[] = [
  lateFeePage,
  securityDepositPage,
  moveInFeePage,
  adminFeePage,
  amenityFeePage,
  utilityFeePage,
  petFeePage,
  rentersInsurancePage,
];
