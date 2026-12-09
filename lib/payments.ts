// Client for the payments/entitlement backend. Contract: docs/payments-api.md.

import { API_BASE, type ProductId } from './site';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    /** Extra fields of the error body, e.g. `paymentStatus` on a 402 (payments contract v2.3). */
    public details: Record<string, unknown> = {},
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
  upstream_error: 'We could not check the payment with Stripe just now.',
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
    const err = (data ?? {}) as { error?: string; message?: string } & Record<string, unknown>;
    const code = typeof err.error === 'string' ? err.error : 'server_error';
    const { error: _e, message: _m, ...details } = err;
    void _e;
    void _m;
    throw new ApiError(res.status, code, MESSAGES[code] ?? 'Something went wrong on our side. Try again in a moment.', details);
  }
  return { status: res.status, data: data as T };
}

/** Runtime site settings set in the admin console (docs/admin-api.md). */
export interface SiteRuntime {
  /** The old FeeState server sent this at the top level; site-kit sends it in `flags`. Read both until the old image is gone. */
  portfolioVisible?: boolean;
  /** site-kit: the configured switches (docs/api/payments-api.md, /api/config). */
  flags?: { portfolioVisible?: boolean };
  banner: { enabled: boolean; text: string; tone: 'info' | 'warn'; linkUrl: string | null; linkLabel: string | null; endsAt?: string | null };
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
  /** The order's own quote: compared with what the buyer agreed to before anything is confirmed. */
  amount: number;
  currency: string;
  /** Payments contract v2.3; absent on an older backend. */
  product?: ProductId;
  paymentIntentId?: string;
}

/** The PaymentIntent id of an intent: from the server (v2.3), or from the client secret ("pi_…_secret_…"). */
export function intentIdOf(intent: Intent): string {
  return intent.paymentIntentId ?? intent.clientSecret.split('_secret_')[0]!;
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

/**
 * Where an order stands, asked once (no polling): used when the outcome of a confirmation is not
 * known. 'unknown' means the answer could not be had; the order may be paid, so never pay again on it.
 */
export type OrderCheck =
  | { kind: 'paid'; paid: Paid }
  | { kind: 'processing' }
  /** Nothing was charged on this order: requires_payment_method or canceled. */
  | { kind: 'not_charged'; paymentStatus: string }
  /** Not finished by the buyer (requires_action / requires_confirmation): the same order can be retried. */
  | { kind: 'unfinished'; paymentStatus: string }
  | { kind: 'revoked' }
  | { kind: 'not_found' }
  | { kind: 'unknown' };

export async function checkOrder(orderId: string, paymentIntentId: string): Promise<OrderCheck> {
  try {
    const { status, data } = await call<Paid | { status: 'processing' }>('POST', '/checkout/complete', { orderId, paymentIntentId });
    if (status === 200 && data.status === 'paid') return { kind: 'paid', paid: data };
    return { kind: 'processing' };
  } catch (e) {
    if (!(e instanceof ApiError)) return { kind: 'unknown' };
    if (e.code === 'payment_not_complete') {
      const ps = typeof e.details.paymentStatus === 'string' ? e.details.paymentStatus : '';
      if (ps === 'requires_payment_method' || ps === 'canceled') return { kind: 'not_charged', paymentStatus: ps };
      if (ps === 'requires_action' || ps === 'requires_confirmation') return { kind: 'unfinished', paymentStatus: ps };
      return { kind: 'unknown' };
    }
    if (e.code === 'license_revoked') return { kind: 'revoked' };
    if (e.code === 'order_not_found') return { kind: 'not_found' };
    return { kind: 'unknown' };
  }
}

/** Ask for a one-time link. The answer is the same whether or not the address has a purchase. */
export const requestRestore = async (email: string) => (await call<{ ok: true }>('POST', '/restore/request', { email: email.trim() })).data;

/** Trade the one-time token from the emailed link for access. */
export const confirmRestore = async (token: string) => (await call<{ grants: Grant[] }>('POST', '/restore/confirm', { token })).data.grants;

export const refreshToken = async (token: string) => (await call<Grant>('POST', '/token/refresh', undefined, token)).data;

export const getEntitlements = async (token: string) =>
  (await call<{ entitlements: ProductId[]; expiresAt: string }>('GET', '/entitlements', undefined, token)).data;
