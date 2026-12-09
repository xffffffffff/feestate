import { defineConfig } from '@site-kit/server';

const escapeHtml = value => value.replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

const monitorSources = [
  { id: 'il-705-35', label: '765 ILCS 705/35 (rental fee section)', url: 'https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm', kind: 'html' },
  { id: 'il-752-20', label: '765 ILCS 752/20 (Safer Homes summary on page 1)', url: 'https://www.ilga.gov/documents/legislation/ilcs/documents/076507520K20.htm', kind: 'html' },
  { id: 'il-752-30', label: '765 ILCS 752/30 (remedy)', url: 'https://ilga.gov/documents/legislation/ilcs/documents/076507520K30.htm', kind: 'html' },
  { id: 'idhr-summary-page', label: 'IDHR Summary of Rights for Safer Homes', url: 'https://dhr.illinois.gov/compliance/real-estate-and-housing/summary-of-rights-for-safer-homes-act.html', kind: 'html' },
  {
    id: 'chicago-elms-5-12',
    label: 'Chicago City Council: Chapter 5-12 (RLTO) ordinances (eLMS)',
    url: 'https://api.chicityclerkelms.chicago.gov/matter?search=%225-12%22&top=100',
    kind: 'json',
    list: 'data',
    fields: ['recordNumber', 'type', 'title', 'status', 'subStatus', 'introductionDate', 'finalActionDate'],
    sortBy: 'recordNumber',
  },
  { id: 'cook-rtlo-guidance', label: 'Cook County RTLO guidance and FAQs', url: 'https://www.cookcountyil.gov/rtlo', kind: 'html' },
  { id: 'cook-legistar-rtlo', label: 'Cook County Board: RTLO ordinances and amendments (Legistar)', url: 'https://webapi.legistar.com/v1/cook-county/matters?$filter=(MatterTypeName%20eq%20%27Ordinance%27%20or%20MatterTypeName%20eq%20%27Ordinance%20Amendment%27)%20and%20(substringof(%27Residential%20Tenant%27,MatterTitle)%20or%20substringof(%2742-10%27,MatterTitle)%20or%20substringof(%2742-11%27,MatterTitle))&$select=MatterId,MatterFile,MatterTypeName,MatterName,MatterStatusName,MatterIntroDate,MatterAgendaDate,MatterPassedDate&$orderby=MatterId', kind: 'json' },
];

// Verified HTML article URLs, including the publishers' final permalinks.
const competitorSources = [
  { id: 'illinois-legal-aid', label: 'Illinois Legal Aid Online: rental junk fee ban', url: 'https://www.illinoislegalaid.org/legal-information/rental-junk-fee-ban' },
  { id: 'gould-ratner', label: 'Gould & Ratner: Illinois rental fee changes in 2027', url: 'https://www.gouldratner.com/insight/illinois-rental-fee-changes-in-2027-what-landlords-and-property-managers-need-to-know/' },
  { id: 'clark-hill', label: 'Clark Hill: Illinois landlord fee transparency rules', url: 'https://www.clarkhill.com/news-events/news/illinois-landlord-fee-transparency-rules-take-effect-in-2027/' },
  { id: 'ksn-law', label: 'Kovitz Shifrin Nesbit: new rental fee transparency law', url: 'https://www.ksnlaw.com/blog/illinois-landlords-new-rental-fee-transparency-law-takes-effect-january-1-2027/' },
  { id: 'illinois-realtors', label: 'Illinois REALTORS: junk fees bill shifts to disclosure', url: 'https://www.illinoisrealtors.org/blog/realtor-advocacy-shifts-focus-of-junk-fees-bill-from-caps-and-bans-to-disclosure/' },
  { id: 'cronista', label: "El Cronista (English): Illinois renters' new protections", url: 'https://www.cronista.com/en/today/illinois-renters-will-get-new-protections-against-hidden-fees-in-2027-what-landlords-must-disclose/' },
];

