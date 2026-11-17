import type { SiteMenu } from '../types';
import { PRODUCTS } from '@/lib/site';

// Header navigation for Illinois. Slugs must exist in ./index.ts (checked by a test).
export const ilMenu: SiteMenu = {
  guides: [
    {
      title: 'The law',
      items: [
        { slug: 'hb-3564', label: 'HB 3564 explained' },
        { slug: 'banned-fees', label: 'Prohibited fees' },
        { slug: 'application-fee', label: 'Application fee cap' },
        { slug: 'faq', label: 'FAQ' },
      ],
    },
    {
      title: 'Local rules',
      items: [
        { slug: 'chicago-rlto', label: 'Chicago' },
        { slug: 'cook-county-rtlo', label: 'Cook County' },
      ],
    },
    {
      title: 'More',
      items: [
        { slug: 'compliance-checklist', label: 'Printable checklist' },
        { slug: 'tenants', label: 'For tenants' },
        { slug: 'methodology', label: 'How we check' },
      ],
    },
  ],
  // Top-level links, next to the Guides menu.
  links: [
    { slug: 'first-page-disclosure', label: 'First page of the lease' },
    { slug: 'listing-disclosure', label: 'Listings' },
    { slug: 'landlord-pack', label: 'Word document pack' },
    ...(PRODUCTS.portfolio.live ? [{ slug: 'portfolio', label: 'For managers' }] : []),
  ],
};
