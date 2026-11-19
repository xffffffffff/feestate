// Screenshots and the short demo video on the home page, made from the running site so they
// can be made again whenever the checker or the documents change.
//
//   1. npm run build with NEXT_PUBLIC_UNLOCK_ALL=0 (what visitors see: no Portfolio, the pack's
//      example documents), and have the preview running: npm run preview
//   2. node scripts/capture-home-media.mjs            (BASE_URL defaults to http://localhost:4173)
//   3. npm run build again for your usual preview
//
// Needs playwright-core (it drives the installed Google Chrome) and ffmpeg for the video.
// Starts no server. Writes public/media/home/* and content/il/home-media.json (sizes for the page).
// Every frame uses made-up data and carries a "Fictional example" label.

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const BASE = (process.env.BASE_URL || 'http://localhost:4173').replace(/\/+$/, '');
const OUT = 'public/media/home';
const MANIFEST = 'content/il/home-media.json';
mkdirSync(OUT, { recursive: true });

// Out of every shot: the sticky header and the site banner (they would cover the top of an
// element), and the highlight a new fee card gets.
const CAPTURE_CSS = `
  .site-header, .site-banner, .skip-link { display: none !important; }
  .fee-card.is-new { animation: none !important; }
  *, *::before, *::after { caret-color: transparent !important; }
`;
// Video only: a bar across the top of every frame. It is CSS on the page, so it is in every frame
// without touching the React tree. The stills carry the label in their caption on the page.
const LABEL_BAR = 36;
const LABEL_CSS = `
  body::before {
    content: 'Fictional example';
    position: fixed; top: 0; left: 0; right: 0; height: ${LABEL_BAR}px; z-index: 99;
    display: flex; align-items: center; justify-content: center;
    background: #17202e; color: #fff; font: 600 13px/1 system-ui, sans-serif; letter-spacing: 0.04em;
  }
`;

const pause = (page, ms) => page.waitForTimeout(ms);

async function newContext(browser, { width, height }) {
  return browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    locale: 'en-US',
    timezoneId: 'America/Chicago',
    colorScheme: 'light',
    reducedMotion: 'reduce',
  });
}

/**
 * Records the page as a run of 2x screenshots taken back to back while the steps run, each with
 * its time. Playwright's own video needs a separate ffmpeg download, and Chrome's screencast only
 * gives CSS-pixel frames, which look soft on a phone or a retina screen.
 */
async function startRecording(page) {
  const frames = [];
  let running = true;
  const loop = (async () => {
    while (running) {
      const t = Date.now() / 1000;
      const data = await page.screenshot({ type: 'png', caret: 'hide' }).catch(() => null);
      if (data) frames.push({ data, t });
    }
  })();
  return {
    async stop() {
      const end = Date.now() / 1000;
      running = false;
      await loop;
      return { frames, end };
    },
  };
}

/** Frames with timestamps -> an ffmpeg concat list that holds each frame until the next one. */
function writeFrames({ frames, end }, dir) {
  mkdirSync(dir, { recursive: true });
  const lines = [];
  frames.forEach((f, i) => {
    const file = `f${String(i).padStart(5, '0')}.png`;
    writeFileSync(path.join(dir, file), f.data);
    const next = i + 1 < frames.length ? frames[i + 1].t : end;
    lines.push(`file '${file}'`, `duration ${Math.max(0.034, next - f.t).toFixed(3)}`);
  });
  lines.push(`file 'f${String(frames.length - 1).padStart(5, '0')}.png'`); // the concat demuxer needs the last file twice
  const list = path.join(dir, 'list.txt');
  writeFileSync(list, `${lines.join('\n')}\n`);
  return list;
}

/** Briefly outline what is about to change, so a viewer of the video can follow it. */
async function point(page, locator) {
  await locator.scrollIntoViewIfNeeded();
  await locator.evaluate((el) => {
    el.style.outline = '3px solid #f2c94c';
    el.style.outlineOffset = '3px';
  });
  await pause(page, 700);
  await locator.evaluate((el) => {
    el.style.outline = '';
    el.style.outlineOffset = '';
  });
}

/** The checker with one fee typed in and its purpose not chosen yet: shot B, and the video's start. */
async function fillChecker(page, slow = 0) {
  await page.goto(`${BASE}/il/`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: CAPTURE_CSS });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.addStyleTag({ content: CAPTURE_CSS });
  const choose = async (legend, label) => {
    const set = page.locator('fieldset', { has: page.locator('legend', { hasText: legend }) });
    await set.locator('label', { hasText: label }).first().click();
  };
  await choose('Where is the property', 'Elsewhere in Illinois');
  await choose('owner live', 'No');
  await choose('When is the lease signed', 'After');
  await page.getByRole('button', { name: 'Continue to your fees' }).click();
  await page.locator('#add-fees-text').fill('Lease renewal fee $150');
  await page.getByRole('button', { name: 'Add fee' }).click();
  const card = page.locator('.fee-card').first();
  await card.waitFor();
  await card.getByLabel('How often').selectOption('one_time');
  await pause(page, 400 + slow);
  return card;
}