const aiQuestions = [
  { id: 'banned-fees', text: 'What rental fees are banned in Illinois starting in 2027?', target: '/il/banned-fees/' },
  { id: 'hb-3564', text: 'What is Illinois HB 3564 and how does it affect landlords?', target: '/il/hb-3564/' },
  { id: 'hb-3564-steps', text: 'What do Illinois landlords need to do before the rental fee law takes effect?', target: '/il/hb-3564-compliance/' },
  { id: 'application-fee', text: 'Is there a cap on rental application fees in Illinois?', target: '/il/application-fee/' },
  { id: 'late-fee', text: 'Can an Illinois landlord charge a late fee, and how much?', target: '/il/late-fee/' },
  { id: 'admin-fee', text: 'Can Illinois landlords charge administrative or processing fees?', target: '/il/admin-fee/' },
  { id: 'amenity-fee', text: 'Can I charge tenants an amenity fee in Illinois?', target: '/il/amenity-fee/' },
  { id: 'security-deposit', text: 'Are security deposits affected by the Illinois rental fee law?', target: '/il/security-deposit/' },
  { id: 'first-page', text: 'What has to be on the first page of an Illinois lease about fees?', target: '/il/first-page-disclosure/' },
  { id: 'listings', text: 'Do Illinois rental listings have to disclose fees?', target: '/il/listing-disclosure/' },
  { id: 'chicago', text: 'What rental fees are restricted under the Chicago RLTO?', target: '/il/chicago-rlto/' },
  { id: 'cook-county', text: 'Do Cook County landlords have extra rules about rental fees?', target: '/il/cook-county-rtlo/' },
  { id: 'renewal-fee', text: 'Can an Illinois landlord charge a lease renewal fee?', target: '/il/lease-renewal-fee/' },
  { id: 'inspection-fee', text: 'Can a landlord charge a move-in or move-out inspection fee in Illinois?', target: '/il/move-in-move-out-inspection-fee/' },
  { id: 'maintenance-fee', text: 'Can Illinois landlords charge a fee for maintenance visits?', target: '/il/maintenance-trip-fee/' },
  { id: 'eviction-notice-fee', text: 'Can a landlord charge a fee for an eviction notice in Illinois?', target: '/il/eviction-notice-fee/' },
  { id: 'pet-fee', text: 'Can Illinois landlords charge pet fees or pet rent?', target: '/il/pet-fee/' },
  { id: 'tenants', text: 'As a tenant in Illinois, what fees can my landlord no longer charge?', target: '/il/tenants/' },
  { id: 'checklist', text: 'Is there a checklist for Illinois landlords reviewing lease fees for 2027?', target: '/il/compliance-checklist/' },
  { id: 'checker', text: 'Is there a tool to check my Illinois rental fees against the new law?', target: '/il/' },
  { id: 'junk-fee-law', text: 'What is the new Illinois junk fee law for renters and landlords?', target: '/il/hb-3564/' },
  { id: 'section-35', text: 'What does 765 ILCS 705/35 require landlords to do?', target: '/il/hb-3564/' },
  { id: 'junk-fee-ban-act', text: 'Is the Illinois rental fee law the same as the Illinois Junk Fee Ban Act?', target: '/il/faq/' },
  { id: 'effective-date', text: 'When does the Illinois rental fee law take effect?', target: '/il/faq/' },
  { id: 'existing-leases', text: 'Does the Illinois rental fee law apply to leases signed before 2027?', target: '/il/faq/' },
  { id: 'owner-occupied', text: 'Are small owner-occupied buildings exempt from the Illinois rental fee law?', target: '/il/faq/' },
  { id: 'non-optional-fee', text: 'What counts as a non-optional fee in an Illinois lease?', target: '/il/first-page-disclosure/' },
  { id: 'disclosure-template', text: 'Is there a template for the Illinois lease fee disclosure?', target: '/il/landlord-pack/' },
  { id: 'tenant-remedies', text: 'What can an Illinois tenant do if a landlord charges a prohibited fee?', target: '/il/tenants/' },
  { id: 'move-in-fee', text: 'Are move-in fees allowed in Illinois?', target: '/il/move-in-fee/' },
  { id: 'screening-fee', text: 'Can an Illinois landlord charge a separate fee for a credit or background check?', target: '/il/application-add-on-fee/' },
  { id: 'reusable-screening', text: 'Do Illinois landlords have to accept a reusable tenant screening report?', target: '/il/faq/' },
  { id: 'pest-control-fee', text: 'Can Illinois landlords charge tenants for pest control?', target: '/il/pest-control-fee/' },
  { id: 'after-hours-fee', text: 'Can an Illinois landlord charge a fee for after-hours maintenance requests?', target: '/il/after-hours-maintenance-fee/' },
  { id: 'hotline-fee', text: 'Can an Illinois landlord charge tenants for a maintenance hotline?', target: '/il/maintenance-hotline-fee/' },
  { id: 'contact-fee', text: 'Can Illinois landlords charge a fee for contacting the landlord or property manager?', target: '/il/landlord-contact-fee/' },
  { id: 'routine-maintenance-fee', text: 'Can Illinois landlords charge a monthly maintenance fee?', target: '/il/routine-maintenance-fee/' },
  { id: 'chicago-late-fee', text: 'How much can a Chicago landlord charge for a late fee?', target: '/il/late-fee-calculator/' },
  { id: 'cook-deposit', text: 'Is there a security deposit limit in Cook County, Illinois?', target: '/il/cook-county-security-deposit/' },
  { id: 'parking-fee', text: 'Can Illinois landlords charge a separate parking fee?', target: null },
  { id: 'utility-fee', text: 'Can Illinois landlords charge tenants for trash, water or other utilities on top of rent?', target: '/il/utility-fee/' },
  { id: 'payment-fee', text: 'Can an Illinois landlord charge a fee for paying rent online or by credit card?', target: null },
  { id: 'lease-break-fee', text: 'Can an Illinois landlord charge an early lease termination fee?', target: null },
  { id: 'zillow-listings', text: 'Do Zillow listings for Illinois rentals have to show all fees?', target: '/il/listing-disclosure/' },
  { id: 'cleaning-fee', text: 'Can an Illinois landlord charge a move-out cleaning fee?', target: null },
  { id: 'key-fee', text: 'Can an Illinois landlord charge for lost keys or lockouts?', target: null },
  { id: 'renters-insurance', text: 'Can an Illinois landlord require renters insurance or charge a fee for it?', target: '/il/renters-insurance/' },
  { id: 'nsf-fee', text: 'Can an Illinois landlord charge a returned check (NSF) fee?', target: null },
  { id: 'technology-fee', text: 'Can an Illinois landlord charge a technology or smart home fee?', target: null },
  { id: 'sublet-fee', text: 'Can an Illinois landlord charge a fee to sublet or add a roommate?', target: null },
  { id: 'holding-deposit', text: 'Can an Illinois landlord charge a holding deposit to reserve an apartment?', target: null },
  { id: 'hoa-fee', text: 'Can an Illinois landlord pass condo or HOA fees on to a tenant?', target: null },
  { id: 'new-fee-mid-lease', text: 'Can an Illinois landlord add a new fee in the middle of a lease?', target: null },
  { id: 'raise-rent-instead', text: 'Can an Illinois landlord raise the rent instead of charging fees?', target: null },
  { id: 'property-managers', text: 'What do Illinois property managers need to change before the 2027 rental fee law?', target: null },
  { id: 'penalties', text: 'What are the penalties for Illinois landlords who charge banned fees?', target: null },
  { id: 'deposit-return', text: 'How long does an Illinois landlord have to return a security deposit?', target: null },
  { id: 'other-states', text: 'Which other states ban junk fees in rental housing?', target: null },
];

