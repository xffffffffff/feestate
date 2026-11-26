import Link from 'next/link';
import { FirstPageGenerator } from '@/components/FirstPageGenerator';
import { IL_FIRST_PAGE_POLICY } from '@/rules/il/firstPagePolicy';
import { ListingChecker } from '@/components/ListingChecker';
import type { ContentPage } from '../types';
import { Cite } from './pages-law';

export const firstPagePage: ContentPage = {
  slug: 'first-page-disclosure',
  title: 'Illinois Lease First-Page Fee Disclosure (2027)',
  description:
    'For Illinois leases entered into after January 1, 2027: which fees go on the first page, what happens to a fee left off it, and a free generator.',
  h1: 'Fees on the first page of the lease',
  lede: 'For Illinois residential leases entered into after January 1, 2027, every non-optional fee has to be stated on the first page of the lease. A fee left off that page is one the tenant does not have to pay.',
  short: 'First-page fee disclosure',
  updated: '2026-11-26',
  printToolOnly: true,
  Tool: () => <FirstPageGenerator slug="il" policy={IL_FIRST_PAGE_POLICY} />,
  Body: () => (
    <>
      <h2 id="rule">What the statute requires</h2>
      <p>
        All non-optional fees, one-time and recurring, must be explicitly stated on the first page
        of the lease. If a fee is not stated there, the tenant is not liable for it.{' '}
        <Cite>§35(b)</Cite>
      </p>
      <ul>
        <li>
          <strong>Non-optional</strong> is not defined in the statute. This site reads it as a fee
          the tenant cannot decline while still renting the unit on the same terms: a monthly
          “technology package” every tenant must pay is non-optional; a garage space a tenant may
          take or leave is optional.
        </li>
        <li>
          <strong>One-time and recurring</strong> fees are both covered: a{' '}
          <Link href="/il/move-in-fee/">move-in fee</Link>, a monthly{' '}
          <Link href="/il/pet-fee/">pet fee</Link>.
        </li>
        <li>
          <strong>Fees charged only when something happens</strong>, such as a late fee the lease
          imposes. Section 35 does not expressly classify every contingent charge. The cautious
          course is to list each one in its own section of the first page, with what triggers it
          and its amount or formula, and to leave it out of any total.
        </li>
        <li>
          <strong>A refundable security deposit.</strong> Section 35 does not expressly say whether
          a deposit is a fee. Show it on its own line with its amount, outside the fee totals.
          FeeState treats a charge called a deposit that is not refundable as a fee and checks what
          it pays for.
        </li>
        <li>
          <strong>An application fee already paid.</strong> It is paid before the lease exists, and
          §35 does not settle whether it must also appear on the first page. The cautious course is
          to list it as paid, for example “Application fee previously paid: $45. Balance due: $0.”,
          outside the amount due at signing. It belongs in the{' '}
          <Link href="/il/listing-disclosure/">listing</Link> too.
        </li>
        <li>
          <strong>Damage the tenant causes</strong> is not a set fee. A claim for the actual cost of
          repairing damage beyond ordinary wear depends on what happened and what the repair cost:
          describe that liability in the lease, and keep evidence of the loss.
        </li>
        <li>
          <strong>Utilities.</strong> The lease disclosure or the listing must say whether utilities
          are included in the rent.
        </li>
      </ul>
      <p>
        The statute does not require the total rent to appear next to the fees. Showing them
        together is a sensible layout, but it is not what (b) says.
      </p>

      <h2 id="conflict">The fee page and the Safer Homes summary</h2>
      <div className="panel warn">
        <strong>Two Illinois rules speak about the front of the lease</strong>
        The Summary of Rights for Safer Homes Act requires the landlord to attach the Summary of
        Rights for Safer Homes, a four-page notice published by the Illinois Department of Human
        Rights (IDHR), as the first page of every new or renewed written residential lease, with
        each tenant’s signature at the bottom of each page{' '}
        <Cite>765 ILCS 752/20</Cite>. Section 35(b) says non-optional fees must be on the first
        page of the lease. We asked IDHR how the two fit together.
      </div>
      <p>What IDHR told us (by email, November 2026):</p>
      <ul>
        <li>
          The summary has to be attached at the very front of the lease. Putting it at the back
          of the lease as an exhibit does not meet the requirement.
        </li>
        <li>
          Nothing in the summary law prohibits putting the fee and utility disclosures under
          §35(b) on page 1 of the lease agreement, immediately after the summary.
        </li>
        <li>
          IDHR does not plan to add landlord fee schedules to the summary itself.
        </li>
        <li>
          IDHR does not interpret the fee law: §35 is outside its jurisdiction. It pointed to
          private counsel, industry associations and the Office of the Illinois Attorney General.
        </li>
      </ul>
      <p>
        For a landlord who does not provide the summary, the law sets a remedy of the tenant’s
        actual damages up to $2,000, or $100, whichever is greater, plus court costs and
        reasonable attorney’s fees <Cite>765 ILCS 752/30</Cite>.
      </p>
      <p>What is still open:</p>
      <ul>
        <li>
          Whether the page right after the summary counts as “the first page of the lease” under
          §35(b). The summary is four pages, so the fee page usually comes fifth in the document.
          No published decision or official interpretation confirms that this order meets §35(b).
          Until one does, this is an interim arrangement.
        </li>
      </ul>
      <p>
        The generator above builds the fee page for that order: the complete, signed summary
        first, the fee page immediately after it. The page itself does not call itself page 1;
        the order and what is still open are explained next to the download and print buttons.
        Keep the signed summary pages: if a landlord cannot produce each tenant’s signature at the
        bottom of every summary page, the law presumes, unless the landlord shows otherwise, that
        the summary law’s disclosure duty was not met <Cite>765 ILCS 752/25</Cite>. Anything still open, such as a fee the checker could not
        classify, is listed above the preview: settle it before you use the page. Changes are
        logged on the <Link href="/il/methodology/">methodology page</Link>.
      </p>

      <h2 id="what-not">Prohibited fees and optional fees</h2>
      <ul>
        <li>
          <strong>Prohibited fees.</strong> Disclosing a fee on the first page does not make it
          lawful. Run the <Link href="/il/#checker">fee checker</Link> first; the generator leaves
          out anything it marked as prohibited.
        </li>
        <li>
          <strong>Optional fees.</strong> The first sentence of (b) asks for the non-optional ones,
          but the second says a tenant is not liable for “a fee” not stated on the first page, so
          whether an optional fee left off can be collected is not assured. List the optional fees
          the tenant has chosen, with their prices, in a separate, clearly labelled section. The
          generator does this unless you turn it off.
        </li>
      </ul>

      <h2 id="listing">The listing has its own rule</h2>
      <p>
        Non-optional fees must also be disclosed in the listing or on a page it links to. See{' '}
        <Link href="/il/listing-disclosure/">listing disclosure</Link>.
      </p>

      <h2 id="word">A Word version</h2>
      <p>
        The generator above is free: print the page or save it as a PDF. The{' '}
        <Link href="/il/landlord-pack/">Landlord Pack</Link> gives you the same page as an editable
        Word document, with a fee addendum and listing wording built from the same fee list.
      </p>
    </>
  ),
};

