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

describe('search snippets (GEO audit 2026-11-20)', () => {
  it('keep every page title within 60 characters, with the brand only when it fits', async () => {
    const { pageTitle, TITLE_MAX } = await import('@/lib/structuredData');
    for (const p of getPages('il').filter((x) => !x.noindex)) {
      const t = pageTitle(p.title);
      const shown = typeof t === 'string' ? `${t} · FeeState` : t.absolute;
      expect(shown.length, p.slug).toBeLessThanOrEqual(TITLE_MAX);
    }
  });

  it('keep every description within 160 characters', async () => {
    const { STATES } = await import('@/lib/site');
    for (const p of getPages('il')) expect(p.description.length, p.slug).toBeLessThanOrEqual(160);
    for (const s of STATES) expect(s.description.length, s.slug).toBeLessThanOrEqual(160);
  });
});

describe('FAQ structured data', () => {
  it('uses the answers as the FAQ page shows them', async () => {
    const { IL_FAQS } = await import('@/content/il/pages-ref');
    const faq = getPages('il').find((p) => p.slug === 'faq')!;
    expect(faq.faqs).toHaveLength(IL_FAQS.length);
    for (const [i, f] of IL_FAQS.entries()) {
      expect(faq.faqs![i]!.q).toBe(f.q);
      expect(faq.faqs![i]!.a.startsWith(f.short), f.id).toBe(true);
      expect(faq.faqs![i]!.a, f.id).not.toMatch(/\[object|undefined|  /);
    }
    // Inline citations keep their text.
    expect(faq.faqs!.some((f) => f.a.includes('§35(b)'))).toBe(true);
  });

  it('gives each prohibited-fee page answers that stand on their own (40–80 words, with the section)', () => {
    for (const p of getPages('il').filter((x) => x.group === 'item')) {
      expect(p.faqs?.length, p.slug).toBeGreaterThan(0);
      for (const f of p.faqs!) {
        const words = f.a.split(/\s+/).length;
        expect(words, `${p.slug}: ${f.q}`).toBeGreaterThanOrEqual(40);
        expect(words, `${p.slug}: ${f.q}`).toBeLessThanOrEqual(80);
        expect(f.a, `${p.slug}: ${f.q}`).toMatch(/§35\(|Section 35/);
      }
    }
  });
});

describe('full-text file for AI crawlers', () => {
  it('has every public page, word for word, and nothing hidden', async () => {
    const { buildLlmsFullTxt } = await import('@/content/llms');
    const text = buildLlmsFullTxt();
    for (const p of getPages('il').filter((x) => !x.noindex)) expect(text, p.slug).toContain(`/il/${p.slug}/`);
    expect(text).not.toContain('/il/portfolio/');
    expect(text).toContain('Questions landlords ask');
    const pest = getPages('il').find((p) => p.slug === 'pest-control-fee')!;
    expect(text).toContain(pest.faqs![0]!.a);
    expect(text).not.toMatch(/\[object Object\]/);
    // The methodology page says there is no "compliant" state; nothing else may use these words.
    expect(text.replace('There is no “compliant” state.', '')).not.toMatch(/\b(compliant|guarantee[sd]?|certified)\b/i);
    expect(buildLlmsTxt()).toContain('/llms-full.txt');
  });
});

describe('price in the llms files', () => {
  const PACK = '/il/landlord-pack/';
  const withPrices = async (prices: object, run: (short: string, full: string) => void) => {
    const before = process.env.NEXT_PUBLIC_BUILD_PRICES;
    process.env.NEXT_PUBLIC_BUILD_PRICES = JSON.stringify(prices);
    try {
      const { buildLlmsFullTxt } = await import('@/content/llms');
      run(buildLlmsTxt().split('\n').find((l) => l.includes(PACK)) ?? '', buildLlmsFullTxt());
    } finally {
      if (before === undefined) delete process.env.NEXT_PUBLIC_BUILD_PRICES;
      else process.env.NEXT_PUBLIC_BUILD_PRICES = before;
    }
  };

  it('gives the pack its build price and the promotion, in both files', async () => {
    const promo = { label: 'Launch offer', endsAt: '2027-01-01T06:00:00.000Z' };
    await withPrices({ pack: { cents: 1990, regularCents: 3900, promo } }, (short, full) => {
      const price = 'Price: $19.90 one-time (Launch offer, regular price $39; ends Jan 1, 2027, 12:00 AM CST).';
      expect(short).toContain(price);
      expect(full).toContain(price);
      expect(full.match(/^Price: /gm)).toHaveLength(1);
    });
  });

  it('gives the regular price outside a promotion', async () => {
    await withPrices({ pack: { cents: 3900, regularCents: 3900, promo: null } }, (short, full) => {
      expect(short).toMatch(/Price: \$39 one-time\.$/);
      expect(full).toContain('Price: $39 one-time.');
    });
  });

  it('leaves the price out when the build had none', async () => {
    await withPrices({}, (short, full) => {
      expect(short).not.toContain('Price:');
      expect(full).not.toContain('Price:');
    });
  });
});

describe('IndexNow key file', () => {
  it('is one public file whose content is its own name', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const dir = join(__dirname, '..', 'public');
    const keys = readdirSync(dir).filter((f) => /^[A-Za-z0-9-]{8,128}\.txt$/.test(f));
    expect(keys).toHaveLength(1);
    expect(readFileSync(join(dir, keys[0]!), 'utf8')).toBe(keys[0]!.replace(/\.txt$/, ''));
  });
});
