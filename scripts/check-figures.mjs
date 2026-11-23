// Screenshots of the figures on guide pages (CLAUDE.md, "新增页面都要配图或动画"), taken from the
// built out/ folder with no server: Playwright answers every request to https://feestate.test/
// from disk and blocks everything else (the API, analytics). Starts no server.
//
//   npm run build
//   node scripts/check-figures.mjs late-fee admin-fee            (page slugs under /il/)
//   SHOTS_DIR=/some/folder node scripts/check-figures.mjs …      (default: feestate-figure-shots in the system temp folder)
//
// For each figure: desktop (1280px) at the finished state, plus a mid-loop frame for animations;
// phone (390px) with reduced motion, i.e. the finished picture. Reports page errors and pages that
// scroll sideways on a phone. Needs playwright-core and the installed Google Chrome.

import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

const slugs = process.argv.slice(2);
if (!slugs.length) {
  console.error('Usage: node scripts/check-figures.mjs <slug> [slug…]   (pages under /il/, after npm run build)');
  process.exit(1);
}
const OUT = path.resolve('out');
const SHOTS = path.resolve(process.env.SHOTS_DIR || path.join(os.tmpdir(), 'feestate-figure-shots'));
if (!existsSync(OUT)) {
  console.error('No out/ folder: run npm run build first.');
  process.exit(1);
}
mkdirSync(SHOTS, { recursive: true });

const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.txt': 'text/plain',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

function fileFor(pathname) {
  let p = path.join(OUT, decodeURIComponent(pathname));
  if (!p.startsWith(OUT)) return null;
  if (p.endsWith(path.sep)) p = path.join(p, 'index.html');
  if (existsSync(p) && statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!existsSync(p) && existsSync(`${p}.html`)) p = `${p}.html`;
  return existsSync(p) ? p : null;
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const problems = [];
for (const [name, viewport, reducedMotion] of [
  ['desktop', { width: 1280, height: 900 }, 'no-preference'],
  ['phone', { width: 390, height: 844 }, 'reduce'],
]) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, reducedMotion });
  await ctx.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.host !== 'feestate.test' || url.pathname.startsWith('/api/')) return route.abort();
    const f = fileFor(url.pathname);
    if (!f) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ status: 200, body: readFileSync(f), contentType: TYPES[path.extname(f)] ?? 'application/octet-stream' });
  });
  for (const slug of slugs) {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => problems.push(`${name} ${slug}: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) problems.push(`${name} ${slug} console: ${m.text()}`);
    });
    await page.goto(`https://feestate.test/il/${slug}/`, { waitUntil: 'load' });
    const figs = page.locator('figure');
    const n = await figs.count();
    if (!n && name === 'desktop') problems.push(`${slug}: no <figure> on the page`);
    for (let i = 0; i < n; i++) {
      const fig = figs.nth(i);
      await fig.scrollIntoViewIfNeeded();
      if (name === 'desktop' && (await fig.locator('.loop').count())) {
        // Restart the loop on screen, then catch it mid-way and at the finished state.
        await fig.evaluate((el) => el.getAnimations({ subtree: true }).forEach((a) => (a.currentTime = 0)));
        await page.waitForTimeout(2200);
        await fig.screenshot({ path: path.join(SHOTS, `${slug}-${i}-${name}-mid.png`) });
        await page.waitForTimeout(4000);
      }
      await fig.screenshot({ path: path.join(SHOTS, `${slug}-${i}-${name}.png`) });
    }
    if (name === 'phone') {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 0) problems.push(`phone ${slug}: the page scrolls sideways by ${overflow}px`);
    }
    console.log(`${name} ${slug}: ${n} figure(s)`);
    await page.close();
  }
  await ctx.close();
}
await browser.close();
console.log(`Screenshots in ${SHOTS}`);
if (problems.length) {
  console.log(`Problems:\n${problems.join('\n')}`);
  process.exitCode = 1;
} else {
  console.log('No page errors, no sideways scrolling.');
}
