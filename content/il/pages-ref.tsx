import Link from 'next/link';
import { longDate, STATUS_LABEL } from '@/engine/format';
import { STATUS_ORDER } from '@/engine/types';
import { ilRuleset } from '@/rules/il';
import type { ContentPage } from '../types';
import { attorneyReviewRows, CHANGELOG, laterPageReviews, REVIEW_STEPS, siteIllinoisReview } from './changelog';
import { firstPagePage, listingPage } from './pages-disclosure';
import { feeGuidePages } from './pages-fees';
import { glossaryPage } from './pages-glossary';
import { cookDepositPage, lateFeeCalculatorPage } from './pages-tools';
import { applicationPage, Cite, lawPage } from './pages-law';
import { checklistPage, chicagoPage, cookPage, itemPages, packPage, tenantsPage } from './pages-phase2';
import { inlineText } from '@/lib/plainText';

export interface Faq {
  id: string;
  q: string;
  /** The answer's first sentence. It has to stand on its own when quoted. */
  short: string;
  a: React.ReactNode;
}

/**
 * Where an answer can be read alone, it carries the date rule and the exemption (Illinois attorney,
 * 2026-11-21, Q26).
 */
const SCOPE = 'Section 35 applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units.';

/** Shared with the home page, which shows a few of them. */
export const IL_FAQS: Faq[] = [
  {
    id: 'late-fee-cap',
    q: 'Does the 2027 law cap late fees in Illinois?',
    short: 'No. Section 35 sets no late fee cap and no grace period.',
    a: (
      <>
        An earlier draft had both; they were removed. FeeState treats a late fee the lease requires as
        non-optional, so it goes on the first page of the lease and in the listing, or on a page the
        listing links to. Chicago’s RLTO and the Cook County RTLO have their own late fee limits for
        the properties they cover. {SCOPE}
      </>
    ),
  },
  {
    id: 'move-in-fee',
    q: 'Are move-in fees banned or capped?',
    short: 'No. Section 35 does not ban or cap move-in fees.',
    a: (
      <>
        They are not on its prohibited list. A ban or cap appeared in earlier drafts and was removed. A non-optional{' '}
        <Link href="/il/move-in-fee/">move-in fee</Link> must be disclosed
        under <Cite>§35(b)</Cite>. {SCOPE}
      </>
    ),
  },
  {
    id: 'deposit-and-move-in',
    q: 'Can a landlord charge both a security deposit and a move-in fee?',
    short: 'Section 35 does not prohibit charging both.',
    a: (
      <>
        Several Senate amendments to the bill proposed a bar on charging both; the enacted text
        does not contain one. A non-optional move-in fee must be disclosed; a refundable deposit is best shown on
        its own line, outside the fee totals. Deposit rules in other Illinois statutes and in local
        ordinances continue to apply. {SCOPE}
      </>
    ),
  },
  {
    id: 'deposit-cap',
    q: 'Is there a cap on security deposits?',
    short: 'Section 35 sets no cap on security deposits.',
    a: (
      <>
        Other laws can. Suburban Cook County’s RTLO caps a deposit at 1.5 months’ rent, and the
        Mobile Home Landlord and Tenant Rights Act caps it at one month’s rent for a lease in a
        mobile home park it covers (765 ILCS 745/12(b)). Deposit handling is governed by other
        Illinois statutes and, in Chicago and Cook County, by the RLTO and RTLO. On the first page,
        show a refundable deposit on its own line, outside the fee totals. {SCOPE}
      </>
    ),
  },
  {
    id: 'application-fee',
    q: 'What is the application fee cap?',
    short: 'Section 35(c)(1) caps application fees at $50, background checks included.',
    a: (
      <>
        The cap is not $20, the figure in an earlier version of the bill. A third-party background
        check can cost the applicant more than $50 only if it actually costs more than $50, the
        landlord pays up front, and the landlord bills the applicant within 14 days with the
        provider’s receipt. {SCOPE} See <Link href="/il/application-fee/">the application fee page</Link>.
      </>
    ),
  },
  {
    id: 'reusable-screening-report',
    q: 'Can I charge a screening fee if the applicant provides a reusable screening report?',
    short: 'Not if the report meets 765 ILCS 705/30.',
    a: (
      <>
        Under <Cite>765 ILCS 705/30</Cite>, already in effect, the landlord may not charge the
        applicant a fee to access a qualifying report or an application screening fee. The report must meet the
        section’s conditions, including being prepared within the previous 30 days and being free
        for the landlord to access and use. See{' '}
        <Link href="/il/application-fee/#reusable">the application fee page</Link>.
      </>
    ),
  },
  {
    id: 'effective-date',
    q: 'When does the law take effect: July 1, 2026 or January 1, 2027?',
    short: 'Section 35 takes effect January 1, 2027.',
    a: (
      <>
        It applies to residential leases entered into after that date. Public Act 104-0479 still
        prints July 1, 2026 in its Section 99. A companion law, Public Act 104-0514, moved the date
        to January 1, 2027, and the ILCS page for the section shows that date.
      </>
    ),
  },
  {
    id: 'existing-leases',
    q: 'Does it apply to a lease I already signed?',
    short: 'Section 35 does not reach a lease entered into before it applies.',
    a: (
      <>
        It applies to lease agreements entered into after the effective date and is not
        retroactive. A new lease agreement entered into after January 1, 2027, including one entered
        into at renewal, is covered unless the exemption applies. Section 35 does not separately
        address automatic continuation of an existing lease, so what matters is whether a new lease
        agreement is actually entered into. A replacement lease or materially renegotiated terms
        point toward one; an automatic renewal or an option exercised under the old lease may carry
        the old agreement forward; an established month-to-month tenancy does not become a new
        agreement each month. Record the date each agreement is entered into: the move-in date
        alone does not decide coverage.{' '}
        <Cite>§35(e)</Cite>
      </>
    ),
  },
  {
    id: 'tenant-questioned-fee',
    q: 'A tenant says a fee in my lease is not allowed. What should I check?',
    short: 'Start with when the lease was entered into.',
    a: (
      <>
        <strong>1. When the lease agreement was entered into.</strong> Section 35 reaches lease
        agreements entered into after January 1, 2027, and not dwelling units in owner-occupied
        premises containing six or fewer units. If this lease was entered into earlier, the section
        does not apply to it, although other laws may. <Cite>§35(e)</Cite>{' '}
        <strong>2. What the fee pays for.</strong> If it pays for one of the ten items in (c)(2)–(11),
        the section prohibits it; an application fee is limited by (c)(1). The name does not decide
        this. <Cite>§35(c), (e)</Cite>{' '}
        <strong>3. Whether the fee is on the first page.</strong> A tenant is not liable for a fee
        that is not stated on the first page of the lease. <Cite>§35(b)</Cite> Check local rules
        for the property too.{' '}
        <strong>4. What the tenant can do, and what you can do.</strong> A person who claims a
        violation can bring a civil action; a court can award injunctive relief, monetary relief,
        attorney’s fees and costs. <Cite>§35(f)</Cite> Section 35 provides no express way to cure
        an omission later. Stop collecting a non-optional fee that was left off the first page, and
        refund one you confirm was collected improperly; §35 sets no refund deadline. An amendment
        signed now works only going forward, needs the tenant’s real agreement and something in
        return, and has to meet the first-page rule. A signature cannot make a prohibited fee
        lawful or fix a listing that left the fee out. Keep the listing as published, the signed
        lease, dated bills and receipts. For this lease, talk to an Illinois landlord-tenant
        attorney before you respond. You can run the{' '}
        <Link href="/il/#checker">fee checker</Link> with this lease’s answers to see how each fee
        is classified.
      </>
    ),
  },
  {
    id: 'renewal-fee',
    q: 'Can I still charge a lease renewal fee?',
    short: 'No, not in a lease §35 covers.',
    a: (
      <>
        For Illinois residential leases entered into after January 1, 2027, a fee or fine for
        renewing or modifying the lease is prohibited. Units in owner-occupied premises with six or
        fewer units are exempt. <Cite>§35(c)(3)</Cite> <Cite>§35(e)</Cite> See{' '}
        <Link href="/il/lease-renewal-fee/">lease renewal and modification fees</Link>.
      </>
    ),
  },
  {
    id: 'pest-control',
    q: 'Can a landlord charge a tenant for pest control?',
    short: 'On a lease §35 covers, a landlord cannot charge the tenant to treat an infestation the tenant in no way contributed to.',
    a: (
      <>
        Section 35(c)(10) prohibits a fee or fine for pest abatement or removal in that case. When the
        tenant did contribute, (c)(10) does not say what may be charged. <Cite>§35(c)(10)</Cite> {SCOPE}{' '}
        See <Link href="/il/pest-control-fee/">pest control fees</Link>.
      </>
    ),
  },
  {
    id: 'admin-fee',
    q: 'Are administrative fees banned?',
    short: 'It depends on what the fee pays for.',
    a: (
      <>
        “Administrative fee” is not one of the fees listed in (c), and the name alone settles
        nothing. Under <Cite>§35(e)</Cite> a landlord may not rename a fee to avoid the section, so
        the question is what the fee covers. A part that pays for renewing or modifying the lease,
        routine maintenance and upkeep of the unit, or the tenant contacting the owner or property
        manager about matters directly related to the tenancy is prohibited. Section 35 does not say
        how to split a mixed charge; FeeState’s approach is to hold the whole charge until any part
        that cannot be reliably separated can be. {SCOPE}
      </>
    ),
  },
  {
    id: 'exempt',
    q: 'I live in my two-flat. Am I exempt?',
    short: 'Yes, if you live there: §35 exempts units in owner-occupied premises with six or fewer units.',
    a: (
      <>
        The exemption needs both conditions. A small building the owner does not live in is covered;
        so is an owner-occupied building with more than six units. Local ordinances may still apply
        to exempt properties.
      </>
    ),
  },
  {
    id: 'first-page',
    q: 'What goes on the first page of the lease?',
    short: 'Every non-optional fee, one-time or recurring.',
    a: (
      <>
        A fee that is not stated there is one the tenant is not liable to pay. {SCOPE} See{' '}
        <Link href="/il/first-page-disclosure/">first-page disclosure</Link>.
      </>
    ),
  },
  {
    id: 'junk-fee-act',
    q: 'Is this the same as the Illinois Junk Fee Ban Act?',
    short: 'No. They are separate laws.',
    a: (
      <>
        The Junk Fee Ban Act covers businesses generally, such as hotels, ticket sellers and
        restaurants. The rental fee rules described here are a section of the Landlord and Tenant
        Act, <Cite>765 ILCS 705/35</Cite>.
      </>
    ),
  },
  {
    id: 'penalty',
    q: 'What can a tenant do about a violation?',
    short: 'A person who claims a §35 violation can bring a civil action.',
    a: (
      <>
        A court can award injunctive relief, monetary relief, attorney’s fees and costs.{' '}
        <Cite>§35(f)</Cite>
      </>
    ),
  },
];

