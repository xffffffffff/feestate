'use client';

import Link from 'next/link';
import type { Stripe, StripeElements } from '@stripe/stripe-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { track } from '@/lib/analytics';
import { saveGrant } from '@/lib/entitlements';
import { ApiError, completeCheckout, createIntent, getConfig, NetworkError, type Paid, type ServerConfig } from '@/lib/payments';
import { isEmail } from '@/lib/license';
import { clearPendingOrder, readPendingOrder, rememberPendingOrder, type PendingOrder } from '@/lib/pendingOrder';
import { PRODUCTS, STATES, STRIPE_PUBLISHABLE_KEY, SUPPORT_EMAIL, type ProductId } from '@/lib/site';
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

/** 'unlocking': the payment went through but the purchase is not unlocked yet. Never pay again from here. */
type Phase = 'idle' | 'paying' | 'unlocking' | 'done';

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
  /** A payment from an earlier visit in this browser that was never finished. */
  const [earlierOrder, setEarlierOrder] = useState(false);
  useEffect(() => setEarlierOrder(readPendingOrder() !== null), []);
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
  const live = Boolean(STRIPE_PUBLISHABLE_KEY) && configState === 'ok' && config?.paymentsEnabled === true;
  // While the server has not answered yet, the payment area already holds its placeholders,
  // so the sheet keeps its height when Stripe starts loading.
  const showSlots = live || (Boolean(STRIPE_PUBLISHABLE_KEY) && configState === 'loading');

  const payRef = useRef<(emailFromWallet?: string) => Promise<void>>(async () => {});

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
      express.on('confirm', (e) => void payRef.current(e.billingDetails?.email));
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

  payRef.current = async (emailFromWallet?: string) => {
    const stripe = stripeRef.current;
    const elements = elementsRef.current;
    if (!stripe || !elements || phase !== 'idle') return;
    const mail = (email.trim() || emailFromWallet || '').trim();
    setError(null);
    if (!isEmail(mail)) {
      setError('Enter your email address. It is how you get your receipt and how you restore the purchase on another device.');
      emailInput.current?.focus();
      return;
    }
    setPhase('paying');
    let order: PendingOrder;
    try {
      const submitted = await elements.submit();
      if (submitted.error) throw new Error(submitted.error.message ?? 'Check the payment details and try again.');

      const intent = await createIntent(product, mail);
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
      if (result.error) throw new Error(result.error.message ?? 'The payment did not go through. You have not been charged.');
      order = { orderId: intent.orderId, paymentIntentId: result.paymentIntent.id };
    } catch (e) {
      // Nothing was charged: the buyer can correct the details and pay.
      setPhase('idle');
      setError(e instanceof Error ? e.message : 'Something went wrong before the payment was made. You have not been charged; try again.');
      return;
    }

    // Paid. From here on the only thing left is the unlock, and it must never lead to a second payment.
    rememberPendingOrder(order);
    setCharged(order);
    setPaidEmail(mail);
    await finishOrder(order);
  };

  async function finishOrder(order: PendingOrder) {
    setPhase('unlocking');
    setError(null);
    try {
      const done = await completeCheckout(order.orderId, order.paymentIntentId);
      saveGrant(done);
      clearPendingOrder();
      setEarlierOrder(false);
      setCharged(null);
      setPaid(done);
      setPhase('done');
      track('purchase_completed');
    } catch (e) {
      const why = e instanceof ApiError || e instanceof NetworkError || e instanceof Error ? ` (${e.message})` : '';
      setError(
        `Your payment went through, but we could not unlock it yet${why}. Do not pay again. Try unlocking again in a moment, or finish it on the “Restore a purchase” page.`,
      );
    }
  }

  // Plans offered: what the server has on sale (admin switches). Until it answers, the one asked for.
  const planIds: ProductId[] = config ? config.products.map((p) => p.id) : [product];
  useEffect(() => {
    if (config && planIds.length && !planIds.includes(product)) setProduct(planIds[0]!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config]);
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

          <h2 className="co-h">Pay with</h2>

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
          {phase === 'unlocking' && charged ? (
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
                <Link href="/unlock/">Finish on the Restore a purchase page</Link>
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
                <Link href="/unlock/">Restore a purchase</Link> there and enter <strong style={{ color: '#0f1419' }}>{paidEmail}</strong>.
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
                <p className="co-notice" role="status">
                  A payment made in this browser earlier has not been unlocked yet.{' '}
                  <Link href="/unlock/">Finish it on the Restore a purchase page</Link> before paying again.
                </p>
              ) : null}

              {error ? (
                <p className="co-error" role="alert">
                  {error}
                </p>
              ) : null}

              <div className="co-terms">
                By clicking “Agree &amp; Pay” below, I agree to the <Link href="/terms/">Terms of Sale</Link> and the{' '}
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
              <button type="button" className="co-pay" disabled={!live || !formReady || phase !== 'idle'} onClick={() => void payRef.current()}>
                {phase === 'paying' ? 'Processing…' : `Agree & Pay ${usd(amount)}`}
              </button>
              <p className="co-have">
                <Link href="/unlock/">Already bought? Restore a purchase</Link>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
