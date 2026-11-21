// Edit this file when rules change or a review step is completed.
// The methodology page renders it as-is, so keep entries factual and dated.

import { longDate } from '@/engine/format';

export interface ChangelogEntry {
  date: string; // ISO
  version: string;
  changes: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    date: '2026-11-20',
    version: '2026-11-20.1',
    changes: [
      'Changes made on the written advice of an Illinois-licensed attorney (November 19, 2026). The statute and ordinance text behind them was checked again on November 20, AI-assisted.',
      'First page: titled “Schedule of Non-Optional Rental Fees”. It no longer says whether the section applies to the lease or that the property is exempt; that stays in the landlord’s report. It no longer calls itself page 1 of the lease. Before download or print, the site explains the order: the complete, signed Summary of Rights for Safer Homes first (four pages), this page immediately after it, and that no published decision or official interpretation yet confirms this meets §35(b). It adds that a landlord who cannot produce the signed summary pages is presumed, unless shown otherwise, not to have met the summary law’s disclosure duty (765 ILCS 752/25).',
      'Fee addendum: no longer says whether the section applies. Fees still being settled come with a reminder: list each one still charged as non-optional on the first page, or stop charging it; under §35(b) a tenant is not liable for a non-optional fee left off the first page of a covered lease.',
      'Application fees: a charge above $50 that is more than the provider’s receipt for a third-party background check is now marked prohibited, not “check the amount”: the receipt supports only its own amount. The 765 ILCS 705/30 reminder on reusable screening reports now comes first in every application fee result.',
      'Late fees in Chicago and suburban Cook County: the limit is described as covering all late charges on the same month’s rent together, and the box for charges that never combine reads “These late fees can never apply to the same month’s rent.” The Chicago and Cook County pages and cards now explain remedies separately: Chicago § 5-12-140 (final paragraph) and § 5-12-180; Cook County § 42-104(g).',
      'Local coverage: “not covered” is now two answers. A residence excluded from the ordinance is told which local limits are not checked and which duties still apply, by type of exclusion. In Chicago, § 5-12-130(j) and § 5-12-160 still apply to owner-occupied buildings with six or fewer units (§ 5-12-020(a)), and units excluded under § 5-12-020(b) keep § 5-12-160. In suburban Cook County, the § 42-102(b) disclosure applies to any residence excluded under § 42-102(a), and § 42-102(c) extends the § 42-113 anti-lockout protection to the residences it lists. A Cook County unit in a municipality with its own qualifying ordinance (§ 42-101(d)) is told that the tool has not checked that municipality’s rules.',
      'Cook County exclusion notice now uses the wording: if a residence is excluded under § 42-102(a), the owner must disclose the exclusion to prospective tenants in marketing materials and state it prominently on any application materials before accepting an application fee, a credit-check fee, or a holding fee (§ 42-102(b)).',
      'Exemption: the landlord’s report now says that if an LLC alone owns the property, a member living there does not by itself make it owner-occupied (805 ILCS 180/5-1(c), 180/30-1(a)), and, in suburban Cook County, names the § 42-102(b) notice.',
      'Page text the same day, no result changed: on each prohibited-fee page, the answers under “Questions landlords ask” were rewritten so each can be quoted on its own, naming the subsection, the leases covered (residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units) and the item’s own conditions. Readings are still marked “Our reading”. Some page titles and search descriptions were shortened. Checked against the enacted text with AI assistance on November 20; not reviewed by an attorney.',
    ],
  },
  {
    date: '2026-11-19',
    version: '2026-11-19.2',
    changes: [
      'Cook County RTLO citations now use the section numbers of the codified Cook County Code, chapter 42, article IV, §§ 42-101 to 42-116. The ordinance was enacted as §§ 42-801 to 42-816 (Ord. No. 20-3562), and the site used those numbers until now: for example, the late fee limit is § 42-104(f)(9) and the deposit cap § 42-111(a).',
      'Cook County: the 48-hour return of all security deposits after a termination for fire or casualty is cited as § 42-106(f)(4). The site had cited subsection (E), taken from a draft of the ordinance; the enacted text puts it in subsection (f).',
      'Cook County: the notice an excluded owner must give is now stated as the ordinance words it: in marketing materials, and prominently on application materials, before accepting any application, credit check or holding fee (§ 42-102(b)).',
      'The link to the County’s PDF of the ordinance was replaced by the codified text in the Cook County Code of Ordinances. That PDF, although posted in June 2026, is a January 2021 draft of the ordinance, not the text as enacted and amended.',
      'No result changed. The section numbers were checked with AI assistance against the enacted ordinance and a copy of the codified code; these changes were made after the attorney review of 2026-11-17 and have not been reviewed by an attorney.',
    ],
  },
  {
    date: '2026-11-19',
    version: '2026-11-19.1',
    changes: [
      'Totals: charges that are each within a limit are now checked together. All application charges in a list are added up against the $50 cap in (c)(1), and in Chicago and suburban Cook County late fees are added up against the monthly late fee limit and deposits against the Cook County deposit cap. A landlord who never charges them together can say so, and each is then checked on its own. Fees that are already prohibited or over a limit keep that result.',
      'Missing facts: a non-optional fee without an amount or without how often it is charged is now “not enough information”, not a pass, and gets no copy-ready disclosure line. A fee already over a limit stays over it, with the missing fact added.',
      'Local ordinances: the checker now asks whether the Chicago RLTO or the Cook County RTLO covers the unit. Not sure is checked as if it does. A unit the landlord says is not covered is checked under the state law only, with a note on the ordinance’s exclusions and the provisions that still reach excluded units.',
      'Documents: the first-page disclosure, the fee addendum and the wording pack now list only fees the check has settled. A fee that is not yet classified, over a limit, missing its amount or frequency, or not yet marked optional or not is left out and listed on screen instead; totals are shown only for a settled list. Section 5 of the addendum is filled in from the check’s own result for the application fee, and the addendum says there are no non-optional fees only when the landlord has confirmed it.',
      'Documents now state whether the section covers the lease (covered, the effective date itself, not yet covered, exempt, or not confirmed) instead of always saying “required”. The first page comes with a note for the landlord on page order, which says that whether that page is the first page under §35(b) is still unconfirmed; the note is kept in the Word file’s properties, not printed on the page.',
      'Listing check: each fee now shows the fee check’s own result next to what was found in the listing. Finding the wording no longer gives a pass to a fee the check has not cleared, and a fee over a limit is not suggested for the listing as it is.',
      'These changes were made after the attorney review of 2026-11-17 and have not been reviewed by an attorney.',
    ],
  },
  {
    date: '2026-11-18',
    version: '2026-11-18.1',
    changes: [
      'Application fees: added 765 ILCS 705/30. If an applicant provides a reusable tenant screening report that meets that section, the landlord may not charge that applicant a fee to access the report or an application screening fee. Application fee results now say so. The tool does not check whether a report qualifies, and no fee result changed status.',
      'Lease dates: the checker now separates a lease entered into after January 1, 2027 from one entered into on that day. A lease entered into on January 1, 2027 is checked as if §35 applies, and the result says this is the tool’s cautious choice. Page summaries now say “entered into after January 1, 2027”.',
      'Listing disclosure: summaries now say that non-optional fees go in the listing or an accompanying web link, and that the utilities statement can be in the lease disclosure or the listing.',
      'Chicago deposits: the 7 days after a § 5-12-110(g) termination run from the date the tenant gives notice of termination. Chicago and Cook County: added the option of giving estimated repair costs first, with paid receipts or a certification of actual costs within 30 days. Cook County: added the 48-hour return after a termination for fire or casualty (§ 42-806(E)(4)) and now links the County’s June 2026 PDF.',
      'Page bylines now state what the attorney review covered for that page, instead of one line for every page.',
      'Citations now link to the official text, guide pages list their primary sources, and each prohibited-fee page opens with the lease date and the owner-occupied exemption. FAQ answers now state their subject in the first sentence. A sample report page shows worked examples from the checker. None of this changes how a fee is classified.',
    ],
  },
  {
    date: '2026-11-16',
    version: '2026-11-16.2',
    changes: [
      'Wording checked again against §35(b), (c) and (e), AI-assisted. No change to how any fee is classified.',
      'Coverage is now stated as the statute words it: lease agreements “entered into after” January 1, 2027, including a new agreement entered into at renewal. The tool still flags an agreement entered into on January 1, 2027 itself as potentially covered, and says that this is its own screening choice.',
      'Section 35(c) is described as one application fee cap with its exception and ten prohibited fees, not eleven prohibited fees. Titles of the item pages for (c)(2), (c)(4) and (c)(10) now state their conditions.',
      'Points the section does not address (late fee cap, grace period, move-in fee cap, deposit cap, charging a deposit and a move-in fee together) are stated as “§35 sets no …”, not as statewide rules.',
      'Application fees: the fee addendum states the fee from the fee list instead of assuming it met the cap; the listing check and the wording pack say that (b)(1) has no application-fee exception.',
      'Portfolio: properties §35 does not reach (exempt, or a lease entered into before the effective date) are labelled and not counted as open items.',
      'Chicago deposits: added the 7-day return after a termination under § 5-12-110(g). Cook County: section numbers are marked as those of the ordinance as enacted.',
    ],
  },
  {
    date: '2026-11-16',
    version: '2026-11-16.1',
    changes: [
      'First-page placement updated after a reply from the Illinois Department of Human Rights (IDHR). The Summary of Rights for Safer Homes Act (765 ILCS 752/20) requires the Summary of Rights for Safer Homes as the first page of a written residential lease, signed by each tenant at the bottom of each page. IDHR said putting the summary at the back does not meet that requirement, and that nothing in that law prohibits putting the §35(b) fee and utility disclosures on page 1 of the lease agreement right after the summary. IDHR does not interpret §35.',
      'The first-page generator now builds the fee page for that order only. The option of putting the fee page first and giving the summary as a separate document was removed.',
      'Still open: whether the page right after the summary is “the first page of the lease” under §35(b). Not confirmed by the Attorney General or a court.',
      'No change to the fee rules themselves. The statute was not re-checked for this version.',
    ],
  },
  {
    date: '2026-11-15',
    version: '2026-11-15.2',
    changes: [
      'Corrections after a second check against the enrolled Public Act PDFs: the first-year eviction bar on a third-party background check fee applies whether or not the bill was sent on time; the remedy in (f) is “monetary relief”; (c)(10) applies where the tenant “in no way contributed” to the infestation; the exemption is cited to (e); listing disclosure is cited to (b)(1) and utilities to (b)(2).',
      'Wording softened where the statute is silent: “non-optional” is not defined in the statute; the statute does not state in terms that a bill under the (c)(1) exception may not exceed the provider’s receipt.',
      'Application fees: results now remind landlords that the listing rule in (b)(1) has no exception for application fees.',
      'Local layer added: Chicago RLTO late fee limit (§ 5-12-140(h)) and deposit handling (§ 5-12-080, § 5-12-081); Cook County RTLO late fee limit (§ 42-804(F)(9)), deposit cap (§ 42-811) and move-in fee steps (§ 42-803(A)(4), § 42-804(F)(12), § 42-805(B)(4)).',
    ],
  },
  {
    date: '2026-11-15',
    version: '2026-11-15.1',
    changes: [
      'First version of the Illinois rules: disclosure under (b), the $50 application fee cap and its exception under (c)(1), prohibited items (c)(2)–(11), substance-over-name and applicability under (e), the owner-occupied six-unit exemption.',
      'Effective date set to January 1, 2027, following Public Act 104-0514.',
      'Local ordinances (Chicago RLTO, Cook County RTLO) marked as not covered.',
    ],
  },
];