export const faqPage: ContentPage = {
  slug: 'faq',
  title: 'Illinois 2027 Rental Fee Law FAQ',
  description:
    'Illinois §35 sets no late fee cap or grace period, move-in fee ban or cap, deposit cap, or ban on combining both fees. Chicago/Cook County cap late fees.',
  h1: 'Illinois 2027 rental fee law: questions landlords ask',
  lede: 'Much of what is written about this law describes early drafts. These answers follow the enacted text. Each one says where an earlier draft differed.',
  short: 'FAQ and myths',
  updated: '2026-11-26',
  // The answers as the page shows them: the bold first sentence, then the rest.
  faqs: IL_FAQS.map((f) => ({ q: f.q, a: inlineText(<><strong>{f.short}</strong> {f.a}</>) })),
  Body: () => (
    <>
      <div className="panel info">
        <strong>Why so many articles get this wrong</strong>
        The bill changed a great deal before it passed. A late fee cap, a five-day grace period, a
        move-in fee limit, a deposit limit and a $20 application fee cap were all proposed and then
        dropped or changed. Articles written from the drafts were not always updated.
      </div>
      {IL_FAQS.map((f) => (
        <section key={f.id}>
          <h2 id={f.id} style={{ fontSize: '1.25rem' }}>
            {f.q}
          </h2>
          <p>
            <strong>{f.short}</strong> {f.a}
          </p>
        </section>
      ))}
    </>
  ),
};

