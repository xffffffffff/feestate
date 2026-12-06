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
    date: '2026-12-06',
    version: '2026-11-23.1',
    changes: [
      'Rules unchanged; no result changed. On December 6, 2026, an Illinois-licensed attorney reviewed what was added after the review of December 3, 2026, as published on December 6, at rules version 2026-11-23.1: the late fee calculator, the suburban Cook County security deposits page and the fee name glossary; the guide to HB 3564, with the overview video and the wording added on December 5; the video itself, with its title, description and chapters on YouTube; the Videos section of the privacy page; the links to the new pages; and the documents in the Word document pack. No changes were requested. The line at the top of the guide to HB 3564 and of the three new pages now gives that date; every other page keeps the date of its earlier review.',
    ],
  },
  {
    date: '2026-12-05',
    version: '2026-11-23.1',
    changes: [
      'Rules unchanged; no result changed. The guide to HB 3564 now gives the heading Section 35 carries in the statute, “Rental fee transparency and limitations”, in its opening paragraph, and its note on the name says that some guides call the section Illinois’s rental fee transparency law. No other wording changed. Added after the Illinois-licensed attorney’s reviews of November 26 and December 3, 2026; an Illinois-licensed attorney reviewed it on December 6, 2026.',
    ],
  },
  {
    date: '2026-12-04',
    version: '2026-11-23.1',
    changes: [
      'Rules unchanged; no result changed. Two calculators: a late fee calculator for Chicago and suburban Cook County, which works out the highest late fee per month from the rent and adds up a flat, percentage and daily charge on one month’s rent; and a page on security deposits in suburban Cook County, with a calculator for the 1.5-month cap and the six installments for the part above one month’s rent. Both use the same local rules and the same arithmetic as the fee checker, ask the checker’s question on whether the ordinance covers the unit, and each has a button that opens the fee checker with the fee and the place chosen.',
      'A fee name glossary: 113 names for rental fees, each under the kind of charge the fee checker sorts it, with what the checker says about names like it and the question that decides it, all taken from the checker’s own rules data. It repeats that a name decides nothing under §35(e). The calculators and the glossary went live after the Illinois-licensed attorney’s reviews of November 26 and December 3, 2026; an Illinois-licensed attorney reviewed them on December 6, 2026.',
      'A 1 minute 40 second overview video on the home page and the guide to HB 3564, with its chapters. Its on-screen text restates the site’s existing wording and rules data, and its examples are marked fictional. It is hosted on YouTube, and nothing loads from YouTube until you press play; the privacy page now says what YouTube receives then, and the footer links to the YouTube channel. Added after the Illinois-licensed attorney’s reviews of November 26 and December 3, 2026; an Illinois-licensed attorney reviewed the video and these changes on December 6, 2026.',
    ],
  },
  {
    date: '2026-12-03',
    version: '2026-11-23.1',
    changes: [
      'Rules unchanged; no result changed. On December 3, 2026, an Illinois-licensed attorney reviewed the four guides published after the whole-site review of November 26, 2026 (move-in fees, utility charges, pet fees and pet rent, and renters insurance) as published that day, at rules version 2026-11-23.1, together with the links to the first three that were added to existing pages on November 26, and requested no changes. The line at the top of those four guides now gives that date; every other page keeps the date of the November 26 review.',
    ],
  },
  {
    date: '2026-11-28',
    version: '2026-11-23.1',
    changes: [
      'Rules unchanged; no result changed. New guide: renters insurance. It says that §35 does not mention renters insurance, applies the rules the other guides already restate (the prohibited list, first-page and listing disclosure, and the bar on renaming a fee) to a charge the landlord bills for coverage, marks FeeState’s recommendations as its own, and has a chart of the two questions. The fee checker has no category for insurance, and the guide says so. Reviewed by an Illinois-licensed attorney on December 3, 2026.',
    ],
  },
  {
    date: '2026-11-26',
    version: '2026-11-23.1',
    changes: [
      'Rules unchanged; no result changed. Three new guides: move-in fees, utility charges, and pet fees and pet rent. Each restates what the rules data, the fee checker and the existing guides already say (what §35 asks of the fee, how FeeState lists it on the fee page, and the Chicago and Cook County rules FeeState checks), with a figure, and each has a button that opens the fee checker with that fee in the list. They went live after the Illinois-licensed attorney’s review of November 26, 2026, which did not cover them; an Illinois-licensed attorney reviewed them on December 3, 2026.',
      'Links to the three new guides, added after that review: the guide to HB 3564, the steps for landlords, the FAQ, the first-page and listing guides, the security deposit and amenity fee guides, the Chicago and Cook County pages and the tenants page now link existing words such as “move-in fees” or “whether utilities are included in the rent” to them, and the deposit and amenity guides list them under related pages. No other wording changed. Reviewed by an Illinois-licensed attorney on December 3, 2026.',
    ],
  },
  {
    date: '2026-11-26',
    version: '2026-11-23.1',
    changes: [
      'Rules unchanged; no result changed. On November 26, 2026, an Illinois-licensed attorney reviewed the whole site as published that day, at rules version 2026-11-23.1, including every change listed below, and requested no changes. The line at the top of each page now says “Reviewed by an Illinois-licensed attorney” with that date.',
    ],
  },
  {
    date: '2026-11-24',
    version: '2026-11-23.1',
    changes: [
      'Rules unchanged; no result changed. Pest control fees page: the title, main heading and description now use “pest control”, and the description and the heading on names also use “extermination”; each keeps the condition that the tenant in no way contributed to the infestation. The rule section now opens with a question heading and a direct answer, and the page has a chart of how FeeState checks a pest treatment charge, in three branches. The statute’s own words (“pest abatement or removal”) stay in the answer and the rule.',
      'New page, Illinois HB 3564 compliance for landlords: the work in the order it comes up (which leases are covered, every fee by what it pays for, the lease’s first page, listings, local rules, renewals and records), with the free tool for each step and an animated chart of the steps. It restates what the FAQ and the guides already say, names no result that says a lease as a whole meets the law, and was checked against the enacted text with AI assistance; reviewed by an Illinois-licensed attorney on November 26, 2026.',
      'Into the checker from a page: each prohibited-fee page, fee guide and the application fee page has a button that opens the fee checker with that fee in the list (only the kind of charge is chosen; what it pays for is still yours to answer), plus the application fee, security deposit and late fee when the list is empty. The Chicago and Cook County pages open it with the location chosen, and show an animated example of the local late fee limit added to the state law. No result changed.',
      'Links: the Illinois page lists the ten prohibited-fee pages; the tenants page links each prohibited fee to its page; the prohibited fees page links its pest example; the FAQ adds “Can a landlord charge a tenant for pest control?”; the Chicago page adds a short pest control section restating § 7-28-830 and § 14X-3-308 as already shown on the pest control fees page, with the leases the state rule covers. Checked against the enacted text with AI assistance; reviewed by an Illinois-licensed attorney on November 26, 2026.',
    ],
  },
  {
    date: '2026-11-23',
    version: '2026-11-23.1',
    changes: [
      'Wording corrected after an AI-assisted check against the enacted statute and local ordinances (765 ILCS 705/35, Chicago Municipal Code §§ 5-12-080 and 5-12-081, Cook County Code §§ 42-106 and 42-111), with the bill’s Senate amendments checked for its history. No result changed status; the wording of some results and pages changed.',
      'Deposits: a bar on charging both a deposit and a move-in fee was proposed in several Senate amendments, not only in an early draft. FeeState treats a charge called a deposit that is not refundable as a fee and checks what it pays for; the site had said any payment that is not refundable is a fee, which would take in rent paid in advance.',
      'Chicago deposit interest: for a deposit held more than six months, interest accrues from the start date of the rental term in the agreement, at the City’s rate in effect when the agreement was made or renewed, and is paid in cash or as a credit against rent within 30 days after each 12-month rental period. Suburban Cook County: the part of a deposit above one month’s rent may be paid in installments, in full within six months after the lease takes effect, or with the rest of the deposit; the 48-hour return of all deposits applies when the rental agreement is terminated under § 42-106(f).',
      'Local rules: §35(d) names who may regulate rental fees: home rule units, non-home rule municipalities and, for unincorporated areas, non-home rule counties, as long as their rules are no less strict than the section. Administrative fees: the FAQ and the checker give the prohibited items from §35(c)(3), (6) and (9) closer to the statute’s words, and say that holding a mixed charge that cannot be separated is FeeState’s approach.',
      'Parts of the FAQ, the first-page guide, the guide to HB 3564 and the Chicago and Cook County pages were reviewed by an Illinois-licensed attorney before these changes; the same attorney reviewed the changes with the whole site on November 26, 2026.',
    ],
  },
  {
    date: '2026-11-23',
    version: '2026-11-21.1',
    changes: [
      'Rules unchanged; no result changed. Four new guides for common fees that §35 does not prohibit by name: late fees, security deposits, administrative fees and amenity fees. They restate what the rules data and the existing pages already say (no state cap on late fees or deposits; how each is shown on the first page; what a fee pays for decides, not its name), and read the Chicago and Cook County figures from the local rules. Each guide has drawings, marked as fictional examples where they use made-up fees: excerpts of the generator’s fee page built from the same example data as the home page, a chart of the local late fee formulas and a comparison of deposit limits, both computed from the rules data. Checked against the enacted text with AI assistance; reviewed by an Illinois-licensed attorney on November 26, 2026.',
    ],
  },
  {
    date: '2026-11-21',
    version: '2026-11-21.1',
    changes: [
      'Changes made on the written answers of an Illinois-licensed attorney (November 21, 2026). New statements of law (§35(a) and (b), 765 ILCS 745/12(b), Chicago Municipal Code § 7-28-830 and § 14X-3-308) were checked against their text with AI assistance the same day.',
      'First page: §35(b)’s second sentence says “a fee”, so the site now says a tenant is not liable for a fee left off the first page, not only a non-optional one, and the generator lists the optional fees a tenant chose by default. A fee charged only when something happens is listed in its own section with what triggers it; the checker asks for the trigger and holds the fee until it has one. A refundable security deposit is shown on its own line, outside every fee total. An application fee already paid is shown as paid (“Balance due: $0”), outside the amount due at signing.',
      'Repair of damage a tenant caused, at actual cost, is no longer treated as a fee for the fee page: the result says to describe that liability in the lease and keep evidence of the loss. Pest treatment now has two answers: the tenant’s contribution is established (in Chicago, with the city’s pest-control duties to confirm), or not yet known (the charge is held).',
      'Application fees: the checker asks whether an applicant who provides a reusable screening report meeting 765 ILCS 705/30 pays the fee, and gives no favourable result until that is answered; charging such an applicant is marked prohibited, and an unsettled answer is “not enough information”. A bill above the provider’s receipt is still marked prohibited, and the result now says which part is unsupported: for an $80 bill and a $65 receipt, the extra $15.',
      'Every favourable result now carries: “Based on your answers, this check found no issue under the provisions listed below”, with the rules date and what was checked locally. The report adds that results depend on accurate, complete answers and that using the tool creates no attorney-client relationship.',
      'Fee addendum: the signed copy keeps only the template name, rules version and date at its foot; the reminder to have an Illinois attorney review it moved to the note shown before download. Wording pack: the renewal notice no longer repeats one-time charges paid at move-in, and the background-check notice says 765 ILCS 705/30 can still bar a fee of $50 or less.',
      'Page text: the prohibited-fee pages’ “Our reading” lines on (c)(4), (c)(5), (c)(7), (c)(9), (c)(10) and (c)(11) follow the attorney’s answers. The FAQ, the guide to HB 3564 and the tenants page add what counts as a new agreement at renewal or holdover, recording the date a lease is entered into, how to handle a fee left off the first page (stop collecting it, refund what was collected improperly; §35 sets no refund deadline and no express cure), and that other laws can cap deposits. The listing page quotes the statute’s definition of a listing. Answers that can be read alone now state the leases covered and the exemption.',
      'The open question about page order (whether the fee page right after the Safer Homes summary counts as the first page under §35(b)) is now said next to the download and print buttons and explained on the first-page guide, and no longer repeated in each fee’s result, under the generator’s page-order line, in the FAQ, on the checklist or on the Landlord Pack page.',
    ],
  },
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
      'Page text the same day, no result changed: on each prohibited-fee page, the answers under “Questions landlords ask” were rewritten so each can be quoted on its own, naming the subsection, the leases covered (residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units) and the item’s own conditions. Readings are still marked “Our reading”. Some page titles and search descriptions were shortened. Checked against the enacted text with AI assistance on November 20; reviewed by an Illinois-licensed attorney on November 26, 2026.',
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
      'No result changed. The section numbers were checked with AI assistance against the enacted ordinance and a copy of the codified code; these changes were made after the attorney review of 2026-11-17 and were reviewed by an Illinois-licensed attorney on November 26, 2026.',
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
      'These changes were made after the attorney review of 2026-11-17 and were reviewed by an Illinois-licensed attorney on November 26, 2026.',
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
  /**
   * The review covered the whole site as published on its date: every page published by then, the
   * fee checker and its result wording, the terms and the privacy page. The line at the top of those
   * pages names it; a page published later does not inherit it, and a page whose `updated` date is
   * later says so.
   */
  wholeSite?: boolean;
  /**
   * The review covered these pages in full, as published on its date, and not the rest of the site:
   * a new page whole, a page changed after an earlier review with its changes (2026-12-06: hb-3564).
   * The line at the top of each names it, as for a whole-site review; other pages keep theirs.
   */
  pages?: string[];
  /** Rules version the review was made against. */
  rulesVersion?: string;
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
    note: 'Changes are in version 2026-11-18.1. They were made after the attorney review above and were reviewed by an Illinois-licensed attorney on November 26, 2026.',
  },
  {
    step: 'Cook County RTLO section numbers checked against the codified Cook County Code, AI-assisted',
    state: 'done',
    date: '2026-11-19',
    by: 'ai',
    note: 'Codified as Cook County Code ch. 42, art. IV, §§ 42-101 to 42-116 (enacted as §§ 42-801 to 42-816). Checked against the enacted ordinance and a copy of the codified code; the current online supplement could not be opened from here. Changes are in version 2026-11-19.2 and were reviewed by an Illinois-licensed attorney on November 26, 2026.',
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
    note: 'Covered the tenant documents (title, statements on coverage and on the exemption, page order after the Safer Homes summary), how application charges add up against the $50 cap and the receipt rule, adding late charges on the same month’s rent, Chicago and Cook County exclusions, the Cook County exclusion notice, and the checkout and privacy wording. Changes made on that advice are in version 2026-11-20.1. The same attorney reviewed the whole site on November 26, 2026.',
  },
  {
    step: 'Written answers to a second set of questions, from the same Illinois-licensed attorney',
    state: 'done',
    date: '2026-11-21',
    by: 'attorney_il',
    note: 'Questions on the site as of rules version 2026-11-20.1: the fee page and the Safer Homes summary; application charges, the receipt rule and reusable screening reports; late charges, remedies and exclusions in Chicago and Cook County; the LLC point on owner occupancy; what counts as non-optional; contingent charges, deposits and an application fee already paid; leases entered into on January 1, 2027, renewals and holdovers; the “Our reading” lines on the prohibited-fee pages; administrative fees; fixing a lease already signed; the guides, checklist and Landlord Pack documents; local rules under §35(d); the product and the result wording. Changes made on those answers are in version 2026-11-21.1; the same attorney reviewed them with the whole site on November 26, 2026.',
  },
  {
    step: 'Statute, ordinance and case text behind the Illinois attorney’s November 21 answers checked, AI-assisted',
    state: 'done',
    date: '2026-11-21',
    by: 'ai',
    note: '765 ILCS 705/35(a) and (b) in P.A. 104-0479 (and P.A. 104-0514, which changed only the effective date), 765 ILCS 745/12(b) with §§ 1 and 5, Chicago Municipal Code § 7-28-830 and § 14X-3-308, and Roth v. Dillavou, 359 Ill. App. 3d 1023 (2005).',
  },
  {
    step: 'Review of the whole site by the same Illinois-licensed attorney',
    state: 'done',
    date: '2026-11-26',
    by: 'attorney_il',
    wholeSite: true,
    rulesVersion: '2026-11-23.1',
    note: 'Every page as published on November 26, 2026, at rules version 2026-11-23.1, including the changes made on the earlier answers and after them, the fee checker and its result wording, the terms of sale and the privacy page. No changes were requested.',
  },
  {
    step: 'Review of the four guides published after the whole-site review, by an Illinois-licensed attorney',
    state: 'done',
    date: '2026-12-03',
    by: 'attorney_il',
    pages: ['move-in-fee', 'utility-fee', 'pet-fee', 'renters-insurance'],
    rulesVersion: '2026-11-23.1',
    note: 'Move-in fees, utility charges, pet fees and pet rent, and renters insurance, each as published on December 3, 2026, at rules version 2026-11-23.1, and the links to the first three added to existing pages on November 26, 2026. No changes were requested. Other pages keep the date of the whole-site review.',
  },
  {
    step: 'Review of the pages published or changed after the December 3 review, by an Illinois-licensed attorney',
    state: 'done',
    date: '2026-12-06',
    by: 'attorney_il',
    pages: ['hb-3564', 'late-fee-calculator', 'cook-county-security-deposit', 'rental-fee-glossary'],
    rulesVersion: '2026-11-23.1',
    note: 'The late fee calculator, the suburban Cook County security deposits page and the fee name glossary (published December 4, 2026); the guide to HB 3564, with the overview video and the wording added on December 5, 2026; the video itself, with its title, description and chapters on YouTube; the Videos section of the privacy page; the links to the new pages; and the documents in the Word document pack. Each as published on December 6, 2026, at rules version 2026-11-23.1. No changes were requested. Other pages keep the date of their earlier review.',
  },
];

