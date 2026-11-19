import type { NextConfig } from 'next';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import { pricesFromConfig, withoutExpiredPromos } from './lib/buildPrices';

/** Current public prices, so the static HTML matches what the browser shows. Never fails the build. */
async function publicPrices(): Promise<string> {
  const site = process.env.NEXT_PUBLIC_SITE_URL || 'https://feestate.com';
  const api = (process.env.NEXT_PUBLIC_API_BASE || '/api').replace(/\/+$/, '');
  try {
    const res = await fetch(new URL(`${api}/config`, site), { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return JSON.stringify(withoutExpiredPromos(pricesFromConfig(await res.json()), Date.now()));
  } catch (err) {
    console.warn(`Could not read prices from ${api}/config; the static pages will show regular prices.`, err);
    return '{}';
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
    env: phase === PHASE_PRODUCTION_BUILD ? { NEXT_PUBLIC_BUILD_PRICES: await publicPrices() } : {},
  };
}
