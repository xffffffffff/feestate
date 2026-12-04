// Build-time configuration. NEXT_PUBLIC_* values are inlined into the client bundle,
// so only public values belong here.

export const BRAND = 'FeeState';

/** The day the site went live (deployed 2026-11-17); every page present then was published that day. */
export const SITE_LAUNCHED = '2026-11-17';

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://feestate.com').replace(/\/+$/, '');

/** FeeState's YouTube channel (footer link, Organization sameAs). Videos: lib/video.ts. */
export const YOUTUBE_CHANNEL_URL = 'https://www.youtube.com/@feestate_W';

/**
 * Google Tag Manager container (Google Analytics is configured inside it). Set
 * NEXT_PUBLIC_GTM_ID to another id to change it, or to an empty string to load no analytics.
 */
export const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID ?? 'GTM-P8M9JSH3';

/** Hosted third-party forms. Empty string hides the button. */
export const FEEDBACK_URL = process.env.NEXT_PUBLIC_FEEDBACK_URL || '';
export const WAITLIST_URL = process.env.NEXT_PUBLIC_WAITLIST_URL || '';

export interface StateInfo {
  slug: string;
  name: string;
  /** Short label for navigation and cards. */
  label: string;
  title: string;
  description: string;
  live: boolean;
}

export const STATES: StateInfo[] = [
  {
    slug: 'il',
    name: 'Illinois',
    label: 'Illinois',
    title: 'Illinois Landlord Fee Checker — HB 3564 (2027)',
    description:
      'Screen your rental fees under 765 ILCS 705/35 for covered Illinois leases entered into after January 1, 2027. Free; your fee list stays in your browser.',
    live: true,
  },
];

export function getState(slug: string): StateInfo {
  const s = STATES.find((x) => x.slug === slug);
  if (!s) throw new Error(`Unknown state "${slug}"`);
  return s;
}

// ---------- phase 2: email alerts and paid products ----------

/** Hosted sign-up form for "tell me when the rules change". Empty string hides it. */
export const ALERTS_URL = process.env.NEXT_PUBLIC_ALERTS_URL || '';

export type ProductId = 'pack' | 'portfolio';

export interface ProductInfo {
  id: ProductId;
  name: string;
  /** Display price in dollars. The amount actually charged is decided by the server. */
  price: number;
  tagline: string;
  /** Path under /<state>/ where the product lives. */
  path: string;
  /**
   * Shown and sold on the site. false: its page is not built, and it is left out of the
   * header, the checkout, the terms and the privacy page. The code stays for later.
   */
  live: boolean;
}

export const PRODUCTS: Record<ProductId, ProductInfo> = {
  pack: {
    id: 'pack',
    name: 'Landlord Pack',
    price: 39,
    tagline: 'Word templates filled in from your fee list',
    path: 'landlord-pack',
    live: true,
  },
  portfolio: {
    id: 'portfolio',
    name: 'Portfolio',
    price: 99,
    tagline: 'One fee check for every property you manage',
    path: 'portfolio',
    // Held back at launch (owner's decision, 2026-11-16).
    live: false,
  },
};

/** Every product the backend knows. Used to read stored purchases. */
export const PRODUCT_IDS = Object.keys(PRODUCTS) as ProductId[];
/** Products on sale on the site. */
export const LIVE_PRODUCT_IDS = PRODUCT_IDS.filter((id) => PRODUCTS[id].live);
/** "Landlord Pack" or "Landlord Pack or Portfolio", for running text. */
export const LIVE_PRODUCT_NAMES = LIVE_PRODUCT_IDS.map((id) => PRODUCTS[id].name).join(' or ');

/** Stripe publishable key (pk_...). Public by design. Empty = payments not connected. */
export const STRIPE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '';

/** Where the payments/entitlement backend lives. Same origin in production. */
export const API_BASE = (process.env.NEXT_PUBLIC_API_BASE || '/api').replace(/\/+$/, '');

/** The site can only sell when it has a publishable key; the server confirms the rest. */
export function onSale(): boolean {
  return Boolean(STRIPE_PUBLISHABLE_KEY);
}

/** Optional address shown for purchase questions. Empty hides it. */
export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || '';

/** Preview builds only (local review, staging). Never set it for the public site. */
export const UNLOCK_ALL = process.env.NEXT_PUBLIC_UNLOCK_ALL === '1';

// ---------- operator and seller ----------

/** Registered name of the company that operates the site and sells its products. */
export const SELLER_NAME = 'WINDX LTD';
export const SELLER_ADDRESS = '71-75 Shelton Street, Covent Garden, London, WC2H 9JQ, United Kingdom';
export const SELLER_COMPANY_NUMBER = '16673173';
export const SELLER_REGISTRATION = `Registered in England and Wales, company number ${SELLER_COMPANY_NUMBER}`;

/**
 * Registration with the UK Information Commissioner's Office (the data protection fee register).
 * It is a registration, not a certification or approval: never call it "certified" or show an ICO
 * logo. The register entry carries the dates; renew it each September.
 */
export const ICO_REGISTRATION = 'ZC256405';
export const ICO_REGISTER_URL = `https://ico.org.uk/ESDWebPages/Entry/${ICO_REGISTRATION}`;
export const ICO_COMPLAINT_URL = 'https://ico.org.uk/make-a-complaint/';
