'use client';

import Link from 'next/link';
import { RestoreLink } from '@/components/RestoreLink';
import type { Stripe, StripeElements, StripeExpressCheckoutElementConfirmEvent } from '@stripe/stripe-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { track } from '@/lib/analytics';
import { saveGrant } from '@/lib/entitlements';
import {
  ApiError,
  checkOrder,
  completeCheckout,
  createIntent,
  getConfig,
  intentIdOf,
  NetworkError,
  type Intent,
  type Paid,
  type ServerConfig,
} from '@/lib/payments';
import { isEmail } from '@/lib/license';
import { clearPendingOrder, readPendingOrder, rememberPendingOrder, type PendingOrder } from '@/lib/pendingOrder';
import { PRODUCTS, SELLER_NAME, STATES, STRIPE_PUBLISHABLE_KEY, SUPPORT_EMAIL, type ProductId } from '@/lib/site';
import { priceOf, siteConfigNow } from '@/lib/siteConfig';
import { ExpressSkeleton, PaymentSkeleton, StripeSlot, type SlotState } from './StripeSlot';

const usd = (cents: number, decimals = false) =>
  `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: decimals || cents % 100 !== 0 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** "Jan 1, 2027, 12:00 AM CST": when a promotion ends, in Illinois time. */
const endsAtText = (iso: string) =>
  new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/Chicago',
    timeZoneName: 'short',
  });

const FONT = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

/**
 * 'unlocking': the payment went through but the purchase is not unlocked yet. Never pay again from here.
 * 'checking': the outcome of a payment is not known (lost connection, unanswered check). The pay
 * buttons stay off until the order has been checked: it may well be paid.
 */
type Phase = 'idle' | 'paying' | 'checking' | 'unlocking' | 'done';

/** Stripe errors that are Stripe's own final answer for this attempt: the card or details were refused. */
const DECLINED = new Set(['card_error', 'validation_error']);

/**
 * The payment sheet, shown as a dialog over the page the visitor is on (see CheckoutHost).
 * `onClose` is refused while a payment is being made, so it cannot be interrupted half way.
 */
export function Checkout({ initialProduct, onClose }: { initialProduct: ProductId; onClose: () => void }) {
  const slug = STATES[0]!.slug;
  const [product, setProduct] = useState<ProductId>(initialProduct);
  const [email, setEmail] = useState('');
  const [config, setConfig] = useState<ServerConfig | null>(null);
  const [configState, setConfigState] = useState<'loading' | 'ok' | 'unreachable'>('loading');
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [paid, setPaid] = useState<Paid | null>(null);
  const [paidEmail, setPaidEmail] = useState('');
  /** A payment that went through and still has to be turned into an unlock. */
  const [charged, setCharged] = useState<PendingOrder | null>(null);
  /**
   * An order from an earlier attempt in this browser whose outcome is not known. While it is
   * unresolved the pay buttons stay off: it is checked first (automatically, and on request).
   */
  const [earlierOrder, setEarlierOrder] = useState<PendingOrder | null>(null);
  const [earlierState, setEarlierState] = useState<'checking' | 'unknown' | null>(null);
  /** The order of this sheet's last attempt, reused for a retry with the same product and email. */
  const intentRef = useRef<{ product: ProductId; email: string; intent: Intent } | null>(null);
  /** The order whose outcome is being checked in this sheet (phase 'checking'). */
  const [unknownOrder, setUnknownOrder] = useState<PendingOrder | null>(null);
  /** Express buttons: 'empty' when Stripe has none for this buyer (or they failed to load). */
  const [expressState, setExpressState] = useState<SlotState>('loading');
  /** The payment form: 'failed' when Stripe could not load it. */
  const [paymentState, setPaymentState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const formReady = paymentState === 'ready';

  const stripeRef = useRef<Stripe | null>(null);
  const elementsRef = useRef<StripeElements | null>(null);
  const expressBox = useRef<HTMLDivElement>(null);
  const paymentBox = useRef<HTMLDivElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    track('checkout_started');
  }, []);

  // Dialog behaviour: the page behind does not scroll, Escape closes, focus goes into the sheet
  // and back to where it was on close.
  const panelRef = useRef<HTMLDivElement>(null);
  const phaseRef = useRef<Phase>('idle');
  phaseRef.current = phase;
  const close = useCallback(() => {
    if (phaseRef.current === 'paying') return;
    onClose();
  }, [onClose]);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, [close]);

  useEffect(() => {
    let alive = true;
    getConfig()
      .then((c) => alive && (setConfig(c), setConfigState('ok')))
      .catch(() => alive && setConfigState('unreachable'));
    return () => {
      alive = false;
    };
  }, []);

  // The server's price is the one that gets charged. Until this sheet's own request answers, it
  // shows what the page already shows (the page's server answer, or the build's snapshot with
  // any promotion), so a promotional price does not open as the regular one and then change.
  const shownBefore = useCallback((id: ProductId) => priceOf(siteConfigNow(), id), []);
  const amountOf = useCallback(
    (id: ProductId) => config?.products.find((p) => p.id === id)?.amount ?? shownBefore(id).cents,
    [config, shownBefore],
  );
  const amount = amountOf(product);
  // The product asked for stays the product: if it is not on sale, nothing is charged and the
  // buyer chooses another one themselves (never switched behind their back).
  const unavailable = config !== null && !config.products.some((p) => p.id === product);
  const live = Boolean(STRIPE_PUBLISHABLE_KEY) && configState === 'ok' && config?.paymentsEnabled === true && !unavailable;
  // While the server has not answered yet, the payment area already holds its placeholders,
  // so the sheet keeps its height when Stripe starts loading.
  const showSlots = live || (Boolean(STRIPE_PUBLISHABLE_KEY) && configState === 'loading');

  const payRef = useRef<(emailFromWallet?: string, wallet?: StripeExpressCheckoutElementConfirmEvent) => Promise<void>>(async () => {});

  // Which payment methods appear is decided entirely by Stripe: the Express Checkout Element
  // shows the wallets this buyer's device supports, and the Payment Element shows the methods
  // enabled in the Stripe dashboard for this amount, currency and country. Nothing is listed
  // in our code. Details are typed into Stripe's iframes and never reach this page or our server.
  useEffect(() => {
    if (!live) return;
    let cancelled = false;
    let elements: StripeElements | null = null;
    const failed = () => {
      if (cancelled) return;
      setExpressState('empty');
      setPaymentState('failed');
    };
    void (async () => {
      // The "pure" entry loads nothing from Stripe until loadStripe() is called, so pages
      // (and builds) without payments never contact js.stripe.com.
      const { loadStripe } = await import('@stripe/stripe-js/pure');
      // English everywhere, like the rest of the site: Stripe would otherwise follow the
      // visitor's browser language for its fields, the Link button and error messages.
      const stripe = await loadStripe(STRIPE_PUBLISHABLE_KEY, { locale: 'en' });
      if (!stripe) return failed();
      if (cancelled || !expressBox.current || !paymentBox.current) return;
      elements = stripe.elements({
        locale: 'en',
        // The Stripe payment method configuration the server's PaymentIntent uses (set in the
        // Stripe dashboard, chosen by STRIPE_PAYMENT_METHOD_CONFIGURATION on the server), so the
        // form offers exactly the methods the payment will accept.
        ...(config?.paymentMethodConfiguration ? { paymentMethodConfiguration: config.paymentMethodConfiguration } : {}),
        mode: 'payment',
        amount: amountOf(product),
        currency: 'usd',
        appearance: {
          theme: 'stripe',
          variables: {
            colorPrimary: '#0f1419',
            colorBackground: '#ffffff',
            colorText: '#0f1419',
            colorTextSecondary: '#536471',
            colorDanger: '#b42318',
            borderRadius: '12px',
            fontFamily: FONT,
            fontSizeBase: '16px',
            spacingUnit: '4px',
          },
          rules: {
            '.AccordionItem': { border: '1px solid #cfd9de', boxShadow: 'none', backgroundColor: '#f7f7f7', padding: '14px 16px' },
            '.Input': { border: '1px solid #cfd9de', boxShadow: 'none', padding: '11px 14px' },
            '.Label': { fontWeight: '500', color: '#0f1419' },
          },
        },
      });
      const express = elements.create('expressCheckout', {
        buttonHeight: 40, // Stripe's smallest allowed height
        emailRequired: true, // a wallet can supply the receipt address when the field is empty
        // Up to three side by side; every available button is shown (no "more" menu), wrapping
        // onto further rows when there are more than three.
        layout: { maxColumns: 3, overflow: 'never' },
      });
      // No buttons for this buyer: the placeholder eases shut instead of leaving a gap.
      express.on('ready', (e) => !cancelled && setExpressState(e.availablePaymentMethods ? 'ready' : 'empty'));
      express.on('loaderror', () => !cancelled && setExpressState('empty'));
      // The wallet sheet shows the same product and amount as this page, and opens only while
      // nothing else is pending (an earlier order being checked, a payment in progress).
      express.on('click', (e) => {
        if (!clickRef.current.ok) {
          e.reject();
          return;
        }
        e.resolve({ lineItems: [{ name: clickRef.current.name, amount: clickRef.current.amount }] });
      });
      express.on('confirm', (e) => void payRef.current(e.billingDetails?.email, e));
      express.mount(expressBox.current);

      const payment = elements.create('payment', {
        layout: { type: 'accordion', defaultCollapsed: false, radios: 'never', spacedAccordionItems: true },
      });
      payment.on('ready', () => !cancelled && setPaymentState('ready'));
      payment.on('loaderror', () => !cancelled && setPaymentState('failed'));
      payment.mount(paymentBox.current);

      stripeRef.current = stripe;
      elementsRef.current = elements;
    })().catch(failed); // Stripe's script could not be fetched
    return () => {
      cancelled = true;
      elements?.getElement('payment')?.destroy();
      elements?.getElement('expressCheckout')?.destroy();
      stripeRef.current = null;
      elementsRef.current = null;
      setExpressState('loading');
      setPaymentState('loading');
    };
    // Mounted once per page; plan changes are pushed with elements.update() below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);

  useEffect(() => {
    elementsRef.current?.update({ amount });
  }, [amount]);

  const currency = config?.products.find((p) => p.id === product)?.currency ?? 'usd';
  // What the express button may show and charge right now (read by its click handler).
  const clickRef = useRef({ ok: false, name: '', amount: 0 });
  clickRef.current = { ok: phase === 'idle' && !earlierOrder && live, name: PRODUCTS[product].name, amount };

  payRef.current = async (emailFromWallet?: string, wallet?: StripeExpressCheckoutElementConfirmEvent) => {
    const stripe = stripeRef.current;
    const elements = elementsRef.current;
    const stop = (message: string | null) => {
      wallet?.paymentFailed({ reason: 'fail' });
      setPhase('idle');
      setError(message);
    };
    if (!stripe || !elements || phase !== 'idle' || earlierOrder) return stop(null);
    const mail = (email.trim() || emailFromWallet || '').trim();
    setError(null);
    if (!isEmail(mail)) {
      stop('Enter your email address. It is how you get your receipt and how you restore the purchase on another device.');
      emailInput.current?.focus();
      return;
    }
    // The quote the buyer agreed to: this product at the amount and currency shown in the sheet.
    const agreed = { product, amount, currency };
    setPhase('paying');

    // Before anything is confirmed, nothing can have been charged.
    let intent: Intent;
    try {
      const submitted = await elements.submit();
      if (submitted.error) throw new Error(submitted.error.message ?? 'Check the payment details and try again.');
      const reuse = intentRef.current;
      intent = reuse && reuse.product === product && reuse.email === mail.toLowerCase() ? reuse.intent : await createIntent(product, mail);
      intentRef.current = { product, email: mail.toLowerCase(), intent };
    } catch (e) {
      stop(e instanceof Error ? e.message : 'Something went wrong before the payment was made. You have not been charged; try again.');
      return;
    }
    if ((intent.product ?? product) !== agreed.product || intent.amount !== agreed.amount || intent.currency !== agreed.currency) {
      // The price changed since the sheet opened (a promotion ended, say). Show the new quote and
      // ask again: the order keeps that new price, so agreeing again reuses it.
      setConfig((c) =>
        c ? { ...c, products: c.products.map((p) => (p.id === product ? { ...p, amount: intent.amount, currency: intent.currency } : p)) } : c,
      );
      stop(
        `The price is now ${usd(intent.amount, true)}${intent.currency !== 'usd' ? ` ${intent.currency.toUpperCase()}` : ''}, not ${usd(agreed.amount, true)}. Nothing was charged. Check the new total and pay again if you agree.`,
      );
      return;
    }

    const order: PendingOrder = { orderId: intent.orderId, paymentIntentId: intentIdOf(intent) };
    // Kept before confirming, so a lost answer can never lead to a second payment.
    if (!rememberPendingOrder(order)) {
      stop('This browser would not let us keep a note of the order, so we stopped before taking a payment. Nothing was charged. Allow site storage, or try another browser.');
      return;
    }

    let confirmed: { ok: true } | { ok: false; declined: boolean; message: string };
    try {
      const result = await stripe.confirmPayment({
        elements,
        clientSecret: intent.clientSecret,
        confirmParams: {
          // Redirect-based methods come back here; the unlock page finishes the order.
          return_url: `${window.location.origin}/unlock/?order=${encodeURIComponent(intent.orderId)}`,
          receipt_email: mail,
        },
        redirect: 'if_required',
      });
      confirmed = result.error
        ? { ok: false, declined: DECLINED.has(result.error.type), message: result.error.message ?? 'The payment did not go through.' }
        : { ok: true };
    } catch {
      confirmed = { ok: false, declined: false, message: '' };
    }

    setPaidEmail(mail);
    if (confirmed.ok) {
      // Paid. From here on the only thing left is the unlock, and it must never lead to a second payment.
      setCharged(order);
      await finishOrder(order);
      return;
    }
    if (confirmed.declined) {
      // Stripe's own answer: refused. The same order is reused for the next try.
      clearPendingOrder();
      stop(`${confirmed.message} You have not been charged.`);
      return;
    }
    // Not known whether it went through: ask the server before anything else.
    await settleUnknown(order);
  };

  /** The outcome of a payment on `order` is not known: check it, never offer to pay again blindly. */
  async function settleUnknown(order: PendingOrder) {
    setPhase('checking');
    setUnknownOrder(order);
    setError(null);
    const check = await checkOrder(order.orderId, order.paymentIntentId);
    if (check.kind === 'paid' || check.kind === 'processing') {
      setUnknownOrder(null);
      setCharged(order);
      if (check.kind === 'paid') return unlocked(check.paid);
      return void finishOrder(order);
    }
    if (check.kind === 'not_charged' || check.kind === 'unfinished') {
      // Nothing was charged on this order. A canceled order cannot be reused.
      setUnknownOrder(null);
      clearPendingOrder();
      if (check.paymentStatus === 'canceled') intentRef.current = null;
      setPhase('idle');
      setError(
        check.kind === 'unfinished'
          ? 'The payment was not finished. Nothing was charged. You can try again.'
          : 'The payment did not go through. Nothing was charged. You can try again.',
      );
      return;
    }
    if (check.kind === 'revoked' || check.kind === 'not_found') {
      setUnknownOrder(null);
      clearPendingOrder();
      intentRef.current = null;
      setPhase('idle');
      setError('We could not find a payment for this order. Nothing to unlock here; you can try again.');
      return;
    }
    // Still unknown: the order may be paid. Keep it, and keep the pay buttons off.
    setError('We could not confirm whether your payment went through. Do not pay again yet: check again in a moment.');
  }

  function unlocked(done: Paid) {
    saveGrant(done);
    clearPendingOrder();
    setEarlierOrder(null);
    setCharged(null);
    setPaid(done);
    setPhase('done');
    track('purchase_completed');
  }

  async function finishOrder(order: PendingOrder) {
    setPhase('unlocking');
    setError(null);
    try {
      unlocked(await completeCheckout(order.orderId, order.paymentIntentId));
    } catch (e) {
      const why = e instanceof ApiError || e instanceof NetworkError || e instanceof Error ? ` (${e.message})` : '';
      setError(
        `Your payment went through, but we could not unlock it yet${why}. Do not pay again. Try unlocking again in a moment, or finish it on the “Restore a purchase” page.`,
      );
    }
  }

  // Plans offered: what the server has on sale (admin switches). Until it answers, the one asked for.
  const planIds: ProductId[] = config ? config.products.map((p) => p.id) : [product];

  // An order left from an earlier attempt in this browser: check it before anything else.
  async function checkEarlier(order: PendingOrder) {
    setEarlierState('checking');
    const check = await checkOrder(order.orderId, order.paymentIntentId);
    if (check.kind === 'paid') {
      setEarlierState(null);
      return unlocked(check.paid);
    }
    if (check.kind === 'processing') {
      setEarlierState(null);
      setEarlierOrder(null);
      setCharged(order);
      return void finishOrder(order);
    }
    if (check.kind === 'unknown') return setEarlierState('unknown');
    // Not charged, not found or no longer active: nothing to finish here.
    clearPendingOrder();
    setEarlierOrder(null);
    setEarlierState(null);
  }
  useEffect(() => {
    const earlier = readPendingOrder();
    if (!earlier) return;
    setEarlierOrder(earlier);
    void checkEarlier(earlier);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Counted once per sheet, when it can actually take a payment.
  const payableSent = useRef(false);
  useEffect(() => {
    if (live && formReady && !payableSent.current) {
      payableSent.current = true;
      track('checkout_payable');
    }
  }, [live, formReady]);
  const info = PRODUCTS[product];
  // Regular price and any running promotion, as the server reports them (admin console settings).
  const serverProduct = config?.products.find((p) => p.id === product);
  const before = shownBefore(product);
  const regular = serverProduct ? (serverProduct.regularAmount ?? amount) : before.regularCents;
  const offer = serverProduct ? serverProduct.promo : before.promo;
  const promo = offer && amount < regular ? offer : null;
  const notice =
    configState === 'loading'
      ? null
      : unavailable
        ? `${info.name} is not on sale right now, so nothing can be charged.${planIds.length ? ' You can choose another plan below.' : ''}`
      : !STRIPE_PUBLISHABLE_KEY || (configState === 'ok' && !config?.paymentsEnabled)
        ? 'Not on sale yet. Once payments are switched on, the payment methods available to you appear here.'
        : configState === 'unreachable'
          ? 'The payment server cannot be reached right now, so nothing can be charged. Try again in a moment.'
          : null;

  return (
    <div className="co-backdrop">
      <div className="co-panel" role="dialog" aria-modal="true" aria-labelledby="co-title" ref={panelRef} tabIndex={-1}>
        {/* ---------------- left: plan and payment ---------------- */}
        <div className="co-left">
          <div className="co-titlebar">
            <button type="button" className="co-back" aria-label="Close checkout" disabled={phase === 'paying'} onClick={close}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <h1 id="co-title">{planIds.length > 1 ? 'Choose your plan' : 'Complete your purchase'}</h1>
          </div>

          {/* A choice only when there is something to choose; the product is named on the right. */}
          {planIds.length > 1 ? (
          <div className="co-plans" role="radiogroup" aria-label="Plan">
            {planIds.map((id) => {
              const p = PRODUCTS[id];
              const selected = id === product;
              return (
                <label key={id} className={`co-plan ${selected ? 'is-selected' : ''}`}>
                  <input type="radio" name="plan" className="sr-only" checked={selected} disabled={phase !== 'idle'} onChange={() => setProduct(id)} />
                  <span className="co-check" aria-hidden="true">
                    {selected ? (
                      <svg viewBox="0 0 24 24" width="14" height="14">
                        <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    ) : null}
                  </span>
                  {id === 'portfolio' ? <span className="co-pill">2+ properties</span> : null}
                  <span className="co-plan-price">
                    {usd(amountOf(id))} <small>one-time</small>
                  </span>
                  <span className="co-plan-name">{p.name}</span>
                </label>
              );
            })}
          </div>
          ) : null}

          <div className="co-field">
            <label htmlFor="co-email">Email</label>
            <input
              id="co-email"
              ref={emailInput}
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="you@example.com"
              value={email}
              disabled={phase !== 'idle' || !live}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          {/* Said once, above every way to pay (wallet buttons and the form alike): on a phone this
              comes before the buttons, so nobody pays without having seen it. */}
          {live ? (
            <p className="co-consent">
              {SELLER_NAME} · {info.name}, one-time {usd(amount, true)}
              {currency !== 'usd' ? ` ${currency.toUpperCase()}` : ''}. By paying with any method on this page you agree to the{' '}
              <Link href="/terms/">Terms of Sale</Link> and ask for access to start immediately; the purchase is then not refundable,
              except as the Terms say. Access is linked to the email above.
            </p>
          ) : null}

          <h2 className="co-h">Pay with</h2>

          {unavailable && planIds.length ? (
            <div className="btn-row" style={{ marginBottom: 12 }}>
              {planIds.map((id) => (
                <button key={id} type="button" className="btn secondary small" onClick={() => setProduct(id)}>
                  Choose {PRODUCTS[id].name} instead
                </button>
              ))}
            </div>
          ) : null}

          {notice ? (
            <p className="co-notice" role="status">
              {notice}
            </p>
          ) : null}

          {showSlots ? (
            <>
              <StripeSlot
                state={expressState}
                mountRef={expressBox}
                mountClassName="co-express"
                skeleton={<ExpressSkeleton />}
                after={
                  <div className="co-or" aria-hidden="true">
                    <span>OR</span>
                  </div>
                }
              />
              <StripeSlot
                state={paymentState === 'failed' ? 'empty' : paymentState}
                mountRef={paymentBox}
                mountClassName="co-payment"
                skeleton={<PaymentSkeleton />}
              />
              {paymentState === 'failed' ? (
                <p className="co-notice" role="alert">
                  The payment form could not be loaded. Close this and try again in a moment.
                </p>
              ) : null}
            </>
          ) : (
            <div className="co-placeholder" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          )}
        </div>

        {/* ---------------- right: summary ---------------- */}
        <div className="co-right">
          {phase === 'checking' && unknownOrder ? (
            <div className="co-done">
              <p className="co-product">Checking your payment</p>
              <p className="co-amount">Checking payment status…</p>
              <p className="co-note">
                We did not get a clear answer from the payment step. Do not pay again: we are asking whether this payment went through.
              </p>
              {error ? (
                <p className="co-error" role="alert">
                  {error}
                </p>
              ) : null}
              <button type="button" className="co-pay" disabled={!error} onClick={() => void settleUnknown(unknownOrder)}>
                {error ? 'Check again' : 'Checking…'}
              </button>
              <p className="co-have">
                <RestoreLink>Finish on the Restore a purchase page</RestoreLink>
              </p>
            </div>
          ) : phase === 'unlocking' && charged ? (
            <div className="co-done">
              <p className="co-product">Payment received</p>
              <p className="co-amount">Finishing your purchase…</p>
              <p className="co-note">
                Your payment went through. We are unlocking {info.name} in this browser. You do not need to pay again.
              </p>
              {error ? (
                <p className="co-error" role="alert">
                  {error}
                </p>
              ) : null}
              <button type="button" className="co-pay" disabled={!error} onClick={() => void finishOrder(charged)}>
                {error ? 'Try unlocking again' : 'Unlocking…'}
              </button>
              <p className="co-have">
                <RestoreLink>Finish on the Restore a purchase page</RestoreLink>
              </p>
              <div className="co-spacer" />
              <div className="co-terms" style={{ marginBottom: 0 }}>
                Your receipt goes to <strong style={{ color: '#0f1419' }}>{paidEmail}</strong>.
                {SUPPORT_EMAIL ? (
                  <>
                    {' '}
                    If it still does not unlock, write to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with the receipt.
                  </>
                ) : (
                  <> If it still does not unlock, use the contact address on your receipt.</>
                )}
              </div>
            </div>
          ) : phase === 'done' && paid ? (
            <div className="co-done">
              <p className="co-product">Payment received</p>
              <p className="co-amount">{info.name} is unlocked</p>
              <p className="co-note">You can use it right away in this browser. There is nothing to enter and nothing to keep.</p>
              <Link
                className="co-pay"
                href={`/${slug}/${info.path}/`}
                onClick={(e) => {
                  // Already on the product page: just close the sheet; the page unlocks by itself.
                  if (window.location.pathname === `/${slug}/${info.path}/`) {
                    e.preventDefault();
                    onClose();
                  }
                }}
              >
                Open {info.name}
              </Link>

              <div className="co-spacer" />

              <div className="co-terms" style={{ marginBottom: 0 }}>
                <strong style={{ color: '#0f1419' }}>Using another browser or device later?</strong> Go to{' '}
                <RestoreLink>Restore a purchase</RestoreLink> there and enter <strong style={{ color: '#0f1419' }}>{paidEmail}</strong>.
                We email a one-time link that unlocks that browser. Your receipt goes to the same address.
              </div>
            </div>
          ) : (
            <>
              <p className="co-product">{info.name}</p>
              <p className="co-amount">
                {promo ? <s className="co-was">{usd(regular)}</s> : null}
                {usd(amount)}
                <small> one-time</small>
              </p>
              {promo ? (
                <p className="co-promo">
                  <strong>{promo.label}</strong> · ends {endsAtText(promo.endsAt)}
                </p>
              ) : null}
              <p className="co-note">
                {info.tagline}. Unlocks instantly, linked to{' '}
                {isEmail(email) ? <strong>{email.trim()}</strong> : 'your email'}.
              </p>
              <hr />
              <dl className="co-lines">
                <div>
                  <dt>{info.name}, one-time purchase</dt>
                  <dd>{usd(regular, true)}</dd>
                </div>
                {promo ? (
                  <div>
                    <dt>{promo.label}</dt>
                    <dd>−{usd(regular - amount, true)}</dd>
                  </div>
                ) : null}
                <div>
                  <dt>Tax</dt>
                  <dd className="co-muted">None added at checkout</dd>
                </div>
                <div className="co-total">
                  <dt>Due today</dt>
                  <dd>{usd(amount, true)}</dd>
                </div>
              </dl>
              <div className="co-spacer" />

              {earlierOrder ? (
                <div className="co-notice" role="status">
                  {earlierState === 'unknown' ? (
                    <>
                      A payment started in this browser earlier could not be checked just now. It may have gone through.{' '}
                      <button type="button" className="co-link" onClick={() => void checkEarlier(earlierOrder)}>
                        Check it again
                      </button>
                      , <RestoreLink>finish it on the Restore a purchase page</RestoreLink>, or{' '}
                      <button
                        type="button"
                        className="co-link"
                        onClick={() => {
                          setEarlierOrder(null);
                          setEarlierState(null);
                        }}
                      >
                        start a new payment anyway
                      </button>
                      .
                    </>
                  ) : (
                    <>Checking a payment started in this browser earlier…</>
                  )}
                </div>
              ) : null}

              {error ? (
                <p className="co-error" role="alert">
                  {error}
                </p>
              ) : null}

              <div className="co-terms">
                By paying with any method on this page, including “Agree &amp; Pay” below, I agree to the{' '}
                <Link href="/terms/">Terms of Sale</Link> and the{' '}
                <Link href="/privacy/">Privacy Policy</Link>, and to a one-time charge of {usd(amount, true)}. I ask for access to
                start immediately and understand that the purchase is then not refundable, except as the Terms say. {info.name} is
                general information for self-checking rental fees, not legal advice.
                {SUPPORT_EMAIL ? (
                  <>
                    {' '}
                    Questions about a purchase: <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
                  </>
                ) : null}
              </div>
              <button
                type="button"
                className="co-pay"
                disabled={!live || !formReady || phase !== 'idle' || earlierOrder !== null}
                onClick={() => void payRef.current()}
              >
                {phase === 'paying' ? 'Processing…' : `Agree & Pay ${usd(amount)}`}
              </button>
              <p className="co-have">
                <RestoreLink>Already bought? Restore a purchase</RestoreLink>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
