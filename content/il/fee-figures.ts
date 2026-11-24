import { EXAMPLE_GROUPS, EXAMPLE_PARTY, EXAMPLE_UTILITIES } from '@/components/docs/examples';
import { buildFirstPage, type Block, type PageOrder } from '@/engine';
import type { LocalLayer, Location } from '@/engine/types';
import { ilRuleset as rs } from '@/rules/il';
import { IL_FIRST_PAGE_POLICY } from '@/rules/il/firstPagePolicy';

/**
 * Data for the figures on the fee guides (late fees, deposits, amenity fees). The fee page excerpts
 * are cut from the real first-page document, built by the same code as the free generator from the
 * same made-up data as the home page excerpt (components/docs/examples.ts), so a figure changes when
 * the template does. The late fee curves are read from the local rules, like the checker.
 */

export type FeePageFocus = 'per-use' | 'deposit' | 'optional';

/** Section headings, as the document writes them (prefix match). */
const FOCUS: Record<FeePageFocus, string> = {
  'per-use': 'Non-optional fees charged only',
  deposit: 'Refundable security deposit',
  optional: 'Optional fees',
};
const SHOWN: Record<FeePageFocus, string[]> = {
  'per-use': ['Recurring', 'Non-optional fees charged only'],
  deposit: ['One-time', 'Refundable security deposit'],
  optional: ['One-time', 'Recurring', 'Optional fees'],
};

export interface FeePageExcerpt {
  /** The title and summary first, then one section per heading. */
  segments: Block[][];
  /** Index of the section the figure points at. */
  focus: number;
}

export function feePageExcerpt(focus: FeePageFocus): FeePageExcerpt {
  const doc = buildFirstPage({
    party: EXAMPLE_PARTY,
    groups: EXAMPLE_GROUPS,
    utilities: EXAMPLE_UTILITIES,
    options: {
      pageOrder: IL_FIRST_PAGE_POLICY.options[0]!.id as PageOrder,
      includeOptional: focus === 'optional',
      includeAck: false,
      noNonOptionalFees: false,
    },
    rs,
    watermark: 'EXAMPLE',
  });
  // Split at each heading; keep only what a section shows (no party fields, callouts or footer).
  const sections: Block[][] = [[]];
  for (const b of doc.blocks) {
    if (b.t === 'h') sections.push([b]);
    else sections[sections.length - 1]!.push(b);
  }
  const keep = (list: Block[]) => list.filter((b) => b.t === 'title' || b.t === 'summary' || b.t === 'h' || b.t === 'table' || b.t === 'p');
  const head = keep(sections[0]!).filter((b) => b.t === 'title' || b.t === 'summary');
  const picked = SHOWN[focus].map((prefix) => {
    const s = sections.find((x) => x[0]?.t === 'h' && x[0].text.startsWith(prefix));
    if (!s) throw new Error(`fee page excerpt: no section starting "${prefix}"`);
    return keep(s);
  });
  const segments = [head, ...picked];
  const index = segments.findIndex((s) => s[0]?.t === 'h' && s[0].text.startsWith(FOCUS[focus]));
  if (index < 0) throw new Error(`fee page excerpt: no focus section for ${focus}`);
  return { segments, focus: index };
}

/** The example's monthly rent, for figures that need one. */
export const EXAMPLE_RENT = EXAMPLE_PARTY.monthlyRent ?? 1450;

export interface LateCurve {
  location: Extract<Location, 'chicago' | 'cook'>;
  label: string;
  base: number;
  threshold: number;
  rate: number;
  source: string;
}

export function lateCurves(): LateCurve[] {
  return (['chicago', 'cook'] as const).map((location) => {
    const late = (rs.local?.layers[location] as LocalLayer).limits.late!;
    return {
      location,
      label: location === 'chicago' ? 'Chicago' : 'Suburban Cook County',
      base: late.base ?? 0,
      threshold: late.threshold ?? 0,
      rate: late.rate ?? 0,
      source: late.source ?? '',
    };
  });
}

export function lateCap(c: LateCurve, rent: number): number {
  return Math.round((c.base + c.rate * Math.max(0, rent - c.threshold)) * 100) / 100;
}

/** Suburban Cook County's deposit cap, in months of rent. */
export function cookDepositMonths(): number {
  const d = (rs.local?.layers.cook as LocalLayer).limits.deposit!;
  return d.kind === 'months_cap' ? (d.months ?? 0) : 0;
}

export interface PestBranch {
  id: string;
  /** The answer as the checker words it, without "Pest treatment — ". */
  label: string;
  kind: 'prohibited' | 'disclosure' | 'unknown';
  /** What the checker says for this answer: the rule's source, the note after its first sentence, or the first action. */
  detail: string;
}

/** The checker's three answers for pest treatment (rules/il/purposes.json, maintenance group). */
export function pestBranches(): PestBranch[] {
  const group = rs.purposes.find((p) => p.id === 'maintenance')!;
  return ['pest_not_tenant', 'pest_tenant', 'pest_unsure'].map((id) => {
    const option = group.options.find((o) => o.id === id);
    if (!option) throw new Error(`pest figure: no purpose option ${id}`);
    const label = option.label.replace(/^Pest treatment — /, '');
    const o = option.outcome;
    if (o.type === 'prohibited') {
      const source = rs.rules.find((r) => r.id === o.rule)!.source.replace('765 ILCS 705/35', '§35');
      return { id, label, kind: 'prohibited', detail: source };
    }
    if (o.type === 'disclosure') return { id, label, kind: 'disclosure', detail: (o.note ?? '').split('. ').slice(1).join('. ') };
    if (o.type === 'unknown') return { id, label, kind: 'unknown', detail: o.actions?.[0] ?? '' };
    throw new Error(`pest figure: unexpected outcome ${o.type} for ${id}`);
  });
}
