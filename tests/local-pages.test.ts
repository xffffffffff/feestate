import { describe, expect, it } from 'vitest';
import { getPage, getPages } from '@/content';
import { IL_FEE_NAMES } from '@/content/il/fee-names';
import { KIND_TITLES, UNSORTED_PAGES, buildGlossary, nameId } from '@/content/il/glossary';
import { IL_ITEMS } from '@/content/il/items-data';
import { COOK_DEPOSIT_INSTALLMENTS, cookOwnOrdinanceSentence, lateExample } from '@/content/il/pages-tools';
import { buildLlmsFullTxt } from '@/content/llms';
import { depositInstallments, depositLimit, lastDayWithin, lateChargesTotal, lateFeeLimit, lateFormulaText, money, suggestedPurposes } from '@/engine';
import { CHECKER_PREFILL, LOCAL_PREFILL, checkerHref, checkerLink, locationFromSearch, prefillFromSearch } from '@/lib/checkerPrefill';
import { ilRuleset as rs } from '@/rules/il';

const chicago = rs.local!.layers.chicago!.limits.late!;
const cook = rs.local!.layers.cook!.limits.late!;
const cookDeposit = rs.local!.layers.cook!.limits.deposit!;

describe('local limit arithmetic (engine/localLimits.ts)', () => {
  it('works out the late fee limits from the rules, as the checker does', () => {
    expect(lateFeeLimit(chicago, 1500)).toBe(60);
    expect(lateFeeLimit(chicago, 500)).toBe(10);
    expect(lateFeeLimit(chicago, 400)).toBe(10);
    expect(lateFeeLimit(cook, 1500)).toBe(35);
    expect(lateFeeLimit(cook, 1000)).toBe(10);
    expect(lateFeeLimit(cook, 1234.5)).toBe(21.73);
    expect(lateFormulaText(chicago, money)).toBe('$10 per month for the first $500 of monthly rent, plus 5% per month of the rent above $500');
  });

  it('adds up the late charges on one month’s rent and finds the last day within the limit', () => {
    const c = { flat: 25, percent: null, daily: 5, days: 4 };
    expect(lateChargesTotal(c, 1500)).toBe(45);
    expect(lateChargesTotal({ flat: null, percent: 5, daily: null, days: null }, 1500)).toBe(75);
    expect(lastDayWithin(c, 1500, 60)).toBe(7);
    // Cents: $0.10 a day for 3 days is exactly $0.30.
    expect(lastDayWithin({ flat: null, percent: null, daily: 0.1, days: null }, 1000, 0.3)).toBe(3);
    // The flat part alone over the limit, or no daily charge.
    expect(lastDayWithin({ flat: 70, percent: null, daily: 5, days: null }, 1500, 60)).toBe(0);
    expect(lastDayWithin({ flat: 25, percent: null, daily: null, days: null }, 1500, 60)).toBeNull();
  });

  it('works out the Cook County deposit cap and the installments above one month', () => {
    expect(depositLimit(cookDeposit, 1200)).toBe(1800);
    expect(depositInstallments(1800, 1200, 6)).toEqual({ above: 600, each: 100, exact: true });
    expect(depositInstallments(2175, 1450, 6)).toEqual({ above: 725, each: 120.83, exact: false });
    expect(depositInstallments(1200, 1200, 6)).toBeNull();
  });

  it('ties the six installments to the ordinance as the rules data words it', () => {
    const rule = cookDeposit.confirm![0]!;
    expect(rule).toContain("above one month's rent");
    expect(rule).toContain('up to six equal installments');
    expect(rule).toContain('§ 42-111(b)');
    expect(COOK_DEPOSIT_INSTALLMENTS).toBe(6);
  });
});