export type ReviewState = 'done' | 'pending';

export interface ReviewStep {
  step: string;
  state: ReviewState;
  /** ISO date when done; omit while pending. */
  date?: string;
  note: string;
  /**
   * Who did it. The page tops and the methodology review table use these with ILLINOIS_REVIEW_BY_PAGE
   * and ATTORNEY_REVIEW_BY_PAGE.
   * 'attorney': an attorney not licensed in Illinois. 'attorney_il': licensed in Illinois.
   */
  by: 'ai' | 'person' | 'attorney' | 'attorney_il';
}

// IMPORTANT: only mark a step "done" when it has actually happened.
export const REVIEW_STEPS: ReviewStep[] = [
  {
    step: 'Subsection numbering and rule content checked against the ILGA page for 765 ILCS 705/35',
    state: 'done',
    date: '2026-11-15',
    by: 'ai',
    note: 'Covers (a) definitions, (b) disclosure, (c)(1)–(11), (d) local rules, (e) applicability, (f) remedies.',
  },
  {
    step: 'Second check of every rule against the enrolled Public Act PDFs (P.A. 104-0479, P.A. 104-0514), AI-assisted',
    state: 'done',
    date: '2026-11-15',
    by: 'ai',
    note: 'Found and corrected five points; see the changelog for version 2026-11-15.2. An AI-assisted check does not replace the two steps below.',
  },
  {
    step: 'Chicago RLTO and Cook County RTLO items checked against the ordinance text, AI-assisted',
    state: 'done',
    date: '2026-11-15',
    by: 'ai',
    note: 'Chicago Municipal Code ch. 5-12 (online code, supplement 2026 S-75) and the Cook County RTLO as published by the County. The list of municipalities outside the County ordinance was not verified exhaustively.',
  },
  {
    step: 'Third check of the wording of (b), (c) and (e), and of the Chicago and Cook County items, AI-assisted',
    state: 'done',
    date: '2026-11-16',
    by: 'ai',
    note: 'Against the ILGA page for 765 ILCS 705/35, P.A. 104-0479 and P.A. 104-0514, Chicago Municipal Code ch. 5-12 and the County’s published RTLO. Changes are in version 2026-11-16.2. The current numbering of the codified Cook County Code was not verified.',
  },
  {
    step: 'Line-by-line read of the enrolled Public Act PDF by a person',
    state: 'done',
    date: '2026-11-17',
    by: 'person',
    note: 'Read by the reviewing attorney (next step) as part of the review.',
  },
  {
    step: 'Review by an attorney (not licensed in Illinois)',
    state: 'done',
    date: '2026-11-17',
    by: 'attorney',
    note: 'Covered the rules and result wording, the first-page placement and the document templates, the Chicago and Cook County items, and the terms of sale and privacy page. No changes were requested.',
  },
  {
    step: 'Fourth check of 765 ILCS 705/30, §35(b), (c) and (e), and the Chicago and Cook County deposit rules, AI-assisted',
    state: 'done',
    date: '2026-11-18',
    by: 'ai',
    note: 'Changes are in version 2026-11-18.1. They were made after the attorney review above and have not been reviewed by an attorney.',
  },
  {
    step: 'Cook County RTLO section numbers checked against the codified Cook County Code, AI-assisted',
    state: 'done',
    date: '2026-11-19',
    by: 'ai',
    note: 'Codified as Cook County Code ch. 42, art. IV, §§ 42-101 to 42-116 (enacted as §§ 42-801 to 42-816). Checked against the enacted ordinance and a copy of the codified code; the current online supplement could not be opened from here. Changes are in version 2026-11-19.2 and have not been reviewed by an attorney.',
  },
  {
    step: 'Statute and ordinance text behind the Illinois attorney’s advice checked, AI-assisted',
    state: 'done',
    date: '2026-11-20',
    by: 'ai',
    note: '765 ILCS 752/20 and 752/25, 765 ILCS 705/30, 805 ILCS 180/5-1(c) and 30-1(a), Chicago Municipal Code §§ 5-12-020, 5-12-130(j), 5-12-140, 5-12-160 and 5-12-180, Cook County Code §§ 42-101(d), 42-102, 42-104(f)(9) and (g), and 42-113. The current online supplement of the Cook County Code could not be opened from here; the enacted ordinance and the County Board’s record were used.',
  },
  {
    step: 'Written questions answered by an Illinois-licensed attorney',
    state: 'done',
    date: '2026-11-19',
    by: 'attorney_il',
    note: 'Covered the tenant documents (title, statements on coverage and on the exemption, page order after the Safer Homes summary), how application charges add up against the $50 cap and the receipt rule, adding late charges on the same month’s rent, Chicago and Cook County exclusions, the Cook County exclusion notice, and the checkout and privacy wording. Changes made on that advice are in version 2026-11-20.1. The rest of the site has not been reviewed by an Illinois-licensed attorney.',
  },
];

