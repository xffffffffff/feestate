import type { SiteMenu } from '../types';

// Header navigation for Illinois. Slugs must exist in ./index.ts (checked by a test).
export const ilMenu: SiteMenu = {
  guides: [
    {
      title: 'The law',
      items: [
        { slug: 'hb-3564', label: 'HB 3564 explained' },
        { slug: 'hb-3564-compliance', label: 'Steps for landlords' },
        { slug: 'banned-fees', label: 'Prohibited fees' },
        { slug: 'application-fee', label: 'Application fee cap' },
        { slug: 'faq', label: 'FAQ' },
      ],
    },
    {
      title: 'Other common fees',
      items: [
        { slug: 'late-fee', label: 'Late fees' },
        { slug: 'security-deposit', label: 'Security deposits' },
        { slug: 'move-in-fee', label: 'Move-in fees' },
        { slug: 'admin-fee', label: 'Administrative fees' },
        { slug: 'amenity-fee', label: 'Amenity fees' },
        { slug: 'utility-fee', label: 'Utility charges' },
        { slug: 'pet-fee', label: 'Pet fees' },
        { slug: 'renters-insurance', label: 'Renters insurance' },
      ],
    },
    {
      title: 'Local rules',
      items: [
        { slug: 'chicago-rlto', label: 'Chicago' },
        { slug: 'cook-county-rtlo', label: 'Cook County' },
        { slug: 'cook-county-security-deposit', label: 'Cook County deposits' },
        { slug: 'late-fee-calculator', label: 'Late fee calculator' },
      ],
    },
    {
      title: 'More',
      items: [
        { slug: 'compliance-checklist', label: 'Printable checklist' },
        { slug: 'rental-fee-glossary', label: 'Fee name glossary' },
        { slug: 'tenants', label: 'For tenants' },
        { slug: 'sample-report', label: 'Sample report' },
        { slug: 'methodology', label: 'How we check' },
      ],
    },
  ],
  // Top-level links, next to the Guides menu.
  links: [
    { slug: 'first-page-disclosure', label: 'First page of the lease' },
    { slug: 'listing-disclosure', label: 'Listings' },
    { slug: 'landlord-pack', label: 'Word document pack' },
    // Shown only while the admin console has Portfolio switched on.
    { slug: 'portfolio', label: 'For managers', requires: 'portfolio' as const },
  ],
};
