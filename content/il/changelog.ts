// Edit this file when rules change or a review step is completed.
// The methodology page renders it as-is, so keep entries factual and dated.

export interface ChangelogEntry {
  date: string; // ISO
  version: string;
  changes: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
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
   * Who did it. The byline on every page is worked out from these.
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
    step: 'Review by an Illinois-licensed landlord-tenant attorney',
    state: 'pending',
    by: 'attorney_il',
    note: 'Not done. The review above was by an attorney not licensed in Illinois.',
  },
];

/**
 * One line on every content page saying how far review has got. Derived from REVIEW_STEPS,
 * so it changes by itself when a step is marked done. Never says "reviewed" for an AI check.
 */
export function reviewScope(steps: ReviewStep[] = REVIEW_STEPS): string {
  const done = (by: ReviewStep['by']) => steps.some((s) => s.by === by && s.state === 'done');
  if (done('attorney_il')) return 'Reviewed by an Illinois attorney';
  if (done('attorney')) {
    return done('person')
      ? 'Read in full against the statute and reviewed by an attorney (not licensed in Illinois)'
      : 'Reviewed by an attorney (not licensed in Illinois)';
  }
  if (done('person')) return 'Checked against the statute by a person · not yet reviewed by an attorney';
  if (done('ai')) return 'Checked against the statute with AI assistance · not yet read in full by a person or reviewed by an attorney';
  return 'Not yet checked against the statute';
}
