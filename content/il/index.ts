import type { ContentPage } from '../types';
import { PRODUCTS } from '@/lib/site';
import { applicationPage, bannedPage, lawPage } from './pages-law';
import { firstPagePage, listingPage } from './pages-disclosure';
import { faqPage, methodologyPage } from './pages-ref';
import { checklistPage, chicagoPage, cookPage, itemPages, packPage, portfolioPage, tenantsPage } from './pages-phase2';

// Launch pages (with the checker at /il/ these seven make the eight), then phase 2.
export const ilPages: ContentPage[] = [
  lawPage,
  bannedPage,
  applicationPage,
  firstPagePage,
  listingPage,
  faqPage,
  methodologyPage,
  chicagoPage,
  cookPage,
  checklistPage,
  tenantsPage,
  packPage,
  // Not built while the product is held back; see PRODUCTS.portfolio.live.
  ...(PRODUCTS.portfolio.live ? [portfolioPage] : []),
  ...itemPages,
];
