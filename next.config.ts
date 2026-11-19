import type { NextConfig } from 'next';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import { bannerFromConfig } from './lib/buildBanner';
import { pricesFromConfig, withoutExpiredPromos } from './lib/buildPrices';

/**
 * Current public prices and site banner, so the static HTML matches what the browser shows from
 * the first paint. Never fails the build: without an answer the pages show regular prices and no
 * banner until the browser reads /api/config.
 */
async function publicConfig(): Promise<Record<string, string>> {
  const site = process.env.NEXT_PUBLIC_SITE_URL || 'https://feestate.com';
  const api = (process.env.NEXT_PUBLIC_API_BASE || '/api').replace(/\/+$/, '');
  try {
    const res = await fetch(new URL(`${api}/config`, site), { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const config: unknown = await res.json();
    const banner = bannerFromConfig(config, Date.now());
    return {
      NEXT_PUBLIC_BUILD_PRICES: JSON.stringify(withoutExpiredPromos(pricesFromConfig(config), Date.now())),
      NEXT_PUBLIC_BUILD_BANNER: banner ? JSON.stringify(banner) : '',
    };
  } catch (err) {
    console.warn(`Could not read ${api}/config; the static pages will show regular prices and no banner.`, err);
    return { NEXT_PUBLIC_BUILD_PRICES: '{}', NEXT_PUBLIC_BUILD_BANNER: '' };
  }
}

// Static export: `next build` writes plain files to out/. There is no server at
// runtime, so redirects/headers live in nginx (deploy/nginx/) and Cloudflare.
export default async function config(phase: string): Promise<NextConfig> {
  return {
    output: 'export',
    trailingSlash: true, // /il/ -> out/il/index.html
    images: { unoptimized: true }, // the default image optimizer needs a server
    reactStrictMode: true,
    poweredByHeader: false,
    env: phase === PHASE_PRODUCTION_BUILD ? await publicConfig() : {},
  };
}
