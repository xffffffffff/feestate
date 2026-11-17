'use client';

import { useEffect, useState } from 'react';
import { getConfig, type ServerConfig, type SiteRuntime } from './payments';
import { ALERTS_URL, FEEDBACK_URL, UNLOCK_ALL, WAITLIST_URL, type ProductId } from './site';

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
}

// Build-time values are the fallback: what the site shows if the backend cannot be reached.
const FALLBACK: SiteConfig = {
  loaded: false,
  portfolioVisible: UNLOCK_ALL, // local previews show everything
  onSale: ['pack'],
  banner: null,
  links: { waitlist: WAITLIST_URL || null, alerts: ALERTS_URL || null, feedback: FEEDBACK_URL || null },
};

let pending: Promise<ServerConfig | null> | null = null;
function load(): Promise<ServerConfig | null> {
  pending ??= getConfig().catch(() => null);
  return pending;
}

function merge(c: ServerConfig | null): SiteConfig {
  if (!c) return { ...FALLBACK, loaded: true };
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
  };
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
