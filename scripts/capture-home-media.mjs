// Screenshots on the home page, made from the running site so they can be made again whenever
// the documents change. (The checker demo is an HTML/CSS animation, components/CheckerDemo.tsx,
// and needs no capture.)
//
//   1. npm run build with NEXT_PUBLIC_UNLOCK_ALL=0 (what visitors see: no Portfolio, the pack's
//      example documents), and have the preview running: npm run preview
//   2. node scripts/capture-home-media.mjs            (BASE_URL defaults to http://localhost:4173)
//   3. npm run build again for your usual preview
//
// Needs playwright-core (it drives the installed Google Chrome). Starts no server.
// Writes public/media/home/* and content/il/home-media.json (sizes for the page).
// Every shot uses made-up data; the page puts "Fictional example" in each caption.

import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const BASE = (process.env.BASE_URL || 'http://localhost:4173').replace(/\/+$/, '');
const OUT = 'public/media/home';
const MANIFEST = 'content/il/home-media.json';
mkdirSync(OUT, { recursive: true });

// Out of every shot: the sticky header and the site banner, which would cover the top of an element.
const CAPTURE_CSS = `
  .site-header, .site-banner, .skip-link { display: none !important; }
  *, *::before, *::after { caret-color: transparent !important; }
`;

async function webp(input, file, width, quality = 86) {
  const info = await sharp(input).resize({ width, withoutEnlargement: true }).webp({ quality, effort: 6 }).toFile(file);
  return { src: `/${path.relative('public', file)}`, width: info.width, height: info.height, bytes: info.size };
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const manifest = {};

try {
  // The pack's example fee addendum, top of the page, desktop and phone (on a phone the desktop
  // shot would shrink to unreadable text, so it gets its own narrow layout).
  for (const [key, width, height, maxHeight, outWidth, name] of [
    ['addendum', 1120, 900, 620, 1200, 'pack-addendum.webp'],
    ['addendumMobile', 390, 844, 800, 720, 'pack-addendum-mobile.webp'],
  ]) {
    const ctx = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 2,
      locale: 'en-US',
      timezoneId: 'America/Chicago',
      colorScheme: 'light',
      reducedMotion: 'reduce',
    });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/il/landlord-pack/`, { waitUntil: 'networkidle' });
    await page.addStyleTag({ content: CAPTURE_CSS });
    await page.getByRole('tab', { name: 'Fee addendum' }).click();
    const exampleButton = page.getByRole('button', { name: /example/i }).first();
    if (await exampleButton.count()) await exampleButton.click();
    const paper = page.locator('[role="tabpanel"] .paper.doc').first();
    await paper.waitFor();
    if ((await paper.getAttribute('data-mark')) !== 'EXAMPLE') throw new Error('The addendum shown is not the EXAMPLE document');
    await paper.scrollIntoViewIfNeeded();
    // boundingBox() is relative to the viewport; a fullPage clip is relative to the page.
    const box = await paper.boundingBox();
    const scrollY = await page.evaluate(() => window.scrollY);
    // End the shot at the bottom of the last table row or block that fits within maxHeight, so it
    // never cuts through a line of text (a wrapped cell can make a row taller than expected).
    const cut = await paper.evaluate((el, max) => {
      const top = el.getBoundingClientRect().top;
      let best = 0;
      for (const n of el.querySelectorAll('tr, p, h1, h2, h3, li, .fields')) {
        const bottom = n.getBoundingClientRect().bottom - top;
        if (bottom <= max && bottom > best) best = bottom;
      }
      return Math.ceil(best);
    }, maxHeight);
    const shot = await page.screenshot({
      fullPage: true,
      clip: { x: box.x, y: box.y + scrollY, width: box.width, height: Math.min(box.height, cut || maxHeight) },
    });
    manifest[key] = await webp(shot, path.join(OUT, name), outWidth);
    await ctx.close();
  }
} finally {
  await browser.close();
}

writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify(manifest, null, 2));
console.log('Files in', OUT, readdirSync(OUT).join(', '));
