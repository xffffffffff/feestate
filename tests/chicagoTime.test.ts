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

describe('the effective-date label follows the Chicago calendar', async () => {
  const { effectiveLabel } = await import('@/components/EffectiveStatus');
  const { chicagoDay, msToNextChicagoMidnight } = await import('@/lib/chicagoTime');
  it('it is still Dec 31 in Chicago at 05:59 UTC on Jan 1', () => {
    expect(chicagoDay(Date.parse('2027-01-01T05:59:00Z'))).toBe('2026-12-31');
    expect(effectiveLabel('2027-01-01', Date.parse('2027-01-01T05:59:00Z'))).toBe('Takes effect tomorrow');
    expect(effectiveLabel('2027-01-01', Date.parse('2027-01-01T06:00:00Z'))).toBe('Takes effect today');
    expect(effectiveLabel('2027-01-01', Date.parse('2027-01-02T06:00:00Z'))).toBe('Now in effect');
    expect(effectiveLabel('2027-01-01', Date.parse('2026-11-19T18:00:00Z'))).toBe('43 days to go');
  });
  it('knows when the next Chicago midnight is', () => {
    expect(msToNextChicagoMidnight(Date.parse('2027-01-01T05:00:00Z'))).toBe(3600000);
  });
});
