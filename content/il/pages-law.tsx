import Link from 'next/link';
import { BannedFeesTable } from '@/components/BannedFeesTable';
import { CheckerCta } from '@/components/CheckerCta';
import { VideoFigure } from '@/components/VideoFigure';
import { checkerHref } from '@/lib/checkerPrefill';
import type { ContentPage } from '../types';
import { citationUrl } from './citations';
import { INTRO_VIDEO, INTRO_VIDEO_CAPTION } from './video';

const UPDATED = '2026-11-18';

/** A citation. Links to the official text when we have it on file. */
export function Cite({ children }: { children: React.ReactNode }) {
  const url = typeof children === 'string' ? citationUrl(children) : null;
  return url ? (
    <a className="cite" href={url} rel="noopener noreferrer">
      {children}
    </a>
  ) : (
    <span className="cite">{children}</span>
  );
}

export const lawPage: ContentPage = {
  slug: 'hb-3564',
  title: 'Illinois HB 3564: The 2027 Rental Fee Law Explained',
  description:
    'Illinois HB 3564, for covered leases entered into after January 1, 2027: fee disclosure, ten prohibited fees, the $50 application fee cap and its exception.',
  h1: 'Illinois HB 3564: what the 2027 rental fee law requires of landlords',
  lede: 'HB 3564 adds a new Section 35 to the Landlord and Tenant Act, headed “Rental fee transparency and limitations”. It applies to residential lease agreements entered into after the January 1, 2027 effective date. Here is what it requires, who it covers, and what it leaves alone.',
  short: 'HB 3564 explained',
  updated: '2026-12-05',
  video: INTRO_VIDEO,
  Body: () => (
    <>
      <h2 id="summary">The short version</h2>
      <ul>
        <li>
          <strong>State every non-optional fee on the first page of the lease.</strong> A tenant
          is not liable for a fee that is not stated there. <Cite>§35(b)</Cite>
        </li>
        <li>
          <strong>Disclose non-optional fees in the listing</strong>, or on a page the listing links
          to. <Cite>§35(b)(1)</Cite>
        </li>
        <li>
          <strong>Say whether rent includes utilities</strong>, in the lease disclosure or the
          listing. <Cite>§35(b)(2)</Cite>
        </li>
        <li>
          <strong>Application fees are capped at $50</strong>, background checks included, with one
          narrow exception for third-party background checks. <Cite>§35(c)(1)</Cite>
        </li>
        <li>
          <strong>Ten kinds of fees are prohibited</strong>, including lease renewal fees, fees
          for after-hours maintenance requests and routine maintenance fees.{' '}
          <Cite>§35(c)(2)-(11)</Cite>
        </li>
        <li>
          <strong>Renaming a fee does not help.</strong> What a fee covers is what counts.{' '}
          <Cite>§35(e)</Cite>
        </li>
        <li>
          <strong>Tenants can sue</strong> for an injunction, monetary relief, attorney’s fees and
          costs.{' '}
          <Cite>§35(f)</Cite>
        </li>
      </ul>
      <VideoFigure video={INTRO_VIDEO} caption={INTRO_VIDEO_CAPTION} />

      <h2 id="timeline">Timeline, and why you will see two effective dates</h2>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th style={{ width: 150 }}>Date</th>
              <th>What happened</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>June 26, 2026</td>
              <td>
                HB 3564 became Public Act 104-0479. A companion law, HB 5234 (Public Act 104-0514),
                took effect the same day and moved HB 3564’s effective date.
              </td>
            </tr>
            <tr>
              <td>July 1, 2026</td>
              <td>
                The date still printed in Section 99 of Public Act 104-0479. It is no longer the
                effective date.
              </td>
            </tr>
            <tr>
              <td>
                <strong>January 1, 2027</strong>
              </td>
              <td>
                <strong>The effective date</strong>, as changed by Public Act 104-0514. The ILCS page
                for the section lists it as effective 1-1-27.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        If you read an article that says the law took effect on July 1, 2026, it was written from
        the original act and has not been updated.
      </p>

      <h2 id="who">Which leases are covered</h2>
      <p>
        The section applies to residential leases entered into after the effective date. It does
        not reach back to a lease you signed earlier. A new lease agreement entered into after the
        effective date, including one entered into at renewal, is covered unless the exemption
        applies, so for most landlords the practical deadline is the next renewal. Section 35 does
        not separately address automatic continuation of an existing lease. <Cite>§35(e)</Cite>
      </p>
      <p>Whether a new agreement was entered into is a question of general Illinois lease law:</p>
      <ul>
        <li>
          A replacement lease signed at renewal, or a lease with materially renegotiated terms,
          points toward a new agreement, and so toward coverage.
        </li>
        <li>
          An automatic renewal, or a renewal option exercised under the old lease, may carry the
          old agreement forward.
        </li>
        <li>
          If the tenant stays after the lease ends and you accept monthly rent, a month-to-month
          tenancy generally arises. An established month-to-month tenancy does not become a new
          agreement each month.
        </li>
        <li>
          A clerical amendment is not a replacement lease. The ban on renewal fees in (c)(3) does
          not itself decide whether a new lease was entered into.
        </li>
      </ul>
      <p>
        Read the original lease and check what the parties actually agreed when it ended. Record
        the date each agreement was entered into: the move-in date alone does not decide coverage.
      </p>
      <div className="panel">
        <strong>A lease signed on January 1, 2027 itself</strong>
        The statute says “entered into after the effective date”. Some guides, including Legal Aid
        materials, describe it as “on or after”. Read literally, coverage starts with agreements
        entered into on January 2; no court or official interpretation has addressed January 1
        itself. Using the disclosure format on January 1 is the cautious course, and this tool flags
        agreements entered into that day as potentially covered.
      </div>

      <h2 id="exempt">Who is exempt</h2>
      <p>
        A property is exempt when <strong>both</strong> of these are true: the owner lives in the
        building, and the building has six or fewer units. An owner-occupied building with seven
        units is covered. A three-flat the owner does not live in is covered. <Cite>§35(e)</Cite>
      </p>
      <p>
        Even where the section does not apply, tenants can still ask about fees and utilities and
        ask for a written lease, and local ordinances may apply.
      </p>

      <h2 id="disclosure">The disclosure rules</h2>
      <p>
        Section 35(b) covers <em>non-optional</em> fees, both one-time and recurring. They must be
        explicitly stated on the first page of the lease, and disclosed clearly and conspicuously in
        the listing or on a web page the listing links to, from the time the unit is listed. The
        lease disclosure or the listing must also say{' '}
        <Link href="/il/utility-fee/">whether utilities are included in the rent</Link>.
      </p>
      <p>
        The statute does not define “non-optional”. This site reads it as a fee a tenant cannot
        decline while still renting the unit on the same terms. That is our reading, not statutory
        text.
      </p>
      <p>
        The statute does not require you to show the total rent next to the fees. Many templates
        put them side by side; that is a layout choice.
      </p>
      <p>
        The first-page requirement runs into another Illinois rule about the first page of a lease.
        See <Link href="/il/first-page-disclosure/">the first-page disclosure page</Link> for the
        conflict and what we know about it.
      </p>

      <h2 id="prohibited">The prohibited fees</h2>
      <p>
        Section 35(c) lists eleven items. The first is the application fee cap; the other ten are
        each written as a “fee or fine”, so calling a charge a fine does not take it outside the
        rule. The full list with examples is on{' '}
        <Link href="/il/banned-fees/">the prohibited fees page</Link>; the application fee cap has{' '}
        <Link href="/il/application-fee/">its own page</Link>.
      </p>

      <h2 id="not-banned">What the law leaves alone</h2>
      <p>
        <Link href="/il/security-deposit/">Security deposits</Link>,{' '}
        <Link href="/il/move-in-fee/">move-in fees</Link> and <Link href="/il/late-fee/">late fees</Link> are
        not on the prohibited list. This section
        sets no cap on any of them and does not stop a landlord from charging a deposit and a
        move-in fee together. Earlier drafts did; those provisions were removed. Non-optional
        move-in and late fees still have to be disclosed under (b). Section 35 does not expressly
        say whether a refundable deposit is a fee: show it on its own line, outside the fee totals.
        That is a statement about this section only: other Illinois statutes and local ordinances
        still apply. Suburban Cook County caps deposits at 1.5 months’ rent, for example, and the
        Mobile Home Landlord and Tenant Rights Act at one month’s rent in a park it covers (765
        ILCS 745/12(b)).
      </p>

      <h2 id="local">Local ordinances</h2>
      <p>
        Under §35(d), home rule units, non-home rule municipalities and, for unincorporated areas, non-home rule counties may regulate rental fees, as long as their rules
        are no less strict than this section. In practice that means Chicago’s RLTO and the Cook County RTLO sit on top of the state law:
        they can be stricter, and they are where deposit and late fee limits live. See{' '}
        <Link href="/il/chicago-rlto/">Chicago</Link> and{' '}
        <Link href="/il/cook-county-rtlo/">Cook County</Link>. <Cite>§35(d)</Cite>
      </p>

      <h2 id="remedies">What happens if a landlord gets it wrong</h2>
      <p>
        A person who claims a violation can bring a civil action. A court can award injunctive
        relief, monetary relief, attorney’s fees and costs. Separately, a non-optional fee that is
        not stated on the first page of the lease is one the tenant is not liable to pay.{' '}
        <Cite>§35(f)</Cite> <Cite>§35(b)</Cite>
      </p>

      <h2 id="name">A note on the name</h2>
      <p>
        The section’s heading in the statute is “Rental fee transparency and limitations”, so some
        guides call it Illinois’s rental fee transparency law. That is this section,{' '}
        <Cite>765 ILCS 705/35</Cite>.
      </p>
      <p>
        Illinois also passed a Junk Fee Ban Act aimed at businesses in general, such as hotels,
        ticket sellers and restaurants, which also has a January 2027 start date. It is a
        different law. This page is about the rental fee section of the Landlord and Tenant Act.
      </p>
    </>
  ),
};