export const listingPage: ContentPage = {
  slug: 'listing-disclosure',
  title: 'Illinois Rental Listing Fee Disclosure (2027)',
  description:
    'Covered units: disclose non-optional fees clearly and conspicuously in the listing or a linked page when posted; lease or listing says if rent covers utilities.',
  h1: 'Fee disclosure in Illinois rental listings',
  lede: 'For Illinois residential leases entered into after January 1, 2027, non-optional fees have to be disclosed clearly and conspicuously in the listing or on a web page it links to, when the unit is listed. The lease disclosure or the listing has to say whether rent includes utilities. Paste your ad below to see what is missing.',
  short: 'Listing disclosure check',
  updated: '2026-11-26',
  Tool: () => <ListingChecker slug="il" />,
  Body: () => (
    <>
      <h2 id="rule">What the statute requires</h2>
      <p>
        A listing, in the statute’s words, is “an advertisement or written notice that conveys a
        property is for lease and includes the rental price”. <Cite>§35(a)</Cite>
      </p>
      <ul>
        <li>
          <strong>Non-optional fees in the listing.</strong> They must be disclosed clearly and
          conspicuously in the listing for the unit, or on a web page the listing links to.{' '}
          <Cite>§35(b)(1)</Cite>
        </li>
        <li>
          <strong>From the start.</strong> The disclosure is required at the time the unit is
          listed, not later in the process.
        </li>
        <li>
          <strong>Utilities.</strong> The lease disclosure or the listing must say{' '}
          <Link href="/il/utility-fee/">whether utilities are included in the rent</Link>.{' '}
          <Cite>§35(b)(2)</Cite>
        </li>
        <li>
          <strong>Application fees.</strong> (b)(1) makes no exception for them. If your
          application fee is non-optional for applicants, put it in the listing too. Where an
          applicant who provides a qualifying reusable screening report pays no screening fee
          (765 ILCS 705/30), say so next to the fee.
        </li>
      </ul>

      <h2 id="how">How to write it</h2>
      <p>A short block near the rent is enough. For example:</p>
      <div className="copyline" style={{ marginBottom: '1em' }}>
        <span>
          Non-optional fees: move-in fee $400 (one-time); pet fee $35/month per pet. Rent includes
          water and trash; tenant pays electric and gas.
        </span>
      </div>
      <ul>
        <li>Name each fee and give its amount and how often it is charged.</li>
        <li>
          Keep it with the main listing text. “Clearly and conspicuously” is the statute’s standard;
          a line buried at the bottom of a long description is harder to defend.
        </li>
        <li>
          If a listing site limits your text, link to a page that shows the full fee list, and make
          sure the link works from every place the ad appears.
        </li>
      </ul>
      <p>
        The wording pack in the <Link href="/il/landlord-pack/">Landlord Pack</Link> has this block
        filled in from your own fee list, plus a short version with a link for listing sites that
        limit your text, as a Word document.
      </p>

      <h2 id="limits">What the checker can and cannot tell you</h2>
      <p>
        The checker looks for a utilities statement and for each non-optional fee from your fee
        list. Application fees are the exception: it reminds you about them but does not look for
        them in the ad, so check those yourself. It reads text only. Matching names and amounts
        cannot show when the ad was posted, how prominent the fees are or whether a link works: it
        cannot see how the ad is laid out on Zillow or Apartments.com, cannot open linked pages, and
        cannot read images. So it reports what it found and what it did not find. It does not tell
        you a listing complies.
      </p>

      <h2 id="syndication">Syndicated listings</h2>
      <p>
        If your listing is pushed to several sites, check the text as it appears on each one. Feeds
        often drop or truncate fields, and a fee line that shows on your own site may not survive
        syndication.
      </p>
    </>
  ),
};
