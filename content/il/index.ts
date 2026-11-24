import type { ContentPage } from '../types';
import { PRODUCTS } from '@/lib/site';
import { applicationPage, bannedPage, lawPage } from './pages-law';
import { firstPagePage, listingPage } from './pages-disclosure';
import { faqPage, methodologyPage } from './pages-ref';
import { checklistPage, chicagoPage, cookPage, itemPages, packPage, portfolioPage, tenantsPage } from './pages-phase2';
import { samplePage } from './pages-sample';
import { feeGuidePages } from './pages-fees';
import { complianceStepsPage } from './pages-steps';

// Launch pages (with the checker at /il/ these seven make the eight), then phase 2.
export const ilPages: ContentPage[] = [
  lawPage,
  complianceStepsPage,
  bannedPage,
  applicationPage,
  firstPagePage,
  listingPage,
  faqPage,
  methodologyPage,
  chicagoPage,
  cookPage,
  // Common fees §35 does not prohibit by name (late fees, deposits, admin and amenity fees).
  ...feeGuidePages,
  checklistPage,
  tenantsPage,
  samplePage,
  packPage,
  // Always built; shown or hidden at runtime by the admin console (portfolioVisible). Indexed
  // only when the build says the product is live (PRODUCTS.portfolio.live), see noindex there.
  portfolioPage,
  ...itemPages,
];
