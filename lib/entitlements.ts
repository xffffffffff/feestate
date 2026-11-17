'use client';

import { useEffect, useState } from 'react';
import { isExpired, needsRefresh, parseStore, usableOffline, type LicenseStore, type StoredLicense } from './license';
import { ApiError, confirmRestore, getEntitlements, refreshToken, type Grant } from './payments';
import { PRODUCT_IDS, UNLOCK_ALL, type ProductId } from './site';

// Access to paid tools. The browser keeps a signed token per purchase; the backend decides
// whether the purchase is still good (paid, not refunded). There is nothing for the buyer to
// keep: another browser is unlocked by a one-time link sent to the purchase email.
// See docs/payments-api.md.

const KEY = 'feestate:licenses:v3';
const EVENT = 'feestate:licenses';

function read(): LicenseStore {
  try {
    return parseStore(window.localStorage.getItem(KEY), PRODUCT_IDS);
  } catch {
    return {};
  }
}
function write(store: LicenseStore) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    // storage unavailable: the unlock lasts for this page view only
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Store what the backend just granted (after checkout, restore or refresh). */
export function saveGrant(grant: Grant): void {
  const store = read();
  const now = new Date().toISOString();
  for (const product of grant.entitlements) {
    store[product] = { token: grant.token, expiresAt: grant.expiresAt, verifiedAt: now };
  }
  write(store);
}

export function forget(product: ProductId): void {
  const store = read();
  delete store[product];
  write(store);
}

/** Use the one-time token from the emailed link. Throws ApiError / NetworkError. */
export async function restoreWithToken(token: string): Promise<ProductId[]> {
  const grants = await confirmRestore(token);
  grants.forEach(saveGrant);
  return [...new Set(grants.flatMap((g) => g.entitlements))];
}

// One backend check per product per page load.
const checks = new Map<ProductId, Promise<boolean>>();

async function verify(product: ProductId): Promise<boolean> {
  const stored: StoredLicense | undefined = read()[product];
  if (!stored) return false;
  if (isExpired(stored, Date.now())) {
    forget(product); // unused for too long: restore by email
    return false;
  }
  try {
    if (needsRefresh(stored, Date.now())) {
      const grant = await refreshToken(stored.token);
      if (!grant.entitlements.includes(product)) {
        forget(product);
        return false;
      }
      saveGrant(grant);
      return true;
    }
    const res = await getEntitlements(stored.token);
    if (!res.entitlements.includes(product)) {
      forget(product);
      return false;
    }
    const store = read();
    store[product] = { ...stored, verifiedAt: new Date().toISOString() };
    write(store);
    return true;
  } catch (e) {
    if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
      forget(product);
      return false;
    }
    return usableOffline(stored, Date.now()); // backend unreachable or busy
  }
}

export function useEntitlement(id: ProductId): { unlocked: boolean; loaded: boolean } {
  const [state, setState] = useState({ unlocked: UNLOCK_ALL, loaded: false });
  useEffect(() => {
    if (UNLOCK_ALL) {
      setState({ unlocked: true, loaded: true });
      return;
    }
    let alive = true;
    const sync = () => {
      const stored = read()[id];
      // Show what we already know at once, then let the backend confirm or withdraw it.
      setState({ unlocked: usableOffline(stored, Date.now()), loaded: true });
      if (!stored) return;
      let check = checks.get(id);
      if (!check) {
        check = verify(id);
        checks.set(id, check);
      }
      void check.then((ok) => alive && setState({ unlocked: ok, loaded: true }));
    };
    // Re-check only when this product's token was added, replaced or removed. A successful check
    // rewrites the store (verifiedAt), and that write fires these events here and in other tabs:
    // reacting to it would start the next check, and so on without end.
    let token = read()[id]?.token ?? null;
    const changed = () => {
      const next = read()[id]?.token ?? null;
      if (next === token) return;
      token = next;
      checks.delete(id);
      sync();
    };
    sync();
    window.addEventListener(EVENT, changed);
    window.addEventListener('storage', changed);
    return () => {
      alive = false;
      window.removeEventListener(EVENT, changed);
      window.removeEventListener('storage', changed);
    };
  }, [id]);
  return state;
}