/**
 * Pages with content inside the Illinois-licensed attorney's answers, by the date of the answers,
 * and what that content is. Only these pages name that review, and only for this content.
 * `changed`: the page was changed on those answers the same day.
 * `changedSince`: what in that content changed later, and when.
 * attorneyReviewRows says whether a later whole-site review covered each change.
 */
interface IllinoisScope {
  scope: string;
  changed?: boolean;
  changedSince?: { on: string; what: string };
}
const ILLINOIS_REVIEW_BY_PAGE: Record<string, Record<string, IllinoisScope>> = {
  '2026-11-19': {
    'first-page-disclosure': { scope: 'the page title, the statements on coverage and the exemption, and the page order after the Safer Homes summary' },
    'landlord-pack': { scope: 'the tenant documents’ title, statements on coverage and the exemption, and page order' },
    'application-fee': { scope: 'how application charges add up against the $50 cap and the receipt rule for a background check' },
    'chicago-rlto': { scope: 'adding late charges on the same month’s rent and what an excluded unit still owes' },
    'cook-county-rtlo': { scope: 'adding late charges on the same month’s rent, the exclusion notice under § 42-102(b) and what an excluded residence still owes' },
  },
  '2026-11-21': {
    'first-page-disclosure': {
      scope: 'the page order after the Safer Homes summary, what counts as non-optional, fees charged only when something happens, security deposits and an application fee already paid',
      changed: true,
      changedSince: { on: '2026-11-23', what: 'the line on a non-refundable payment was narrowed to a charge called a deposit' },
    },
    'landlord-pack': { scope: 'the fee addendum, its footer and the disclosure wording pack', changed: true },
    'application-fee': { scope: 'the receipt rule for a background check and reusable screening reports under 765 ILCS 705/30', changed: true },
    'chicago-rlto': {
      scope: 'late charges and remedies, what an excluded unit still owes, and the deposit deadlines',
      changedSince: { on: '2026-11-23', what: 'the deposit interest line and the sentence on who may regulate fees under §35(d) were revised' },
    },
    'cook-county-rtlo': {
      scope: 'late charges and remedies, the exclusion notice, the deposit deadlines and the move-in fee estimate',
      changedSince: { on: '2026-11-23', what: 'the deposit installment line, the condition for the 48-hour return and the sentence on who may regulate fees under §35(d) were revised' },
    },
    'hb-3564': {
      scope: 'what counts as non-optional, leases entered into on January 1, 2027, renewals and holdovers, deposits, and local rules under §35(d)',
      changed: true,
      changedSince: { on: '2026-11-23', what: 'the sentence on §35(d) was reworded to name who may regulate rental fees' },
    },
    faq: {
      scope: 'fixing a lease already signed and remedies, renewals, leases entered into on January 1, 2027, deposits and administrative fees',
      changed: true,
      changedSince: { on: '2026-11-23', what: 'the deposit and move-in fee answer’s account of the bill’s history and the administrative fee answer were corrected' },
    },
    tenants: { scope: 'a fee left off the first page, remedies and records', changed: true },
    'listing-disclosure': { scope: 'the listing rule, application fees in the listing and what the listing checker cannot tell', changed: true },
    'compliance-checklist': { scope: 'the checklist items', changed: true },
    'application-add-on-fee': { scope: 'the “Our reading” lines' },
    'eviction-notice-fee': { scope: 'the “Our reading” lines', changed: true },
    'after-hours-maintenance-fee': { scope: 'the “Our reading” lines', changed: true },
    'maintenance-trip-fee': { scope: 'the “Our reading” lines', changed: true },
    'routine-maintenance-fee': { scope: 'the “Our reading” lines', changed: true },
    'pest-control-fee': { scope: 'the “Our reading” lines', changed: true },
    'move-in-move-out-inspection-fee': { scope: 'the “Our reading” lines', changed: true },
  },
};

