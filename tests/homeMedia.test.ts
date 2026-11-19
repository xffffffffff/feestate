import { statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import media from '@/content/il/home-media.json';

// Made by scripts/capture-home-media.mjs. Budgets keep the home page light (see docs/GEO plan).
const file = (src: string) => statSync(`public${src}`).size;

describe('home page media', () => {
  it('has every file the page refers to', () => {
    for (const src of [media.checkerDesktop.src, media.checkerMobile.src, media.addendum.src, media.addendumMobile.src, media.demo.mp4, media.demo.poster]) {
      expect(file(src), src).toBeGreaterThan(1000);
    }
  });

  it('stays within the size budgets', () => {
    expect(file(media.checkerDesktop.src)).toBeLessThan(80 * 1024);
    expect(file(media.checkerMobile.src)).toBeLessThan(80 * 1024);
    expect(file(media.addendum.src)).toBeLessThan(100 * 1024);
    expect(file(media.addendumMobile.src)).toBeLessThan(100 * 1024);
    expect(file(media.demo.mp4)).toBeLessThan(1024 * 1024);
  });

  it('records real sizes, so the page reserves the right space', () => {
    for (const m of [media.checkerDesktop, media.checkerMobile, media.addendum, media.addendumMobile, media.demo]) {
      expect(m.width).toBeGreaterThan(0);
      expect(m.height).toBeGreaterThan(0);
    }
  });
});