export default defineConfig({
  name: 'FeeState',
  siteUrl: 'https://feestate.com',
  currency: 'usd',
  products: [
    { id: 'pack', name: 'Landlord Pack', priceCents: 3900 },
    { id: 'portfolio', name: 'Portfolio', priceCents: 9900 },
  ],
  onSale: ['pack'],
  statementDescriptorSuffix: 'FEESTATE',
  receiptDescription: product => `FeeState ${product.name}`,
  restorePath: '/unlock/',
  emails: {
    restore({ link }) {
      const subject = 'Your FeeState access link';
      const expiry = 'This link expires in 30 minutes and can be used once.';
      const unsolicited = 'If you did not ask for it, you can ignore this email.';
      const url = escapeHtml(link);
      return {
        subject,
        text: `${subject}: ${link}\n\n${expiry}\n${unsolicited}`,
        html: `<p>${subject}: <a href="${url}">${url}</a></p><p>${expiry}</p><p>${unsolicited}</p>`,
      };
    },
  },
  dbFile: 'feestate.db',
  links: ['waitlist', 'alerts', 'feedback'],
  flags: { portfolioVisible: false },
  analytics: {
    events: [
      'checker_first_input', 'check_started', 'report_generated', 'report_copied', 'report_printed',
      'listing_checked', 'draft_printed', 'checkout_started', 'checkout_payable', 'purchase_completed',
    ],
    conversions: ['check_started', 'checkout_started', 'purchase_completed'],
  },
  userAgent: 'FeeStateBot (https://feestate.com)',
  // The kit prefixes alert subjects with the site name.
  monitor: { label: 'monitor', sources: monitorSources },
  competitors: { sources: competitorSources },
  aiCitations: {
    questions: aiQuestions,
    location: { country: 'US', region: 'Illinois' },
    brand: /feestate/i,
  },
  admin: {
    locale: 'en-US',
    timeZone: 'America/Chicago',
    timeZoneLabel: 'Chicago time',
    labels: {
      events: {
        check_started: 'Fee check started',
        report_generated: 'Fix-it report shown',
        report_copied: 'Report copied',
        report_printed: 'Report printed',
        listing_checked: 'Listing checked',
        draft_printed: 'First page printed',
        checkout_started: 'Checkout opened',
        purchase_completed: 'Purchase completed',
      },
      flags: {
        portfolioVisible: {
          label: 'Portfolio shown on the site',
          description: 'Controls Portfolio visibility. Set its sale availability separately. Search engines index the page only after a rebuild with PRODUCTS.portfolio.live = true.',
        },
      },
      links: {
        waitlist: { label: 'Waitlist', description: 'Shown on the report and when a product is not on sale.' },
        alerts: { label: 'Email me when the rules change', description: 'Shown on the report and the printable checklist.' },
        feedback: { label: 'Anonymous feedback', description: 'Shown on the report.' },
      },
    },
    primaryAction: {
      event: 'check_started',
      label: 'start a check',
      advice: 'Make the way into the checker easier to find on this page.',
      skipPaths: ['/il/'],
    },
    purchaseEvent: 'purchase_completed',
    trafficNote: 'From Google Analytics. Visitors in the EEA, the UK and Switzerland are measured without cookies and may be undercounted; your own visits from a network that blocks Google are not counted at all.',
    ownDomain: 'feestate.com',
    officialHosts: ['amlegal.com', 'municode.com', 'ecode360.com', 'codepublishing.com'],
    officialGovernment: true,
  },
});
