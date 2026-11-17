// A payment that went through but whose license has not been fetched yet
// (closed tab, lost connection, redirect-based payment method). Kept until the order is completed.

const KEY = 'feestate:pending-order:v1';

export interface PendingOrder {
  orderId: string;
  paymentIntentId: string;
}

export function rememberPendingOrder(order: PendingOrder): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(order));
  } catch {
    // nothing we can do; the receipt email still lets support find the order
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