async function webp(input, file, width, quality = 86) {
  const info = await sharp(input).resize({ width, withoutEnlargement: true }).webp({ quality, effort: 6 }).toFile(file);
  return { src: `/${path.relative('public', file)}`, width: info.width, height: info.height, bytes: info.size };
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const manifest = {};
const tmp = mkdtempSync(path.join(tmpdir(), 'feestate-media-'));

try {
  // B: the fee card, desktop and phone.
  for (const [key, width, height, outWidth] of [
    ['checkerDesktop', 1120, 900, 1440],
    ['checkerMobile', 390, 844, 720],
  ]) {
    const ctx = await newContext(browser, { width, height });
    const page = await ctx.newPage();
    const card = await fillChecker(page);
    const status = (await card.locator('.badge').first().innerText()).trim();
    if (!/unclear|not enough/i.test(status)) throw new Error(`Expected an unclassified fee, got "${status}"`);
    // Down to just above the card's result line: the fee, the status and the question that matters.
    // boundingBox() is relative to the viewport; a fullPage clip is relative to the page.
    const cardBox = await card.boundingBox();
    const resultBox = await card.locator('.mini-result').boundingBox();
    const scrollY = await page.evaluate(() => window.scrollY);
    const clip = { x: cardBox.x, y: cardBox.y + scrollY, width: cardBox.width, height: Math.round(resultBox.y - cardBox.y - 6) };
    const shot = await page.screenshot({ clip, fullPage: true });
    manifest[key] = await webp(shot, path.join(OUT, `checker-fee-${key === 'checkerDesktop' ? 'desktop' : 'mobile'}.webp`), outWidth);
    await ctx.close();
  }

  // D: the pack's example fee addendum, top of the page, desktop and phone (on a phone the desktop
  // shot would shrink to unreadable text, so it gets its own narrow layout).
  for (const [key, width, height, maxHeight, outWidth, name] of [
    ['addendum', 1120, 900, 620, 1200, 'pack-addendum.webp'],
    ['addendumMobile', 390, 844, 800, 720, 'pack-addendum-mobile.webp'],
  ]) {
    const ctx = await newContext(browser, { width, height });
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
    const box = await paper.boundingBox();
    const scrollY = await page.evaluate(() => window.scrollY);
    const shot = await page.screenshot({
      fullPage: true,
      clip: { x: box.x, y: box.y + scrollY, width: box.width, height: Math.min(box.height, maxHeight) },
    });
    manifest[key] = await webp(shot, path.join(OUT, name), outWidth);
    await ctx.close();
  }

  // E: choosing what the fee pays for, then the report. Recorded at 720x600 CSS px.
  {
    const dir = path.join(tmp, 'frames');
    const ctx = await newContext(browser, { width: 720, height: 600 });
    const page = await ctx.newPage();
    const card = await fillChecker(page, 600);
    await page.addStyleTag({ content: LABEL_CSS });
    // The card starts just under the label bar.
    await card.evaluate((el, bar) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - bar - 12), LABEL_BAR);
    await pause(page, 300);
    const recording = await startRecording(page);
    await pause(page, 1200);
    const purpose = card.getByLabel('What does this fee pay for?');
    await point(page, purpose);
    await purpose.selectOption('renewal');
    await pause(page, 900);
    const renewing = card.locator('label', { hasText: 'Renewing the lease' }).first();
    await point(page, renewing);
    await renewing.click();
    await pause(page, 1800);
    const reportButton = page.getByRole('button', { name: 'See my fix-it report' });
    await point(page, reportButton);
    await reportButton.click();
    await page.locator('#report-title').waitFor();
    await page.locator('#report-title').scrollIntoViewIfNeeded();
    await pause(page, 1500);
    await page.mouse.wheel(0, 260);
    await pause(page, 3000);
    const recorded = await recording.stop();
    await ctx.close();
    if (recorded.frames.length < 5) throw new Error(`Only ${recorded.frames.length} frames were recorded`);
    const list = writeFrames(recorded, dir);
    const seconds = Number((recorded.end - recorded.frames[0].t).toFixed(2));
    const common = ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-an', '-vf', 'fps=30,scale=1080:-2'];
    // H.264 MP4 plays in every current browser; a WebM copy came out larger, so there is none.
    execFileSync('ffmpeg', [...common, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'slow', '-crf', '27', '-movflags', '+faststart', path.join(OUT, 'checker-demo.mp4')]);
    const first = recorded.frames[0].data;
    const poster = await webp(first, path.join(OUT, 'checker-demo-poster.webp'), 1080, 82);
    const size = (f) => Number(execFileSync('stat', ['-f', '%z', path.join(OUT, f)]).toString().trim());
    manifest.demo = {
      mp4: '/media/home/checker-demo.mp4',
      poster: poster.src,
      width: poster.width,
      height: poster.height,
      seconds,
      bytes: { mp4: size('checker-demo.mp4'), poster: poster.bytes },
    };
  }
} finally {
  await browser.close();
  rmSync(tmp, { recursive: true, force: true });
}

writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify(manifest, null, 2));
console.log('Files in', OUT, readdirSync(OUT).join(', '));