describe('calculator pages', () => {
  it('are live, published after the reviews of November 26 and December 3, and give only the December 6 review', async () => {
    const { pageBylineText } = await import('@/content');
    for (const slug of ['late-fee-calculator', 'cook-county-security-deposit', 'rental-fee-glossary']) {
      const page = getPage('il', slug)!;
      expect(page, slug).toBeDefined();
      expect(page.published! > '2026-12-03', slug).toBe(true);
      const line = pageBylineText('il', page);
      expect(line, slug).toContain('Reviewed by an Illinois-licensed attorney on December 6, 2026');
      expect(line, slug).not.toMatch(/November 26|December 3/);
    }
  });

  it('give a worked example from the calculator’s own arithmetic', () => {
    expect(lateExample()).toMatchObject({ rent: 1500, limit: 60, days: 7, next: 65 });
    expect(cookOwnOrdinanceSentence()).toContain('§ 42-101(d)');
  });

  it('open the checker with the fee, and the place where the page is about one', () => {
    expect(CHECKER_PREFILL.il!['late-fee-calculator']!.patch).toEqual(CHECKER_PREFILL.il!['late-fee']!.patch);
    expect(CHECKER_PREFILL.il!['cook-county-security-deposit']!.patch).toEqual(CHECKER_PREFILL.il!['security-deposit']!.patch);
    expect(LOCAL_PREFILL.il!['cook-county-security-deposit']!.location).toBe('cook');
    const href = checkerHref('il', 'cook-county-security-deposit');
    expect(href).toBe('/il/?fee=cook-county-security-deposit&loc=cook#checker');
    const search = href.slice(href.indexOf('?'), href.indexOf('#'));
    expect(prefillFromSearch('il', search)?.prefill.label).toBe('Security deposit');
    expect(locationFromSearch('il', search)?.location).toBe('cook');
    expect(checkerLink('il', { fee: 'late-fee-calculator', loc: 'chicago' })).toBe('/il/?fee=late-fee-calculator&loc=chicago#checker');
    expect(checkerLink('il', {})).toBe('/il/#checker');
  });

  it('keep the calculators’ inputs and the drawings out of llms-full.txt', () => {
    const full = buildLlmsFullTxt();
    expect(full).toContain('Late fee calculator for Chicago and suburban Cook County');
    expect(full).not.toContain('Days it runs');
    expect(full).not.toContain('Up to one month’s rent');
  });
});

describe('fee name glossary', () => {
  const { sections, unsorted } = buildGlossary();
  const placed = [...sections.flatMap((s) => s.kinds.flatMap((k) => k.names)), ...unsorted];

  it('lists every name once, with an anchor of its own', () => {
    expect(placed.map((n) => n.name).sort()).toEqual([...IL_FEE_NAMES].sort());
    expect(new Set(placed.map((n) => n.id)).size).toBe(placed.length);
    expect(nameId('Wi-Fi fee')).toBe('wi-fi-fee');
  });

  it('has a heading for every kind of name the checker knows', () => {
    for (const s of rs.synonyms) expect(KIND_TITLES[s.id], s.id).toBeTruthy();
  });

  it('sorts each name where the checker suggests it first, and lists the other kinds with it', () => {
    for (const s of sections) {
      for (const n of s.kinds.flatMap((k) => k.names)) {
        const suggested = suggestedPurposes(n.name, rs);
        expect(suggested[0], n.name).toBe(s.purpose);
        expect(n.also.length, n.name).toBe(suggested.length - 1);
      }
    }
    for (const n of unsorted) expect(suggestedPurposes(n.name, rs), n.name).toEqual([]);
    for (const name of Object.keys(UNSORTED_PAGES)) expect(unsorted.some((n) => n.name === name), name).toBe(true);
  });

  it('gives each answer the checker’s own result, and links prohibited items to their pages', () => {
    for (const s of sections) {
      const purpose = rs.purposes.find((p) => p.id === s.purpose)!;
      expect(s.answers.map((a) => a.label)).toEqual(purpose.options.map((o) => o.label));
      purpose.options.forEach((o, i) => {
        const a = s.answers[i]!;
        if (o.outcome.type === 'prohibited') {
          const item = IL_ITEMS.find((x) => x.ruleId === (o.outcome as { rule: string }).rule)!;
          expect(a.status).toBe('prohibited');
          expect(a.href).toBe(`/il/${item.slug}/`);
        }
        if (o.outcome.type === 'unknown') expect(a.status).toBe('unknown');
      });
    }
    const pages = new Set(getPages('il').map((p) => `/il/${p.slug}/`));
    const links = [
      ...sections.flatMap((s) => [...s.answers.map((a) => a.href), ...s.kinds.flatMap((k) => k.hints.map((h) => h.href)), ...s.guides.map((g) => g.href)]),
      ...Object.values(UNSORTED_PAGES),
    ].filter((h): h is string => !!h);
    for (const href of links) expect(pages.has(href), href).toBe(true);
  });

  it('adds no conclusion of its own: the only text written for it is headings and link labels', () => {
    // Names themselves may contain such words ("Legal fee"); the results and prompts come from the rules data.
    const own = [...Object.values(KIND_TITLES), ...sections.flatMap((s) => s.guides.map((g) => g.label))].join(' ');
    expect(own).not.toMatch(/\b(allowed|legal|lawful|prohibited|compliant|guarantee)\b/i);
  });
});
