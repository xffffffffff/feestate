import { describe, expect, it } from 'vitest';
import { getMenu, getPages } from '@/content';
import { STATES } from '@/lib/site';

describe('header menu', () => {
  for (const state of STATES.filter((s) => s.live)) {
    it(`${state.slug}: every menu link points at a page that exists, once`, () => {
      const menu = getMenu(state.slug);
      expect(menu, 'a live state needs a menu').toBeTruthy();
      const slugs = new Set(getPages(state.slug).map((p) => p.slug));
      const linked = [...menu!.guides.flatMap((g) => g.items), ...menu!.links].map((i) => i.slug);
      for (const slug of linked) expect(slugs.has(slug), slug).toBe(true);
      expect(new Set(linked).size).toBe(linked.length);
    });

    it(`${state.slug}: every guide page can be reached from the header`, () => {
      const menu = getMenu(state.slug)!;
      const linked = new Set([...menu.guides.flatMap((g) => g.items), ...menu.links].map((i) => i.slug));
      // Pages for a single prohibited fee are reached from the prohibited fees table instead.
      const orphans = getPages(state.slug).filter((p) => p.group !== 'item' && !linked.has(p.slug)).map((p) => p.slug);
      expect(orphans).toEqual([]);
    });
  }
});