/**
 * Pages with content inside the Illinois-licensed attorney's answers, and what that content is.
 * Only these pages name that review, and only for this content.
 */
const ILLINOIS_REVIEW_BY_PAGE: Record<string, string> = {
  'first-page-disclosure': 'the page title, the statements on coverage and the exemption, and the page order after the Safer Homes summary',
  'landlord-pack': 'the tenant documents’ title, statements on coverage and the exemption, and page order',
  'application-fee': 'how application charges add up against the $50 cap and the receipt rule for a background check',
  'chicago-rlto': 'adding late charges on the same month’s rent and what an excluded unit still owes',
  'cook-county-rtlo': 'adding late charges on the same month’s rent, the exclusion notice under § 42-102(b) and what an excluded residence still owes',
};

/**
 * Pages whose subject is inside the recorded attorney review. A page not listed here is not in the
 * methodology page's review table, so a new page cannot inherit the claim. Add `changedSince` when
 * reviewed content on a page changes after the review.
 */
const ATTORNEY_REVIEW_BY_PAGE: Record<string, { covered: string; changedSince?: string }> = {
  'first-page-disclosure': {
    covered: 'the first-page placement and document templates',
    changedSince: 'which fees the page lists, its title and the page-order note changed on November 19–20, 2026, after that review',
  },
  'landlord-pack': {
    covered: 'the document templates',
    changedSince: 'which fees the documents list, section 5 of the addendum and the first page’s title changed on November 19–20, 2026, after that review',
  },
  'chicago-rlto': { covered: 'the Chicago items', changedSince: 'the deposit deadlines were updated after that review' },
  'cook-county-rtlo': {
    covered: 'the Cook County items',
    changedSince: 'the section numbers were changed to those of the codified County Code, and the deposit deadlines were updated after that review',
  },
};

