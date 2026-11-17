import { describe, expect, it } from 'vitest';
import { chicagoToIso, isoToChicago, toCents } from '@/lib/chicagoTime';

describe('Illinois time for the promotion form', () => {
  it('midnight on January 1, 2027 in Chicago is 06:00 UTC (standard time)', () => {
    expect(chicagoToIso('2027-01-01', '00:00')).toBe('2027-01-01T06:00:00.000Z');
    expect(isoToChicago('2027-01-01T06:00:00.000Z')).toEqual(['2027-01-01', '00:00']);
  });
  it('summer dates use daylight time (05:00 UTC)', () => {
    expect(chicagoToIso('2027-07-04', '00:00')).toBe('2027-07-04T05:00:00.000Z');
  });
  it('rejects malformed input', () => {
    expect(chicagoToIso('2027-1-1', '00:00')).toBeNull();
    expect(chicagoToIso('2027-01-01', '24:00')).toBeNull();
  });
});

describe('dollar amounts', () => {
  it('turns typed prices into cents', () => {
    expect(toCents('19.9')).toBe(1990);
    expect(toCents('$39')).toBe(3900);
    expect(toCents('0.50')).toBe(50);
    expect(toCents('19.999')).toBeNull();
    expect(toCents('abc')).toBeNull();
  });
});
