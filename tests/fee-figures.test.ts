import { isValidElement, type ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { cookDepositMonths, feePageExcerpt, lateCap, lateCurves } from '@/content/il/fee-figures';
import { getPages } from '@/content';
import { buildLlmsFullTxt } from '@/content/llms';
import type { Block } from '@/engine';

const text = (blocks: Block[]) =>
  blocks
    .map((b) => ('text' in b ? b.text : b.t === 'table' ? [...b.head, ...b.rows.flat(), ...(b.foot ?? [])].join(' | ') : b.t === 'summary' ? b.items.flat().join(' | ') : ''))
    .join(' / ');

describe('fee guide figures', () => {
  it('cut each fee page excerpt from the real document, pointing at the section the page is about', () => {
    const late = feePageExcerpt('per-use');
    const focus = text(late.segments[late.focus]!);
    expect(focus).toContain('Non-optional fees charged only when they apply');
    expect(focus).toContain('Late fee');
    expect(focus).toContain('Not included in any total above');

    const deposit = feePageExcerpt('deposit');
    expect(text(deposit.segments[deposit.focus]!)).toContain('Shown on its own line. Not included in any fee total.');

    const optional = feePageExcerpt('optional');
    expect(text(optional.segments[optional.focus]!)).toContain('Garage parking');
    // Title and summary first; no party fields, callouts or footer in the excerpt.
    for (const e of [late, deposit, optional]) {
      expect(e.segments[0]![0]!.t).toBe('title');
      expect(e.segments.flat().some((b) => b.t === 'fields' || b.t === 'callout' || b.t === 'footer')).toBe(false);
    }
  });

  it('draw the late fee curves from the local rules', () => {
    const [chicago, cook] = lateCurves();
    expect(lateCap(chicago!, 1500)).toBe(60);
    expect(lateCap(cook!, 1500)).toBe(35);
    expect(lateCap(cook!, 800)).toBe(10);
    expect(cookDepositMonths()).toBe(1.5);
  });

  it('keep the made-up examples out of llms-full.txt, captions in', () => {
    const full = buildLlmsFullTxt();
    expect(getPages('il').some((p) => p.slug === 'late-fee')).toBe(true);
    expect(full).toContain('Fictional example. One $40 monthly “administrative fee”');
    // Text that exists only inside the drawings.
    expect(full).not.toContain('Package room service');
    expect(full).not.toContain('Answering tenant calls about lease questions');
    expect(full).not.toContain('Key and fob fee');
    expect(full).not.toContain('Outside every total');
  });
});

/** Whether a page body draws a <figure>, walking components the way lib/plainText.ts does. */
function hasFigure(node: ReactNode, depth = 0): boolean {
  if (node === null || node === undefined || typeof node !== 'object' || depth > 40) return false;
  if (Array.isArray(node)) return node.some((n) => hasFigure(n as ReactNode, depth));
  if (!isValidElement(node)) return false;
  if (node.type === 'figure') return true;
  const props = (node.props ?? {}) as { children?: ReactNode };
  if (typeof node.type === 'function' && props.children === undefined) {
    try {
      return hasFigure((node.type as (p: unknown) => ReactNode)(node.props), depth + 1);
    } catch {
      return false;
    }
  }
  return hasFigure(props.children, depth + 1);
}

// CLAUDE.md, "新增页面都要配图或动画" (2026-11-23): every guide page that goes live from then on
// (it sets `published`) carries at least one figure or animation.
const FIGURE_RULE_FROM = '2026-11-23';

describe('figures on new pages', () => {
  it('every guide page published since the rule has at least one figure', () => {
    const pages = getPages('il').filter((p) => (p.published ?? '') >= FIGURE_RULE_FROM && p.group !== 'product');
    expect(pages.map((p) => p.slug)).toEqual(expect.arrayContaining(['late-fee', 'security-deposit', 'admin-fee', 'amenity-fee']));
    for (const p of pages) expect(hasFigure(p.Body()), `${p.slug} needs a figure (CLAUDE.md)`).toBe(true);
  });

  it('can tell a page without one', () => {
    const faq = getPages('il').find((p) => p.slug === 'faq')!;
    expect(hasFigure(faq.Body())).toBe(false);
  });
});
