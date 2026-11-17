import { describe, expect, it } from 'vitest';
import { isEmail, isExpired, needsRefresh, OFFLINE_GRACE_MS, parseStore, restoreTokenFromHash, usableOffline } from '@/lib/license';

const DAY = 24 * 60 * 60 * 1000;
const now = Date.parse('2026-11-16T12:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();

describe('restore links', () => {
  it('reads the one-time token from the link fragment', () => {
    const token = 'A'.repeat(43);
    expect(restoreTokenFromHash(`#restore=${token}`)).toBe(token);
    expect(restoreTokenFromHash(`#x=1&restore=${token}&y=2`)).toBe(token);
  });
  it('ignores anything that is not a token', () => {
    for (const bad of ['', '#', '#restore=', '#restore=short', '#restore=<script>alert(1)</script>', `#restore=${'A'.repeat(300)}`, '#code=abc']) {
      expect(restoreTokenFromHash(bad), bad).toBeNull();
    }
  });
});

describe('offline grace and refresh', () => {
  const lic = (verifiedAgo: number, expiresIn: number) => ({ token: 't', verifiedAt: iso(now - verifiedAgo), expiresAt: iso(now + expiresIn) });
  it('honours a recent verification and nothing else', () => {
    expect(usableOffline(lic(DAY, 20 * DAY), now)).toBe(true);
    expect(usableOffline(lic(OFFLINE_GRACE_MS + 1, 20 * DAY), now)).toBe(false);
    expect(usableOffline(undefined, now)).toBe(false);
    // a clock set back, or a hand-edited future date, does not extend the grace
    expect(usableOffline({ ...lic(0, DAY), verifiedAt: iso(now + DAY) }, now)).toBe(false);
    expect(usableOffline({ ...lic(0, DAY), verifiedAt: 'not a date' }, now)).toBe(false);
  });
  it('refreshes a token that is close to expiry and drops one that has expired', () => {
    expect(needsRefresh(lic(0, 60 * DAY), now)).toBe(false);
    expect(needsRefresh(lic(0, 20 * DAY), now)).toBe(true);
    expect(isExpired(lic(0, DAY), now)).toBe(false);
    expect(isExpired(lic(0, -DAY), now)).toBe(true);
    expect(isExpired({ ...lic(0, DAY), expiresAt: 'nonsense' }, now)).toBe(true);
  });
});

describe('stored licenses', () => {
  it('keeps only well-formed entries for known products', () => {
    const good = { token: 't', expiresAt: iso(now), verifiedAt: iso(now) };
    const store = parseStore(JSON.stringify({ pack: good, portfolio: { token: 1 }, admin: good, __proto__: { polluted: true } }), ['pack', 'portfolio']);
    expect(store).toEqual({ pack: good });
    expect(parseStore('not json', ['pack'])).toEqual({});
    expect(parseStore(null, ['pack'])).toEqual({});
    expect(parseStore('null', ['pack'])).toEqual({});
  });
});

describe('email check', () => {
  it('accepts ordinary addresses and rejects the rest', () => {
    expect(isEmail('pm@example.com')).toBe(true);
    expect(isEmail('  first.last+tag@sub.example.co  ')).toBe(true);
    for (const bad of ['', 'a', 'a@b', '@example.com', 'a b@example.com', `${'x'.repeat(250)}@example.com`]) expect(isEmail(bad), bad).toBe(false);
  });
});
