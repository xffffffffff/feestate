import Link from 'next/link';
import { ComplianceSteps } from '@/components/FeeFigures';
import type { ContentPage } from '../types';
import { Cite } from './pages-law';

// "Illinois HB 3564 compliance for landlords" (user 2026-11-24): the work in the order it comes up,
// with the free tool for each step. The explainer (/il/hb-3564/) says what the law is; the checklist
// (/il/compliance-checklist/) is the printable list; this page is the plan between them, and links
// to both. "Compliance" is the name of the task only: the site has no "compliant" state, and nothing
// here says a lease meets the law. Statements of law restate the FAQ and the guides (same wording).

const UPDATED = '2026-11-24';

const SCOPE =
  'Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units.';

const FAQS = [
  {
    q: 'When do Illinois landlords have to follow HB 3564?',
    a: 'Section 35 of 765 ILCS 705/35, added by HB 3564, applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. Public Act 104-0479 still prints July 1, 2026 in its Section 99; Public Act 104-0514 moved the date to January 1, 2027. A lease entered into before then is not reached retroactively.',
  },
  {
    q: 'Does HB 3564 apply to a lease renewal?',
    a: 'A new lease agreement entered into after January 1, 2027, including one entered into at renewal, is covered by Section 35 of 765 ILCS 705/35 unless the unit is in owner-occupied premises with six or fewer units. Section 35 does not separately address automatic renewals or renewal options: check the lease terms and what the parties agreed, and record the date each agreement is entered into.',
  },
  {
    q: 'What happens if a landlord does not follow HB 3564?',
    a: 'Under Section 35(f) of 765 ILCS 705/35, a person who claims a violation can bring a civil action, and a court can award injunctive relief, monetary relief, attorney’s fees and costs. Section 35(b) requires every non-optional fee to be stated explicitly on the first page, and a tenant is not liable for a fee omitted from it. Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units.',
  },
  {
    q: 'Does a FeeState check mean my lease meets HB 3564?',
    a: 'No. A result such as “No issue found in this check” covers only the provisions the check lists, for the answers you gave; it says nothing about the rest of the lease or about laws FeeState does not check. Section 35 of 765 ILCS 705/35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. For a specific lease, ask an Illinois landlord-tenant attorney.',
  },
];

