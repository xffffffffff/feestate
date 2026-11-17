// Pure helpers for stored purchase tokens: no fetch, no storage. Unit-tested.

import type { ProductId } from './site';

export interface StoredLicense {
  token: string;
  /** When the token expires (ISO). */
  expiresAt: string;
  /** When the backend last confirmed this purchase (ISO). */
  verifiedAt: string;
}

export type LicenseStore = Partial<Record<ProductId, StoredLicense>>;

/** A verified purchase keeps working this long without reaching the backend. */
export const OFFLINE_GRACE_MS = 7 * 24 * 60 * 60 * 1000;
/** Ask for a new token when less than this is left. */
export const REFRESH_BEFORE_MS = 30 * 24 * 60 * 60 * 1000;

/** May this stored purchase unlock the tool right now, before (or without) asking the backend? */
export function usableOffline(l: StoredLicense | undefined, now: number): boolean {
  if (!l) return false;
  const verified = Date.parse(l.verifiedAt);
  return Number.isFinite(verified) && now - verified >= 0 && now - verified < OFFLINE_GRACE_MS;
}

export function needsRefresh(l: StoredLicense, now: number): boolean {
  const exp = Date.parse(l.expiresAt);
  return !Number.isFinite(exp) || exp - now < REFRESH_BEFORE_MS;
}

export function isExpired(l: StoredLicense, now: number): boolean {
  const exp = Date.parse(l.expiresAt);
  return !Number.isFinite(exp) || exp <= now;
}

/** Defensive parse of whatever is in localStorage. */
export function parseStore(raw: string | null, products: readonly ProductId[]): LicenseStore {
  if (!raw) return {};
  try {
    const data = JSON.parse(raw) as Record<string, Partial<StoredLicense> | undefined>;
    const out: LicenseStore = {};
    for (const id of products) {
      const l = data?.[id];
      if (l && typeof l.token === 'string' && typeof l.expiresAt === 'string' && typeof l.verifiedAt === 'string') {
        out[id] = { token: l.token, expiresAt: l.expiresAt, verifiedAt: l.verifiedAt };
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function isEmail(value: string): boolean {
  const v = value.trim();
  return v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
}

/** The one-time restore token from a link like /unlock/#restore=<token>. */
export function restoreTokenFromHash(hash: string): string | null {
  const m = /[#&]restore=([A-Za-z0-9_-]{20,200})(?:&|$)/.exec(hash);
  return m ? m[1]! : null;
}
