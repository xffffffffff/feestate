// Starts the real backend for the contract tests: @site-kit/server's createApp with FeeState's own
// server/site.config.js, as server/index.js does in production. Fakes for Stripe, mail, Google, Bing
// and Cloudflare Access are passed in by each test.
//
// The web image is built without server/ in its context (.dockerignore), so the backend tests skip
// there and run wherever both halves exist (this repository with `cd server && npm ci` done).

import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import type { Server } from 'node:http';

const SERVER_DIR = join(__dirname, '..', 'server');
const SITE_CONFIG = join(SERVER_DIR, 'site.config.js');

function kitEntry(): string | null {
  try {
    return createRequire(join(SERVER_DIR, 'package.json')).resolve('@site-kit/server');
  } catch {
    return null;
  }
}

export const HAS_SERVER = existsSync(SITE_CONFIG) && kitEntry() !== null;

export interface KitApp {
  server: Server;
  close: () => Promise<void>;
}

/** The site config the server runs with, as the kit normalized it. */
export type SiteConfig = Record<string, unknown> & {
  name: string;
  products: { id: string; name: string; priceCents: number }[];
  monitor: { label: string; sources: { id: string; label: string; url: string }[] };
  competitors: { sources: { id: string; label: string; url: string }[] };
  aiCitations: { questions: { id: string; text: string; target: string | null }[] };
  admin: Record<string, unknown>;
};

export async function loadKit(): Promise<{ createApp: (options: Record<string, unknown>) => KitApp; config: SiteConfig }> {
  const kit = (await import(/* @vite-ignore */ kitEntry()!)) as {
    createApp: (options: Record<string, unknown>) => KitApp;
    defineConfig: (config: unknown) => SiteConfig;
  };
  const { default: config } = (await import(/* @vite-ignore */ SITE_CONFIG)) as { default: unknown };
  return { createApp: kit.createApp, config: kit.defineConfig(config) };
}

/** Listens on a free local port and returns the API base, e.g. http://127.0.0.1:53000/api. */
export async function listen(app: KitApp): Promise<string> {
  await new Promise<void>((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const address = app.server.address();
  if (!address || typeof address === 'string') throw new Error('no port');
  return `http://127.0.0.1:${address.port}/api`;
}
