import { statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import media from '@/content/il/home-media.json';

// Made by scripts/capture-home-media.mjs. Budgets keep the home page light.
const file = (src: string) => statSync(`public${src}`).size;

describe('home page media', () => {
  it('has every file the page refers to, within the size budget', () => {
    for (const m of [media.addendum, media.addendumMobile]) {
      expect(file(m.src), m.src).toBeGreaterThan(1000);
      expect(file(m.src), m.src).toBeLessThan(100 * 1024);
    }
  });

  it('records real sizes, so the page reserves the right space', () => {
    for (const m of [media.addendum, media.addendumMobile]) {
      expect(m.width).toBeGreaterThan(0);
      expect(m.height).toBeGreaterThan(0);
    }
  });
});