/** The Illinois-licensed attorney's completed reviews that cover a page, oldest first. */
function illinoisReviewsOf(slug: string, steps: ReviewStep[]): { date: string; scope: IllinoisScope }[] {
  return steps
    .filter((s) => s.by === 'attorney_il' && s.state === 'done' && s.date && ILLINOIS_REVIEW_BY_PAGE[s.date]?.[slug])
    .map((s) => ({ date: s.date!, scope: ILLINOIS_REVIEW_BY_PAGE[s.date!]![slug]! }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Pages whose subject is inside the recorded attorney review. A page not listed here is not in the
 * methodology page's review table, so a new page cannot inherit the claim. Add `changedSince` when
 * reviewed content on a page changes after the review.
 */
const ATTORNEY_REVIEW_BY_PAGE: Record<string, { covered: string; changedSince?: string }> = {
  'first-page-disclosure': {
    covered: 'the first-page placement and document templates',
    changedSince: 'which fees the page lists, its title, the page-order note and the page’s guidance changed on November 19–23, 2026, after that review',
  },
  'landlord-pack': {
    covered: 'the document templates',
    changedSince: 'which fees the documents list, section 5 and the footer of the addendum, the renewal notice and the first page’s title changed on November 19–21, 2026, after that review',
  },
  'chicago-rlto': {
    covered: 'the Chicago items',
    changedSince: 'the deposit deadlines were updated after that review, and the deposit interest line and the §35(d) sentence on November 23, 2026',
  },
  'cook-county-rtlo': {
    covered: 'the Cook County items',
    changedSince:
      'the section numbers were changed to those of the codified County Code, and the deposit deadlines were updated after that review, and the deposit installment and 48-hour return lines and the §35(d) sentence on November 23, 2026',
  },
};

/**
 * The latest Illinois-licensed attorney's answers that covered part of a page (ILLINOIS_REVIEW_BY_PAGE),
 * or null. Named at the top of a page ("in part") only when no whole-site review covers it.
 */
export function pageIllinoisReviewDate(slug: string, steps: ReviewStep[] = REVIEW_STEPS): string | null {
  return illinoisReviewsOf(slug, steps).at(-1)?.date ?? null;
}

/** The latest whole-site review by the Illinois-licensed attorney, or null. */
export function siteIllinoisReview(steps: ReviewStep[] = REVIEW_STEPS): ReviewStep | null {
  return (
    steps
      .filter((s) => s.by === 'attorney_il' && s.state === 'done' && s.wholeSite && s.date)
      .sort((a, b) => a.date!.localeCompare(b.date!))
      .at(-1) ?? null
  );
}

/**
 * What the line at the top of a page says about the Illinois-licensed attorney's review.
 * 'whole': a whole-site review dated on or after the day the page was published, or a review that
 * named the page (`pages`); `updatedAfter` is the page's `updated` date when the page changed after
 * that review.
 * 'part': no whole-site review covers the page, but written answers covered part of it.
 */
export type PageIllinoisReview = { kind: 'whole'; date: string; updatedAfter: string | null } | { kind: 'part'; date: string };

/**
 * Pages published on the day of a whole-site review but after it, by review date. The review covered
 * the site as published before it, so these pages do not inherit it, though their `published` date is
 * the review's date.
 */
export const PUBLISHED_AFTER_REVIEW: Record<string, string[]> = {
  '2026-11-26': ['move-in-fee', 'utility-fee', 'pet-fee'],
};

/** A completed review by the Illinois-licensed attorney that covered the whole of this page. */
function coversWholePage(s: ReviewStep, slug: string, published: string): boolean {
  if (s.by !== 'attorney_il' || s.state !== 'done' || !s.date || s.date < published) return false;
  if (s.wholeSite) return !PUBLISHED_AFTER_REVIEW[s.date]?.includes(slug);
  return !!s.pages?.includes(slug);
}

export function pageIllinoisReview(
  slug: string,
  published: string,
  updated: string,
  steps: ReviewStep[] = REVIEW_STEPS,
): PageIllinoisReview | null {
  const whole = steps
    .filter((s) => coversWholePage(s, slug, published))
    .map((s) => s.date!)
    .sort()
    .at(-1);
  if (whole) return { kind: 'whole', date: whole, updatedAfter: updated > whole ? updated : null };
  const part = pageIllinoisReviewDate(slug, steps);
  return part ? { kind: 'part', date: part } : null;
}

/**
 * Reviews by the Illinois-licensed attorney that covered only the pages they name, made after the
 * latest whole-site review, oldest first (the methodology and About pages).
 */
export function laterPageReviews(steps: ReviewStep[] = REVIEW_STEPS): ReviewStep[] {
  const site = siteIllinoisReview(steps);
  return steps
    .filter((s) => s.by === 'attorney_il' && s.state === 'done' && s.date && !s.wholeSite && s.pages?.length)
    .filter((s) => !site || s.date! > site.date!)
    .sort((a, b) => a.date!.localeCompare(b.date!));
}

/** Dates of the Illinois-licensed attorney's completed reviews, oldest first (the About page). */
export function illinoisReviewDates(steps: ReviewStep[] = REVIEW_STEPS): string[] {
  return steps
    .filter((s) => s.by === 'attorney_il' && s.state === 'done' && s.date)
    .map((s) => s.date!)
    .sort();
}

export interface AttorneyReviewRow {
  slug: string;
  /** What the Illinois-licensed attorney's written answers covered on this page, with the date of each. */
  illinois: string | null;
  /** What the attorney not licensed in Illinois covered, with the date and what changed after. */
  attorney: string | null;
  /** The whole-site review that came after the reviews above, or null. */
  site: string | null;
}

/** What each attorney review covered, page by page, for the methodology page. */
export function attorneyReviewRows(steps: ReviewStep[] = REVIEW_STEPS): AttorneyReviewRow[] {
  const at = steps.find((s) => s.by === 'attorney' && s.state === 'done');
  const site = siteIllinoisReview(steps);
  const on = (s: ReviewStep) => (s.date ? `, ${longDate(s.date)}` : '');
  // A change made before the whole-site review was reviewed with the rest of the site.
  const reviewedLater = (date: string) => !!site && site.date! > date;
  const ilSlugs = Object.values(ILLINOIS_REVIEW_BY_PAGE).flatMap((pages) => Object.keys(pages));
  const slugs = [...new Set([...ilSlugs, ...Object.keys(ATTORNEY_REVIEW_BY_PAGE)])];
  return slugs
    .map((slug) => {
      const reviews = illinoisReviewsOf(slug, steps);
      const il = reviews.map(({ date, scope }) => {
        const changed = scope.changed
          ? `; the page was changed the same day on that advice${reviewedLater(date) ? '' : ', and the changes have not been reviewed since'}`
          : '';
        const since = scope.changedSince
          ? `; on ${longDate(scope.changedSince.on)} ${scope.changedSince.what}${reviewedLater(scope.changedSince.on) ? '' : ', not reviewed since'}`
          : '';
        return `Illinois-licensed attorney, ${longDate(date)}: reviewed ${scope.scope}${changed}${since}.`;
      });
      const review = ATTORNEY_REVIEW_BY_PAGE[slug];
      const earliest = [...reviews.map((r) => r.date), ...(at?.date && review ? [at.date] : [])].sort()[0];
      const anyChange = reviews.some(({ scope }) => scope.changed || scope.changedSince) || !!(at && review?.changedSince);
      return {
        slug,
        illinois: il.length ? il.join(' ') : null,
        attorney:
          at && review
            ? `Attorney not licensed in Illinois${on(at)}: covered ${review.covered}${review.changedSince ? `; ${review.changedSince}` : ''}.`
            : null,
        site:
          site && earliest && reviewedLater(earliest)
            ? `Illinois-licensed attorney, ${longDate(site.date!)}: reviewed the whole page with the rest of the site${
                anyChange ? ', including the changes above' : ''
              }.`
            : null,
      };
    })
    .filter((r) => r.illinois || r.attorney);
}