/**
 * The date shown in the line at the top of a page: the Illinois-licensed attorney's review, on the
 * pages in ILLINOIS_REVIEW_BY_PAGE only (the line says "in part"), or null. What it covered is in
 * the methodology page's table (attorneyReviewRows).
 */
export function pageIllinoisReviewDate(slug: string, steps: ReviewStep[] = REVIEW_STEPS): string | null {
  const ilStep = steps.find((s) => s.by === 'attorney_il' && s.state === 'done' && s.date);
  return ilStep && ILLINOIS_REVIEW_BY_PAGE[slug] ? ilStep.date! : null;
}

export interface AttorneyReviewRow {
  slug: string;
  /** What the Illinois-licensed attorney reviewed on this page, with the date. */
  illinois: string | null;
  /** What the attorney not licensed in Illinois covered, with the date and what changed after. */
  attorney: string | null;
}

/** What each attorney review covered, page by page, for the methodology page. Pages not listed were not reviewed. */
export function attorneyReviewRows(steps: ReviewStep[] = REVIEW_STEPS): AttorneyReviewRow[] {
  const done = (by: ReviewStep['by']) => steps.find((s) => s.by === by && s.state === 'done');
  const il = done('attorney_il');
  const at = done('attorney');
  const on = (s: ReviewStep) => (s.date ? `, ${longDate(s.date)}` : '');
  const slugs = [...new Set([...Object.keys(ILLINOIS_REVIEW_BY_PAGE), ...Object.keys(ATTORNEY_REVIEW_BY_PAGE)])];
  return slugs
    .map((slug) => {
      const scope = ILLINOIS_REVIEW_BY_PAGE[slug];
      const review = ATTORNEY_REVIEW_BY_PAGE[slug];
      return {
        slug,
        illinois: il && scope ? `Illinois-licensed attorney${on(il)}: reviewed ${scope}.` : null,
        attorney:
          at && review
            ? `Attorney not licensed in Illinois${on(at)}: covered ${review.covered}${review.changedSince ? `; ${review.changedSince}` : ''}.`
            : null,
      };
    })
    .filter((r) => r.illinois || r.attorney);
}