export const complianceStepsPage: ContentPage = {
  slug: 'hb-3564-compliance',
  group: 'core',
  title: 'Illinois HB 3564 Compliance for Landlords: Steps Before 2027',
  description:
    'What Illinois landlords need to do under HB 3564 for leases entered into after January 1, 2027: fees, the lease’s first page, listings, local rules, renewals.',
  h1: 'Illinois HB 3564 compliance for landlords: what to do, step by step',
  lede: `HB 3564 added Section 35 to the Illinois Landlord and Tenant Act. It limits some rental fees and says where every non-optional fee has to be disclosed. ${SCOPE} Here is the work in the order it comes up, with the free tool for each step.`,
  short: 'HB 3564 steps for landlords',
  updated: '2026-11-26',
  published: UPDATED,
  faqs: FAQS,
  Body: () => (
    <>
      <ComplianceSteps />

      <h2 id="covered">Step 1: Check which leases are covered</h2>
      <p>
        Section 35 applies to residential lease agreements entered into after January 1, 2027. It is
        not retroactive: a lease entered into earlier is not reached. A new lease agreement entered into
        after that date, including one entered into at renewal, is covered. <Cite>§35(e)</Cite>
      </p>
      <p>
        The section does not apply to dwelling units in owner-occupied premises containing six or fewer
        units; both conditions are needed. Local ordinances may still apply to exempt properties.{' '}
        <Cite>§35(e)</Cite> Record the date each agreement is entered into: the move-in date alone does
        not decide coverage. See <Link href="/il/faq/#existing-leases">leases signed before the law applies</Link>.
      </p>

      <h2 id="fees">Step 2: List every fee and check what it pays for</h2>
      <p>
        An application fee, background checks included, may not be more than $50, with a narrow
        exception for a third-party background check. <Cite>§35(c)(1)</Cite> Ten other fees are
        prohibited, among them fees for renewing the lease, routine upkeep of the unit and contacting
        the building owner or property manager about maintenance or service, lease questions, or another
        matter directly related to the tenancy. <Cite>§35(c)</Cite> A landlord may not rename a fee to
        avoid the section. <Cite>§35(e)</Cite> So identify what each fee pays for, then check the
        conditions in the subsection that covers it.
      </p>
      <p>
        The <Link href="/il/#checker">fee checker</Link> asks what each fee pays for and gives the
        section behind every result. See also <Link href="/il/banned-fees/">the prohibited fees</Link>,{' '}
        <Link href="/il/application-fee/">the application fee cap</Link>, and the guides to{' '}
        <Link href="/il/late-fee/">late fees</Link>, <Link href="/il/security-deposit/">security deposits</Link>,{' '}
        <Link href="/il/admin-fee/">administrative fees</Link> and <Link href="/il/amenity-fee/">amenity fees</Link>.
      </p>
      <p className="checker-cta no-print" data-nontext="">
        <Link className="btn" href="/il/#checker">
          Start the fee checker
        </Link>
        <span className="small muted">Free, no account. Your fee list stays in your browser.</span>
      </p>

      <h2 id="first-page">Step 3: Put every non-optional fee on the first page of the lease</h2>
      <p>
        Every non-optional fee, one-time or recurring, must be explicitly stated on the first page of
        the lease. A tenant is not liable for a fee that is not stated there. <Cite>§35(b)</Cite> Listing
        a fee on the first page does not override a prohibition in §35(c).
      </p>
      <p>
        The <Link href="/il/first-page-disclosure/#tool">first-page generator</Link> builds the fee
        page from your checked list. How it sets out fees charged only when something happens and a
        refundable deposit, and where the fee page goes in the lease, is explained on{' '}
        <Link href="/il/first-page-disclosure/">the first-page guide</Link>.
      </p>

      <h2 id="listing">Step 4: Disclose the same fees in your listings</h2>
      <p>
        Non-optional fees must be disclosed clearly and conspicuously in the listing for the unit, or on
        a web page the listing links to, when the unit is listed. <Cite>§35(b)(1)</Cite> The lease
        disclosure or the listing must also state{' '}
        <Link href="/il/utility-fee/">whether utilities are included in the rent</Link>.{' '}
        <Cite>§35(b)(2)</Cite> Paste the ad text into the{' '}
        <Link href="/il/listing-disclosure/">listing check</Link> to see which fee and utility wording it
        finds; check a linked page and the published layout yourself.
      </p>

      <h2 id="local">Step 5: Check local rules for the property</h2>
      <p>
        Under §35(d), home rule units, non-home rule municipalities and, for unincorporated areas,
        non-home rule counties may regulate rental fees, as long as their rules are no less strict than
        the section. <Cite>§35(d)</Cite> Chicago and suburban Cook County limit late fees and regulate
        deposits: see <Link href="/il/chicago-rlto/">Chicago</Link> and{' '}
        <Link href="/il/cook-county-rtlo/">Cook County</Link>. In the fee checker, choose the location and
        say whether the ordinance covers the unit; if coverage is uncertain, the checker shows the limits
        on the assumption that it does.
      </p>

      <h2 id="renewals">Step 6: Renewals, and keeping records</h2>
      <p>
        Run the same steps for every new lease agreement entered into at renewal. A fee or fine for
        renewing or modifying a lease is itself prohibited. <Cite>§35(c)(3)</Cite> Keep the listing as
        published, the signed lease and dated bills and receipts.
      </p>
      <p>
        If a tenant questions a fee, start with{' '}
        <Link href="/il/faq/#tenant-questioned-fee">what to check first</Link>. A person who claims a
        violation can bring a civil action; a court can award injunctive relief, monetary relief,
        attorney’s fees and costs. <Cite>§35(f)</Cite>
      </p>

      <h2 id="limits">What these steps do not cover</h2>
      <p>
        FeeState checks the rules listed on the <Link href="/il/methodology/">methodology page</Link>. A
        result such as “No issue found in this check” covers only those rules, for the answers you gave;
        there is no result that says a lease as a whole meets the law. Other Illinois statutes, other
        local ordinances and the rest of the lease are outside these checks. For a specific lease, talk
        to an Illinois landlord-tenant attorney.
      </p>

      <h2 id="questions">Questions landlords ask</h2>
      {FAQS.map((f) => (
        <div key={f.q}>
          <h3 style={{ fontSize: '1.05rem' }}>{f.q}</h3>
          <p>{f.a}</p>
        </div>
      ))}

      <h2 id="related">Related pages</h2>
      <ul>
        <li>
          <Link href="/il/hb-3564/">HB 3564 explained</Link>: what the law says, its timeline and who is
          exempt.
        </li>
        <li>
          <Link href="/il/compliance-checklist/">Printable checklist</Link>: the same work as a list to
          tick off.
        </li>
        <li>
          <Link href="/il/faq/">FAQ</Link>: the limits that were proposed but not enacted, and other
          common questions.
        </li>
      </ul>
    </>
  ),
};