export const bannedPage: ContentPage = {
  slug: 'banned-fees',
  title: 'Illinois Prohibited Rental Fees 2027: The §35(c) List',
  description:
    'Illinois §35(c) caps application fees at $50, subject to a third-party background-check exception, and prohibits ten specified fees or fines for covered leases.',
  h1: 'Rental fees Illinois landlords may not charge under the 2027 law',
  lede: 'Section 35(c) lists eleven items: (c)(1) caps application fees at $50, and (c)(2)–(11) prohibit ten fees. Below is each one with its subsection, in plain language, with the names these charges usually go by in leases.',
  short: 'Prohibited fees list',
  updated: '2026-11-24',
  Body: () => (
    <>
      <h2 id="list">The application fee cap and the ten prohibited fees</h2>
      <BannedFeesTable slug="il" />
      <p>
        Items (c)(2) to (c)(11) are each a “fee or fine”: a charge described as a fine or a penalty
        is covered in the same way as one described as a fee. Item (c)(1) is the application fee
        cap.
      </p>

      <h2 id="names">The names in the last column are examples, not tests</h2>
      <p>
        Under <Cite>§35(e)</Cite>, a landlord may not rename a fee to avoid the section. The
        question is always what the fee pays for. That cuts both ways:
      </p>
      <ul>
        <li>
          An “administrative fee” that in practice pays for processing renewals is a renewal fee,
          and prohibited.
        </li>
        <li>
          A fee whose name appears in the examples may be fine if it pays for something else. A
          “pest fee” for an infestation the tenant contributed to is not what (c)(10) prohibits; see{' '}
          <Link href="/il/pest-control-fee/">pest control fees</Link>.
        </li>
      </ul>
      <p>
        This is why the <Link href="/il/#checker">fee checker</Link> asks what each fee pays for and
        never decides from the name.
      </p>

      <h2 id="not-prohibited">Not prohibited, but must be disclosed</h2>
      <p>
        These charges are not among the items listed in (c). When they are non-optional, they must be on
        the first page of the lease and in the listing under <Cite>§35(b)</Cite>.
      </p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Charge</th>
              <th>Under this law</th>
              <th>What early drafts said</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <strong>Security deposit</strong>
              </td>
              <td>No cap in this section, and this section does not prohibit charging it together with a move-in fee.</td>
              <td>A cap, and a bar on charging a deposit and a move-in fee together. Removed.</td>
            </tr>
            <tr>
              <td>
                <strong>Move-in fee</strong>
              </td>
              <td>Not banned and not capped.</td>
              <td>A ban or cap. Removed.</td>
            </tr>
            <tr>
              <td>
                <strong>Late fee</strong>
              </td>
              <td>No statewide cap and no grace period in this section.</td>
              <td>A cap and a five-day grace period. Removed.</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        Local ordinances are a separate matter. <Link href="/il/chicago-rlto/">Chicago’s RLTO</Link>{' '}
        and the <Link href="/il/cook-county-rtlo/">Cook County RTLO</Link> have their own rules on
        deposits and late fees, and <Cite>§35(d)</Cite> lets local governments go further than the
        state law. Other Illinois statutes on security deposits also continue to apply.
      </p>

      <h2 id="still-allowed">Related things the section expressly preserves</h2>
      <ul>
        <li>
          <strong>Screening costs.</strong> (c)(2) prohibits add-on fees at application, and says it
          does not limit an application fee that covers the cost of screening, subject to the $50
          cap in (c)(1).
        </li>
        <li>
          <strong>Court costs.</strong> (c)(4) prohibits charging for an eviction notice or filing
          before a court grants an eviction order. The landlord can still recover court costs and
          filing fees.
        </li>
      </ul>
    </>
  ),
};

