import type { PageOrder } from '@/engine';

// How the §35(b) first-page disclosure sits with the Summary of Rights for Safer Homes, which the
// Summary of Rights for Safer Homes Act (765 ILCS 752/20) requires as the first page of a written
// residential lease, signed by each tenant at the bottom of each page. Not the Safe Homes Act
// (765 ILCS 750), which is a different law.
//
// EDIT THIS FILE when the Attorney General or a court addresses §35(b), or IDHR changes its position:
//   - update status, asOf, heading and note
//   - mark a confirmed option with `official: true` and adjust the wording
//   - markDraft: false means no generated first page ever carries a DRAFT mark — free generator,
//     Landlord Pack, print, Word and copied text alike. Open items are still listed on screen.
//     Owner's decision, 2026-11-16.
// The generator, the page copy, the document footer and the delivery note all read from here.
//
// History
//   2026-11-15  Asked IDHR. Three options: lease_first, summary_first, undecided.
//   2026-11-16  IDHR replied (email to FeeState; do not publish the email or its addressee).
//               It said: the summary must be attached as the first page of a written residential
//               lease, signed or initialled on each page; putting it at the back does not satisfy
//               that; nothing in that law prohibits putting the §35(b) fee and utility
//               disclosures on page 1 of the lease agreement right after the summary.
//               The email cites "Section 27(c) of the Safe Homes Act (765 ILCS 750/27)". Checked
//               against ILGA (Codex, 2026-11-16): 750/27 is about nondisclosure; the first-page
//               rule is 752/20, and it says "signature", not initials. The site cites 752/20 and
//               says signature. IDHR does not interpret §35 (outside its
//               jurisdiction) and pointed to private counsel, industry associations and the
//               Attorney General. lease_first and undecided were withdrawn as a result.

export interface PageOrderOption {
  id: PageOrder;
  label: string;
  basis: string;
  official?: boolean;
}

export interface FirstPagePolicy {
  /** 'pending' while how §35(b) reads "first page" is not confirmed. */
  status: 'pending' | 'resolved';
  asOf: string;
  heading: string;
  note: string;
  /** The first option is the default. One option: shown as a statement, not a choice. */
  options: PageOrderOption[];
  /** Whether a first page with open items is marked DRAFT. false: never marked. */
  markDraft: boolean;
  /**
   * Said wherever the page is handed over (download, print and copy buttons; the Word file's
   * description), not printed on the page itself: the order of the pages and what is still open.
   */
  deliveryNote: string;
}

export const IL_FIRST_PAGE_POLICY: FirstPagePolicy = {
  status: 'pending',
  asOf: '2026-11-16',
  heading: 'Where this page goes: what IDHR told us, and what is still open',
  note: 'Illinois law (765 ILCS 752/20) requires the Summary of Rights for Safer Homes as the first page of a written residential lease, signed by each tenant at the bottom of each page. The Illinois Department of Human Rights told us that putting the summary at the back of the lease does not meet that requirement, and that nothing in that law prohibits putting the fee and utility disclosures on page 1 of the lease agreement right after the summary. IDHR does not interpret the fee law itself: whether that page is “the first page of the lease” under §35(b) has not been confirmed by the Attorney General or a court.',
  markDraft: false,
  deliveryNote:
    'Before you use this page: put the Summary of Rights for Safer Homes first, signed by each tenant at the bottom of each page, then this page as page 1 of the lease agreement. Whether that page is the first page under §35(b) has not been confirmed by the Attorney General or a court. Check that it prints on one page, and open the Word file to check it there too: Word lays out pages on its own.',
  options: [
    {
      id: 'summary_first',
      label: 'After the Summary of Rights for Safer Homes, as page 1 of the lease agreement',
      basis: 'The order IDHR told us the summary law allows. Whether this page counts as the “first page” for §35(b) is not confirmed; ask an Illinois attorney.',
    },
  ],
};
