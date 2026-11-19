import { describe, expect, it } from 'vitest';
import { parseBuildPrices, pricesFromConfig, withoutExpiredPromos } from '@/lib/buildPrices';

const promo = { label: 'Launch offer', endsAt: '2027-01-01T06:00:00.000Z' };

describe('build-time prices', () => {
  it('reads the price, regular price and promotion from /api/config', () => {
    expect(pricesFromConfig({ products: [{ id: 'pack', amount: 1990, regularAmount: 3900, promo }] })).toEqual({
      pack: { cents: 1990, regularCents: 3900, promo },
    });
  });

  it('ignores a promotion that does not lower the price', () => {
    expect(pricesFromConfig({ products: [{ id: 'pack', amount: 3900, regularAmount: 3900, promo }] }).pack?.promo).toBeNull();
  });

  it('leaves out malformed answers', () => {
    expect(pricesFromConfig(null)).toEqual({});
    expect(pricesFromConfig({ products: [{ id: 'pack', amount: '19.90' }] })).toEqual({});
  });

  it('returns to the regular price when the promotion ends', () => {
    const prices = { pack: { cents: 1990, regularCents: 3900, promo } };
    expect(withoutExpiredPromos(prices, Date.parse('2026-12-31T00:00:00Z')).pack?.cents).toBe(1990);
    expect(withoutExpiredPromos(prices, Date.parse(promo.endsAt)).pack).toEqual({ cents: 3900, regularCents: 3900, promo: null });
  });

  it('treats a missing or broken build value as no prices', () => {
    expect(parseBuildPrices(undefined)).toEqual({});
    expect(parseBuildPrices('{')).toEqual({});
  });
});