export const applicationPage: ContentPage = {
  slug: 'application-fee',
  title: 'Illinois Rental Application Fee Cap 2027: $50 Limit',
  description:
    'For Illinois leases entered into after January 1, 2027: the $50 application fee cap, the third-party background check exception, and reusable screening reports.',
  h1: 'The $50 rental application fee cap in Illinois',
  lede: 'For Illinois residential leases entered into after January 1, 2027, an application fee, including any background check, may not be more than $50. There is one exception, and it comes with a 14-day deadline. A separate section already limits screening fees when an applicant provides a qualifying reusable report.',
  short: '$50 application fee cap',
  updated: '2026-11-21',
  Body: () => (
    <>
      <h2 id="rule">The rule</h2>
      <p>
        A landlord may not charge an application fee of more than $50. The cap includes background
        checks: you cannot charge a $50 application fee plus a separate $30 screening fee.{' '}
        <Cite>§35(c)(1)</Cite>
      </p>
      <p>
        The cap is $50. Earlier versions of the bill proposed $20, and some published summaries
        still quote that figure.
      </p>

      <CheckerCta state="il" slug="application-fee" />

      <h2 id="reusable">When an applicant provides a reusable screening report</h2>
      <p>
        Check this before charging a screening fee. A separate section of the Landlord and Tenant
        Act, already in effect, says that if a prospective tenant provides a reusable tenant
        screening report that meets its requirements, the landlord may not charge that person a fee
        to access the report or an application screening fee.{' '}
        <Cite>765 ILCS 705/30</Cite>
      </p>
      <p>
        An application screening fee is a landlord’s request for a fee to cover the cost of
        obtaining information about a prospective tenant. For this rule to apply, the report must
        be:
      </p>
      <ul>
        <li>
          prepared within the previous 30 days by a consumer credit reporting agency, at the
          prospective tenant’s request and expense;
        </li>
        <li>
          made available to the landlord directly, or through a third-party website that meets the
          section’s conditions;
        </li>
        <li>free for the landlord to access and use; and</li>
        <li>a report that includes the screening criteria the landlord consistently uses.</li>
      </ul>
      <p>
        The section also says what the report has to contain, so read it before relying on a
        report. Neither that section nor §35 says how the two fit together. Our
        reading: when §30 applies, the $50 cap does not make those two fees chargeable.
      </p>
      <p>
        Keep three cases apart: an applicant who provides a qualifying report (no screening fee), an
        applicant who provides no report, and an applicant whose report you have not yet checked
        (hold the fee until you have). The fee checker asks how you treat applicants who provide a
        report, and gives no favourable result until you answer. It does not check whether a
        particular report qualifies.
      </p>

      <h2 id="exception">The exception for third-party background checks</h2>
      <p>
        A third-party background check may cost the applicant more than $50 only when all three of
        these are true:
      </p>
      <ol>
        <li>
          <strong>(A)</strong> The actual cost of the third-party service is more than $50.
        </li>
        <li>
          <strong>(B)</strong> The landlord pays for it up front.
        </li>
        <li>
          <strong>(C)</strong> The landlord bills the applicant within 14 days of the service and
          includes the provider’s receipt.
        </li>
      </ol>

      <h2 id="flow">How the exception works in practice</h2>
      <ol className="flow">
        <li>
          <strong>Is the total application charge $50 or less?</strong>
          Then the cap is met. Make sure there is no add-on charge on top of it (see below), and
          that the applicant has not provided a qualifying reusable report (see above): §30 can bar
          the fee whatever its amount.
        </li>
        <li>
          <strong>If it is more than $50, is the extra amount a third-party background check that
          actually costs more than $50?</strong>
          If not, reduce the fee to $50 or less. The exception is about the cost of a third-party
          service; it does not mention the landlord’s own time or overhead.
        </li>
        <li>
          <strong>Pay the screening provider yourself first.</strong>
          The exception requires the landlord to pay up front. Collecting the money from the
          applicant before you pay the provider does not fit it.
        </li>
        <li>
          <strong>Bill the applicant within 14 days of the service, with the provider’s receipt.</strong>
          Keep a dated copy of what you sent. Bill no more than the receipt shows: if you bill $80
          with a $65 receipt, the extra $15 has no support, and the $65 itself can be charged only
          with all three conditions met.
        </li>
        <li>
          <strong>Missed the 14 days?</strong>
          The background check fee is waived.
        </li>
      </ol>
      <div className="panel warn">
        <strong>The first-year eviction bar applies either way</strong>
        Under no circumstances can a third-party background check fee charged under this exception
        be a basis for eviction during the first year of the lease. That is true even when you
        billed it on time. The waiver and the eviction bar are about this background check fee; they
        are not a general rule about every application charge.
      </div>

      <h2 id="addons">Add-on fees at application</h2>
      <p>
        Separately, a landlord may not charge a fee ancillary to the application fee that is
        intended to duplicate screening costs or to bring in costs unrelated to screening. An
        “application processing fee” on top of the screening fee is the usual example, though here
        too the name does not decide it. The same subsection says it does not limit an application
        fee that covers the cost of screening. <Cite>§35(c)(2)</Cite> See{' '}
        <Link href="/il/application-add-on-fee/">application add-on fees</Link>.
      </p>

      <h2 id="listing">Does an application fee go in the listing?</h2>
      <p>
        The listing rule in <Cite>§35(b)(1)</Cite> covers non-optional fees and makes no exception
        for application fees. Because the statute does not define “non-optional”, we cannot say
        every application fee is caught, but the safe course is to state it in the listing. The fee
        checker does not check this for you.
      </p>

      <h2 id="records">What to keep on file</h2>
      <ul>
        <li>The provider’s receipt for each applicant, showing the actual cost.</li>
        <li>Proof that you paid the provider, with the date.</li>
        <li>The bill you sent the applicant, with the date sent and the receipt attached.</li>
      </ul>

      <h2 id="check">Check your own fee</h2>
      <p>
        The <Link href={checkerHref('il', 'application-fee')}>fee checker</Link> walks through these questions for your
        application fee and tells you which of the three conditions still needs confirming.
      </p>
    </>
  ),
};
