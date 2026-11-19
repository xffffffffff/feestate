'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { restoreWithToken, saveGrant, useEntitlement } from '@/lib/entitlements';
import { isEmail, restoreTokenFromHash } from '@/lib/license';
import { ApiError, completeCheckout, NetworkError, requestRestore } from '@/lib/payments';
import { clearPendingOrder, readPendingOrder } from '@/lib/pendingOrder';
import { PRODUCTS, STATES, type ProductId } from '@/lib/site';

type State = 'idle' | 'sending' | 'working';

export function UnlockForm() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<State>('idle');
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [unlockedNow, setUnlockedNow] = useState<ProductId[]>([]);
  const pack = useEntitlement('pack');
  const portfolio = useEntitlement('portfolio');
  const slug = STATES[0]!.slug;

  const fail = (e: unknown) =>
    setError(e instanceof ApiError || e instanceof NetworkError ? e.message : 'Something went wrong. Try again.');

  // Three ways to arrive here with work to do:
  //   1. the link from the restore email:            /unlock/#restore=<one-time token>
  //   2. a redirect-based payment method coming back: /unlock/?order=…&payment_intent=…
  //   3. a payment that went through in a tab that was closed before the order was completed
  useEffect(() => {
    const useLink = () => {
      const token = restoreTokenFromHash(window.location.hash);
      if (!token) return false;
      window.history.replaceState(null, '', window.location.pathname); // the token is single-use; keep it out of history
      setState('working');
      setError(null);
      restoreWithToken(token)
        .then(setUnlockedNow)
        .catch(fail)
        .finally(() => setState('idle'));
      return true;
    };
    window.addEventListener('hashchange', useLink);
    if (useLink()) return () => window.removeEventListener('hashchange', useLink);

    const q = new URLSearchParams(window.location.search);
    const fromRedirect =
      q.get('order') && q.get('payment_intent') ? { orderId: q.get('order')!, paymentIntentId: q.get('payment_intent')! } : null;
    const failed = q.get('redirect_status') === 'failed';
    const order = fromRedirect ?? readPendingOrder();
    if (fromRedirect) window.history.replaceState(null, '', window.location.pathname);
    if (failed) {
      // Stripe reported this redirect payment as failed: the stored attempt is over.
      if (fromRedirect && readPendingOrder()?.orderId === fromRedirect.orderId) clearPendingOrder();
      setError('The payment was not completed. You have not been charged. You can try again from the checkout.');
    } else if (order) {
      setState('working');
      completeCheckout(order.orderId, order.paymentIntentId)
        .then((paid) => {
          saveGrant(paid);
          clearPendingOrder();
          setUnlockedNow(paid.entitlements);
        })
        .catch((e) => {
          // An order that can never complete should not be retried on every visit.
          if (e instanceof ApiError && [402, 403, 404].includes(e.status)) clearPendingOrder();
          fail(e);
        })
        .finally(() => setState('idle'));
    }
    return () => window.removeEventListener('hashchange', useLink);
  }, []);

  async function send() {
    const address = email.trim();
    setError(null);
    setSentTo(null);
    if (!isEmail(address)) {
      setError('Enter the email address you used at checkout.');
      return;
    }
    setState('sending');
    try {
      await requestRestore(address);
      setSentTo(address);
    } catch (e) {
      fail(e);
    }
    setState('idle');
  }

  const owned = (['pack', 'portfolio'] as ProductId[]).filter((id) => (id === 'pack' ? pack.unlocked : portfolio.unlocked));

  return (
    <div className="card" style={{ maxWidth: 640 }}>
      {state === 'working' ? (
        <p className="muted" role="status">
          Confirming your purchase…
        </p>
      ) : null}

      {unlockedNow.length > 0 ? (
        <div className="panel info" role="status">
          <strong>Unlocked in this browser: {unlockedNow.map((id) => PRODUCTS[id].name).join(', ')}</strong>
          Nothing else to do. To unlock another browser or device later, come back to this page there.
        </div>
      ) : null}

      {owned.length > 0 ? (
        <div className="btn-row" style={{ marginBottom: 18 }}>
          {owned.map((id) => (
            <Link key={id} className="btn" href={`/${slug}/${PRODUCTS[id].path}/`}>
              Open {PRODUCTS[id].name}
            </Link>
          ))}
        </div>
      ) : null}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <div className="field">
          <label htmlFor="restore-email">Email used at checkout</label>
          <input
            id="restore-email"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError(null);
            }}
            placeholder="you@example.com"
          />
          <p className="hint">We send a one-time link to this address. Open it in the browser you want to unlock.</p>
        </div>
        <div className="btn-row" style={{ marginTop: 12 }}>
          <button className="btn secondary" type="submit" disabled={!email.trim() || state !== 'idle'}>
            {state === 'sending' ? 'Sending…' : 'Email me a link'}
          </button>
        </div>
      </form>

      <div aria-live="polite" style={{ marginTop: 16 }}>
        {error ? (
          <div className="panel danger">
            <strong>That did not work</strong>
            {error}
          </div>
        ) : null}
        {sentTo ? (
          <div className="panel info">
            <strong>Check {sentTo}</strong>
            If there is a purchase under that address, a link is on its way. It works once and
            expires in 30 minutes. Nothing arrives? Check spam, and make sure it is the address you
            typed at checkout.
          </div>
        ) : null}
      </div>
    </div>
  );
}
