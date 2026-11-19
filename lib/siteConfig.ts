'use client';

import { useEffect, useState } from 'react';
import { bannerAt, bannerFromConfig, parseBuildBanner, type SiteBannerSetting } from './buildBanner';
import { parseBuildPrices, pricesFromConfig, withoutExpiredPromos, type ProductPrice } from './buildPrices';
import { getConfig, type ServerConfig, type SiteRuntime } from './payments';
import { ALERTS_URL, FEEDBACK_URL, PRODUCTS, UNLOCK_ALL, WAITLIST_URL, type ProductId } from './site';

// Settings the owner changes in the admin console without a rebuild (docs/admin-api.md):
// the site banner, the external form links, whether Portfolio is shown, and what is on sale.
// Read from /api/config and shared by every component that asks. Asked again when the tab is
// shown again or gets focus (at most once a minute), at a known change time (a promotion's or the
// banner's start or end), and after a failed answer; one request at a time.

export interface SiteConfig {
  loaded: boolean;
  /** Payments on (Stripe key and the admin console's sales switch). Until loaded: assumed on. */
  paymentsEnabled: boolean;
  portfolioVisible: boolean;
  /** Products on sale right now, as the server says. */
  onSale: ProductId[];
  banner: SiteBannerSetting | null;
  links: { waitlist: string | null; alerts: string | null; feedback: string | null };
  /** Price per product now (cents), the regular price, and a running promotion. */
  prices: Partial<Record<ProductId, ProductPrice>>;
}

export type { ProductPrice };

// Read from /api/config when the site was built, so the static HTML shows the live price and banner.
const BUILD_PRICES = parseBuildPrices(process.env.NEXT_PUBLIC_BUILD_PRICES);
const BUILD_BANNER = parseBuildBanner(process.env.NEXT_PUBLIC_BUILD_BANNER);

// Build-time values are the fallback: what the site shows if the backend cannot be reached.
const FALLBACK: SiteConfig = {
  loaded: false,
  paymentsEnabled: true,
  portfolioVisible: UNLOCK_ALL, // local previews show everything
  onSale: ['pack'],
  banner: BUILD_BANNER,
  links: { waitlist: WAITLIST_URL || null, alerts: ALERTS_URL || null, feedback: FEEDBACK_URL || null },
  prices: BUILD_PRICES,
};

const FRESH_MS = 60_000;
const RETRY_MS = 15_000;
let failedAt = 0;
let inflight: Promise<void> | null = null;
/** The last answer (null: none, or it failed) and when it came. */
let answer: ServerConfig | null = null;
let answeredAt = 0;
/** The page's answer once it has come, for siteConfigNow(). */
let latest: SiteConfig | null = null;
const listeners = new Set<() => void>();

/** Asks /api/config again unless a good answer is less than a minute old (or `force`). */
function refresh(force = false): Promise<void> {
  if (inflight) return inflight;
  if (!force && answer && Date.now() - answeredAt < FRESH_MS) return Promise.resolve();
  // After a failure, ask again on the next trigger, but not more often than every 15 s.
  if (!force && !answer && failedAt && Date.now() - failedAt < RETRY_MS) return Promise.resolve();
  inflight = getConfig()
    .then(
      (c) => {
        answer = c;
        answeredAt = Date.now();
      },
      () => {
        answer = null; // not cached: the next trigger asks again
        failedAt = Date.now();
      },
    )
    .then(() => {
      latest = merge(answer);
      inflight = null;
      listeners.forEach((l) => l());
    });
  return inflight;
}

/** The next instant at which what the page shows changes by itself (promotion or banner), if any. */
function nextChange(c: ServerConfig | null, now: number): number | null {
  const times = [
    ...(c?.products ?? []).map((p) => p.promo?.endsAt),
    c?.site?.banner?.endsAt,
    BUILD_BANNER?.endsAt,
    ...Object.values(BUILD_PRICES).map((p) => p?.promo?.endsAt),
  ]
    .map((t) => (t ? Date.parse(t) : NaN))
    .filter((t) => Number.isFinite(t) && t > now);
  return times.length ? Math.min(...times) : null;
}

function merge(c: ServerConfig | null): SiteConfig {
  const now = Date.now();
  if (!c) return { ...FALLBACK, banner: bannerAt(FALLBACK.banner, now), prices: withoutExpiredPromos(BUILD_PRICES, now), loaded: true };
  const site = c.site;
  return {
    loaded: true,
    paymentsEnabled: c.paymentsEnabled,
    portfolioVisible: UNLOCK_ALL || Boolean(site?.portfolioVisible),
    onSale: c.products.map((p) => p.id),
    banner: bannerFromConfig(c, now),
    links: {
      waitlist: site?.links?.waitlist ?? FALLBACK.links.waitlist,
      alerts: site?.links?.alerts ?? FALLBACK.links.alerts,
      feedback: site?.links?.feedback ?? FALLBACK.links.feedback,
    },
    prices: pricesFromConfig(c),
  };
}

/**
 * What the site knows right now, without waiting: the server's answer if this page already
 * has it, otherwise the build's snapshot (with promotions that have since ended taken off).
 * Only for components that first render after the page has loaded, such as the checkout sheet;
 * anything in the static HTML must use useSiteConfig(), or hydration would not match.
 */
export function siteConfigNow(): SiteConfig {
  return latest ?? { ...FALLBACK, prices: withoutExpiredPromos(BUILD_PRICES, Date.now()) };
}

/** The price to show for a product: the server's when it has answered, the build's until then. */
export function priceOf(config: SiteConfig, id: ProductId): ProductPrice {
  return config.prices[id] ?? { cents: PRODUCTS[id].price * 100, regularCents: PRODUCTS[id].price * 100, promo: null };
}

/** $39, $19.90 */
export function formatUsd(cents: number): string {
  return `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
}

export function useSiteConfig(): SiteConfig {
  const [config, setConfig] = useState<SiteConfig>(FALLBACK);
  useEffect(() => {
    let timer: number | undefined;
    const update = () => {
      setConfig(latest ?? merge(answer));
      // Wake up at the next known change (a promotion or banner ending), a second after it.
      window.clearTimeout(timer);
      const at = nextChange(answer, Date.now());
      if (at !== null && at - Date.now() < 2 ** 31 - 1) timer = window.setTimeout(() => void refresh(true), at - Date.now() + 1000);
    };
    listeners.add(update);
    const again = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', again);
    window.addEventListener('focus', again);
    if (latest) update();
    void refresh();
    return () => {
      listeners.delete(update);
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', again);
      window.removeEventListener('focus', again);
    };
  }, []);
  return config;
}
