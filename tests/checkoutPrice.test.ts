// The checkout sheet opens with the price the page shows. Before this, it showed the regular
// price until its own /api/config request answered and then switched to the promotion.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

const PROMO = {
  pack: { cents: 1990, regularCents: 3900, promo: { label: 'Launch offer', endsAt: '2099-01-01T06:00:00.000Z' } },
};
const ENDED = {
  pack: { cents: 1990, regularCents: 3900, promo: { label: 'Launch offer', endsAt: '2020-01-01T06:00:00.000Z' } },
};

async function openSheet(buildPrices: unknown) {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_BUILD_PRICES', JSON.stringify(buildPrices));
  const { Checkout } = await import('@/components/Checkout');
  // Server rendering runs no effects: this is the sheet's first frame, before any request answers.
  return renderToStaticMarkup(createElement(Checkout, { initialProduct: 'pack', onClose: () => {} }));
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('checkout price before the server answers', () => {
  it('is the promotional price the page shows, not the regular one', async () => {
    const html = await openSheet(PROMO);
    expect(html).toContain('<s class="co-was">$39</s>$19.90');
    expect(html).toContain('Launch offer');
    expect(html).toContain('Agree &amp; Pay $19.90');
  });

  it('drops a promotion that has ended since the build', async () => {
    const html = await openSheet(ENDED);
    expect(html).not.toContain('co-was');
    expect(html).not.toContain('Launch offer');
    expect(html).toContain('Agree &amp; Pay $39');
  });
});