export const methodologyPage: ContentPage = {
  slug: 'methodology',
  title: 'How the Illinois Fee Checker Works: Sources and Review',
  description:
    'How the Illinois landlord fee checker reaches its results: sources, the five result states, what is not covered, the review status, and the rules changelog.',
  h1: 'How the Illinois landlord fee checker works',
  lede: 'Every result traces back to a subsection of 765 ILCS 705/35. This page lists the sources, explains how results are reached, says what the tool does not cover, and logs each change to the rules.',
  short: 'Methodology and changelog',
  updated: '2026-11-26',
  ownSources: true,
  Body: () => {
    const rs = ilRuleset;
    const site = siteIllinoisReview();
    const rulesChanged = !!site?.rulesVersion && site.rulesVersion !== rs.meta.version;
    const reviewedLabel: Record<string, string> = Object.fromEntries(
      [firstPagePage, packPage, applicationPage, chicagoPage, cookPage, lawPage, faqPage, tenantsPage, listingPage, checklistPage, ...itemPages, ...feeGuidePages, lateFeeCalculatorPage, cookDepositPage, glossaryPage].map(
        (p) => [p.slug, p.short],
      ),
    );
    const later = laterPageReviews();
    const pageLinks = (slugs: string[]) =>
      slugs.map((slug, i) => (
        <span key={slug}>
          {i === 0 ? '' : i === slugs.length - 1 ? ' and ' : ', '}
          <Link href={`/il/${slug}/`}>{reviewedLabel[slug] ?? slug}</Link>
        </span>
      ));
    return (
      <>
        <h2 id="sources">Sources</h2>
        <ul>
          {rs.meta.sources.map((s) => (
            <li key={s.id}>
              <a href={s.url} rel="noopener noreferrer">
                {s.label}
              </a>
            </li>
          ))}
        </ul>
        <p>
          The rules are written from the enacted statute, not from bill summaries or news coverage.
          {` ${rs.meta.statute.effectiveDateNote}`}
        </p>

        <h2 id="status">Review status</h2>
        <p>
          Current rules version: <strong>{rs.meta.version}</strong>, last checked against the
          statute {longDate(rs.meta.lastVerified)}.
        </p>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Step</th>
                <th style={{ width: 130 }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {REVIEW_STEPS.map((r) => (
                <tr key={r.step}>
                  <td>
                    <strong>{r.step}</strong>
                    <br />
                    <span className="muted">{r.note}</span>
                  </td>
                  <td>
                    {r.state === 'done' ? (
                      <span className="badge clear">Done{r.date ? ` ${longDate(r.date)}` : ''}</span>
                    ) : (
                      <span className="badge unknown">Not yet done</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3 id="review-by-page">What attorney review covered, page by page</h3>
        {site ? (
          <p>
            On {longDate(site.date!)}, an Illinois-licensed attorney reviewed the whole site as
            published that day{site.rulesVersion ? `, at rules version ${site.rulesVersion}` : ''},
            including the fee checker and its result wording, the terms of sale and the privacy page,
            and requested no changes. The line at the top of each page published by then gives that
            date; a page changed after that review says so there, and a page published after it does
            not name it.
            {rulesChanged
              ? ` The rules have changed since (current version ${rs.meta.version}); those changes are in the changelog below and have not been reviewed by an attorney.`
              : ''}{' '}
            Before that, the same attorney answered written questions on parts of the pages below, and
            an attorney not licensed in Illinois reviewed some topics. This table records what those
            reviews covered and what changed between them.
            {later.map((r) => (
              <span key={r.date}>
                {' '}
                On {longDate(r.date!)}, an Illinois-licensed attorney reviewed pages published or
                changed after the whole-site review ({pageLinks(r.pages!)}) and requested no changes; the line at the
                top of those pages gives that date.
              </span>
            ))}
          </p>
        ) : (
          <p>
            Where the Illinois-licensed attorney’s review covered part of a page, the line at the top
            of that page gives the date of the latest review. This table says what each review
            covered on each page, and what changed after it. A page not in this table has not been
            reviewed by an attorney, and on the pages in it, only what the table names was.
          </p>
        )}
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th style={{ width: 190 }}>Page</th>
                <th>What the review covered</th>
              </tr>
            </thead>
            <tbody>
              {attorneyReviewRows().map((r) => (
                <tr key={r.slug}>
                  <td>
                    <Link href={`/il/${r.slug}/`}>{reviewedLabel[r.slug] ?? r.slug}</Link>
                  </td>
                  <td>
                    {r.illinois}
                    {r.illinois && r.attorney ? <br /> : null}
                    {r.attorney}
                    {r.site ? (
                      <>
                        <br />
                        {r.site}
                      </>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h2 id="results">How results are reached</h2>
        <ol>
          <li>
            <strong>Applicability first.</strong> Location, the owner-occupied six-unit exemption,
            and the lease date decide whether the section applies.
          </li>
          <li>
            <strong>Purpose, not name.</strong> For each fee the tool asks what it pays for. The
            name is matched against a word list only to suggest which question to ask. A name match
            never produces a “prohibited” result, and the absence of a match never produces a pass.
          </li>
          <li>
            <strong>One rule per result.</strong> Each purpose maps to a rule with a subsection
            citation. Where the name points to a prohibited category and the chosen purpose does
            not, the tool holds the result until you confirm what the fee covers.
          </li>
          <li>
            <strong>Regression tests.</strong> Every rule has test cases: common fees, boundary
            amounts, vague names, and provisions that were in drafts but not enacted. A build fails
            if any test fails.
          </li>
        </ol>

        <h3>The five result states</h3>
        <ul>
          {STATUS_ORDER.map((s) => (
            <li key={s}>
              <span className={`badge ${s}`}>{STATUS_LABEL[s]}</span>
            </li>
          ))}
        </ul>
        <p>
          There is no “compliant” state. “No issue found in this check” covers only the rules the
          tool checks and never the lease as a whole.
        </p>

        <h2 id="rules">The rules in this version</h2>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th style={{ width: 190 }}>Source</th>
                <th>Rule</th>
                <th style={{ width: 110 }}>Checked</th>
              </tr>
            </thead>
            <tbody>
              {rs.rules.map((r) => (
                <tr key={r.id}>
                  <td>
                    <span className="cite">{r.source}</span>
                  </td>
                  <td>
                    <strong>{r.title}</strong>
                    <br />
                    <span className="muted">{r.summary}</span>
                  </td>
                  <td className="small">{r.lastVerified}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h2 id="limits">What the tool does not cover</h2>
        <ul>
          <li>Municipal ordinances other than Chicago’s RLTO and the Cook County RTLO (for example Evanston, Mount Prospect, Oak Park).</li>
          <li>Whether the page right after the Safer Homes summary is “the first page of the lease” under (b).</li>
          <li>Anything in a lease other than fees: the tool does not review lease terms.</li>
          <li>Scanned documents and images. Pasted text only.</li>
          <li>
            Whether an application fee is disclosed in your listing. The listing rule in (b)(1) has
            no exception for application fees; the tool reminds you but does not check it.
          </li>
          <li>
            Local ordinances beyond the items listed on the Chicago and Cook County pages (late fee
            limits, the Cook County deposit cap, deposit handling and move-in fee steps).
          </li>
        </ul>
        <p>
          Open question: IDHR has said where the Safer Homes summary goes, but does not interpret
          (b); whether the page after the summary is the first page for (b) is not confirmed. See{' '}
          <Link href="/il/first-page-disclosure/#conflict">the first-page page</Link>.
        </p>

        <h2 id="who">Who maintains this</h2>
        <p>
          The rules and pages are maintained by the FeeState team. We are not a law firm and this
          site does not give legal advice. Attorney review status is shown above; later reviews, and
          changes made after a review, are recorded there and in the changelog.
        </p>

        <h2 id="privacy">Your data</h2>
        <p>
          Your fee list and pasted text are processed in your browser by default and are not
          uploaded. Details are on the <Link href="/privacy/">privacy page</Link>.
        </p>

        <h2 id="changelog">Changelog</h2>
        {CHANGELOG.map((c) => (
          <section key={`${c.date}-${c.version}`}>
            <h3>
              {longDate(c.date)} — version {c.version}
            </h3>
            <ul>
              {c.changes.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </section>
        ))}
        <p>
          We watch the ILGA page for this section. When an amendment or official guidance appears,
          the rules are updated and the change is logged here.
        </p>
      </>
    );
  },
};
