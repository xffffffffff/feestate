// An order whose payment is being confirmed, or went through but whose license has not been
// fetched yet (closed tab, lost connection, redirect-based payment method). Stored before the
// payment is confirmed; kept until the order is completed or known not to have been charged.

const KEY = 'feestate:pending-order:v1';

export interface PendingOrder {
  orderId: string;
  paymentIntentId: string;
}

/**
 * Stored before the payment is confirmed (payments contract v2.3, "Retrying safely").
 * Returns false when this browser cannot keep it: the caller then does not confirm the payment.
 */
export function rememberPendingOrder(order: PendingOrder): boolean {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(order));
    const back = readPendingOrder();
    return back?.orderId === order.orderId && back.paymentIntentId === order.paymentIntentId;
  } catch {
    return false;
  }
}

export function readPendingOrder(): PendingOrder | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const o = JSON.parse(raw) as Partial<PendingOrder>;
    return typeof o.orderId === 'string' && typeof o.paymentIntentId === 'string' ? { orderId: o.orderId, paymentIntentId: o.paymentIntentId } : null;
  } catch {
    return null;
  }
}

export function clearPendingOrder(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
