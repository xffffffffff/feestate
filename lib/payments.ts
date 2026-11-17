// Client for the payments/entitlement backend. Contract: docs/payments-api.md.

import { API_BASE, type ProductId } from './site';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

/** The backend could not be reached at all (offline, DNS, CORS, timeout). */
export class NetworkError extends Error {}

const MESSAGES: Record<string, string> = {
  payments_disabled: 'Payments are not switched on yet.',
  product_unavailable: 'This product is not on sale right now. You have not been charged.',
  sales_paused: 'Sales are paused for a short while. You have not been charged; please try again later.',
  rate_limited: 'Too many attempts. Wait a few minutes and try again.',
  invalid_email: 'That email address does not look right.',
  invalid_restore_token: 'That link has expired or was already used. Ask for a new one.',
  restore_disabled: 'Restoring by email is not switched on yet.',
  license_revoked: 'This purchase is no longer active (for example after a refund).',
  order_not_found: 'We could not find that order.',
  payment_not_complete: 'The payment did not go through.',
};

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown, token?: string): Promise<{ status: number; data: T }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
      cache: 'no-store',
      credentials: 'omit',
    });
  } catch {
    throw new NetworkError('Could not reach the payment server. Check your connection and try again.');
  } finally {
    clearTimeout(timer);
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // A non-JSON answer (for example an HTML error page from a proxy) is treated as a server error.
  }
  if (!res.ok) {
    const err = (data ?? {}) as { error?: string; message?: string };
    const code = typeof err.error === 'string' ? err.error : 'server_error';
    throw new ApiError(res.status, code, MESSAGES[code] ?? 'Something went wrong on our side. Try again in a moment.');
  }
  return { status: res.status, data: data as T };
}

/** Runtime site settings set in the admin console (docs/admin-api.md). */
export interface SiteRuntime {
  portfolioVisible: boolean;
  banner: { enabled: boolean; text: string; tone: 'info' | 'warn'; linkUrl: string | null; linkLabel: string | null };
  links: { waitlist: string | null; alerts: string | null; feedback: string | null };
}

export interface ServerConfig {
  paymentsEnabled: boolean;
  restoreEnabled?: boolean;
  products: {
    id: ProductId;
    name: string;
    /** Effective price now: what checkout charges. */
    amount: number;
    currency: string;
    /** Regular price (admin-api v1.1); absent on an older backend. */
    regularAmount?: number;
    /** Running promotion for this product, if any. */
    promo?: { label: string; endsAt: string } | null;
  }[];
  /** Absent on a backend older than admin-api v1. */
  site?: SiteRuntime;
  /** Stripe payment method configuration id (pmc_…) the server's PaymentIntents use; payments contract v2.2. */
  paymentMethodConfiguration?: string | null;
}
export interface Intent {
  orderId: string;
  clientSecret: string;
  amount: number;
  currency: string;
}
export interface Grant {
  token: string;
  entitlements: ProductId[];
  product: ProductId;
  expiresAt: string;
}
export interface Paid extends Grant {
  status: 'paid';
}

export const getConfig = async () => (await call<ServerConfig>('GET', '/config')).data;

export const createIntent = async (product: ProductId, email: string) =>
  (await call<Intent>('POST', '/checkout/intent', { product, email: email.trim() })).data;

/** Resolves once the order is paid; polls while Stripe is still processing. */
export async function completeCheckout(orderId: string, paymentIntentId: string): Promise<Paid> {
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const { status, data } = await call<Paid | { status: 'processing' }>('POST', '/checkout/complete', { orderId, paymentIntentId });
    if (status === 200 && data.status === 'paid') return data;
    await new Promise((r) => setTimeout(r, 2500));
  }
  throw new ApiError(202, 'payment_processing', 'Your payment is still being processed. Keep this page open, or come back to the restore page in a few minutes.');
}

/** Ask for a one-time link. The answer is the same whether or not the address has a purchase. */
export const requestRestore = async (email: string) => (await call<{ ok: true }>('POST', '/restore/request', { email: email.trim() })).data;

/** Trade the one-time token from the emailed link for access. */
export const confirmRestore = async (token: string) => (await call<{ grants: Grant[] }>('POST', '/restore/confirm', { token })).data.grants;

export const refreshToken = async (token: string) => (await call<Grant>('POST', '/token/refresh', undefined, token)).data;

export const getEntitlements = async (token: string) =>
  (await call<{ entitlements: ProductId[]; expiresAt: string }>('GET', '/entitlements', undefined, token)).data;
