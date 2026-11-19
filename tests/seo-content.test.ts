import { describe, expect, it } from 'vitest';
import { getPages } from '@/content';
import { citationUrl } from '@/content/il/citations';
import { IL_KEY_FACTS } from '@/content/il/facts';
import { IL_ITEMS } from '@/content/il/items-data';
import { buildLlmsTxt } from '@/content/llms';

describe('citations', () => {
  it('link to the official source', () => {
    expect(citationUrl('§35(c)(3)')).toContain('076507050K35');
    expect(citationUrl('765 ILCS 705/35')).toContain('076507050K35');
    expect(citationUrl('765 ILCS 705/30')).toContain('076507050K30');
    expect(citationUrl('Chicago Municipal Code § 5-12-140(h)')).toContain('2639257');
    expect(citationUrl('Chicago Municipal Code § 5-12-080, § 5-12-081')).toContain('2639124');
    expect(citationUrl('Cook County Code § 42-111(a)')).toContain('library.municode.com/il/cook_county');
  });

  it('stay plain text when no official link is on file', () => {
    expect(citationUrl('765 ILCS 752/20')).toBeNull();
  });
});

describe('prohibited-fee pages', () => {
  it('have short summaries that state the date or the statutory limit', () => {
    for (const item of IL_ITEMS) {
      expect(item.metaDescription.length, item.slug).toBeLessThanOrEqual(165);
      expect(item.metaDescription, item.slug).toMatch(/after January 1, 2027|before a court grants/);
    }
  });

  it('link only to fee pages that exist, and each page is linked from another', () => {
    const slugs = new Set(IL_ITEMS.map((i) => i.slug));
    for (const item of IL_ITEMS) for (const r of item.related) expect(slugs.has(r), `${item.slug} -> ${r}`).toBe(true);
    const linked = new Set(IL_ITEMS.flatMap((i) => i.related));
    for (const item of IL_ITEMS) expect(linked.has(item.slug), item.slug).toBe(true);
  });

  it('open with the date and the exemption', () => {
    for (const page of getPages('il').filter((p) => p.group === 'item')) {
      expect(page.lede, page.slug).toContain('entered into after January 1, 2027');
      expect(page.lede, page.slug).toContain('owner-occupied premises with six or fewer units');
    }
  });
});

describe('machine-readable summary', () => {
  it('lists public pages only and keeps the conditions on key facts', () => {
    const text = buildLlmsTxt();
    expect(text).toContain('/il/hb-3564/');
    expect(text).not.toContain('/il/portfolio/');
    expect(IL_KEY_FACTS.join(' ')).toContain('owner-occupied premises with six or fewer units');
    expect(IL_KEY_FACTS.join(' ')).toContain('§35(c)(1)');
    for (const fact of IL_KEY_FACTS.slice(1, 4)) expect(fact).toMatch(/^For covered leases/);
    expect(text).not.toMatch(/\b(compliant|guarantee[sd]?|certified)\b/i);
  });
});
