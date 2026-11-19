'use client';

import { useEffect, useState } from 'react';
import { parseBuildBanner } from './buildBanner';
import { parseBuildPrices, pricesFromConfig, withoutExpiredPromos, type ProductPrice } from './buildPrices';
import { getConfig, type ServerConfig, type SiteRuntime } from './payments';
import { ALERTS_URL, FEEDBACK_URL, PRODUCTS, UNLOCK_ALL, WAITLIST_URL, type ProductId } from './site';

// Settings the owner changes in the admin console without a rebuild (docs/admin-api.md):
// the site banner, the external form links, whether Portfolio is shown, and what is on sale.
// Read once per page load from /api/config and shared by every component that asks.

export interface SiteConfig {
  loaded: boolean;
  portfolioVisible: boolean;
  /** Products on sale right now, as the server says. */
  onSale: ProductId[];
  banner: SiteRuntime['banner'] | null;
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
  portfolioVisible: UNLOCK_ALL, // local previews show everything
  onSale: ['pack'],
  banner: BUILD_BANNER,
  links: { waitlist: WAITLIST_URL || null, alerts: ALERTS_URL || null, feedback: FEEDBACK_URL || null },
  prices: BUILD_PRICES,
};

let pending: Promise<ServerConfig | null> | null = null;
/** The page's answer once it has come, for siteConfigNow(). */
let latest: SiteConfig | null = null;
function load(): Promise<ServerConfig | null> {
  pending ??= getConfig()
    .catch(() => null)
    .then((c) => {
      latest = merge(c);
      return c;
    });
  return pending;
}

function merge(c: ServerConfig | null): SiteConfig {
  if (!c) return { ...FALLBACK, prices: withoutExpiredPromos(BUILD_PRICES, Date.now()), loaded: true };
  const site = c.site;
  return {
    loaded: true,
    portfolioVisible: UNLOCK_ALL || Boolean(site?.portfolioVisible),
    onSale: c.products.map((p) => p.id),
    banner: site?.banner?.enabled && site.banner.text.trim() ? site.banner : null,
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
    let alive = true;
    void load().then((c) => alive && setConfig(merge(c)));
    return () => {
      alive = false;
    };
  }, []);
  return config;
}
