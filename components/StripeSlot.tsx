'use client';

import { useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';

/** 'loading': Stripe has not said yet. 'ready': the element is showing. 'empty': it has nothing to show. */
export type SlotState = 'loading' | 'ready' | 'empty';

const EASE_MS = 240;

/**
 * Where a Stripe element is mounted, with a neutral placeholder over it until Stripe reports
 * the element ready. The element is mounted underneath the whole time (invisible, but laid out,
 * so Stripe can size it). On 'ready' the placeholder fades out and the slot's height eases from
 * the placeholder's to the element's; on 'empty' the slot eases shut. Afterwards the height is
 * left to the content again, so Stripe's own later resizing is not held back.
 *
 * The placeholder is plain grey shapes: it never names or hints at a payment method, because
 * which methods appear is Stripe's decision (see Checkout).
 */
export function StripeSlot({
  state,
  mountRef,
  mountClassName,
  skeleton,
  after,
}: {
  state: SlotState;
  mountRef: Ref<HTMLDivElement>;
  mountClassName: string;
  skeleton: ReactNode;
  /** Shown under the element while it is loading or showing, and shut away with it when empty. */
  after?: ReactNode;
}) {
  const outer = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const skel = useRef<HTMLDivElement>(null);
  const shown = useRef<SlotState>(state);
  /** The placeholder is kept (fading) until the height has eased, then goes. */
  const [settled, setSettled] = useState(state !== 'loading');

  useLayoutEffect(() => {
    const el = outer.current;
    const from = shown.current;
    shown.current = state;
    if (!el || from === state) return;
    const placeholder = skel.current;
    const inner = body.current;
    el.style.height = '';
    placeholder?.removeAttribute('style');
    if (state === 'loading') {
      setSettled(false);
      return;
    }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      if (state === 'empty') el.style.height = '0px';
      setSettled(true);
      return;
    }
    const start = el.offsetHeight;
    if (state === 'ready' && placeholder) {
      // From here the placeholder floats over the element instead of taking up room, so the
      // slot's body measures what the slot will be once the placeholder is gone.
      placeholder.style.position = 'absolute';
      placeholder.style.inset = '0 0 auto 0';
    }
    const target = () => (state === 'ready' && inner ? inner.offsetHeight : 0);
    el.style.height = `${start}px`;
    void el.offsetHeight; // apply the start height before easing away from it
    el.style.height = `${target()}px`;
    // Stripe may still resize its frame while the height eases: follow it.
    const follow =
      state === 'ready' && inner && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            el.style.height = `${target()}px`;
          })
        : null;
    if (inner) follow?.observe(inner);
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      follow?.disconnect();
      // Out of the layout now, before React gets round to removing it, so releasing the
      // height cannot show a frame with the placeholder still taking up room.
      if (placeholder) placeholder.style.display = 'none';
      if (state === 'ready') el.style.height = '';
      setSettled(true);
    };
    // A timer rather than transitionend: it also ends the cross-fade when the height does not
    // change, and it cannot be lost when a transition is cut short.
    const timer = window.setTimeout(finish, EASE_MS + 40);
    return finish; // a newer state, or closing the sheet, finishes this one at once
  }, [state]);

  return (
    <div
      ref={outer}
      className="co-slot"
      data-state={state}
      data-settled={settled && state !== 'loading' ? '' : undefined}
      aria-busy={state === 'loading'}
      aria-hidden={state === 'empty' || undefined}
    >
      <div ref={body} className="co-slot-body">
        <div className="co-slot-stack">
          <div ref={mountRef} className={`co-slot-mount ${mountClassName}`} />
          {state === 'loading' || !settled ? (
            <div ref={skel} className="co-slot-skeleton">
              {skeleton}
            </div>
          ) : null}
        </div>
        {after}
      </div>
    </div>
  );
}

/** Stands in for the express payment buttons: one button-high bar, no names, no logos. */
export function ExpressSkeleton() {
  return <span className="co-skel co-skel-button" aria-hidden="true" />;
}

/**
 * Stands in for the payment form: an opened panel with field shapes, and one closed panel.
 * Only grey shapes, roughly the size of Stripe's accordion layout, so the sheet does not jump.
 */
export function PaymentSkeleton() {
  return (
    <>
      <span className="sr-only" role="status">
        Loading secure payment form…
      </span>
      <div className="co-skel-panel" aria-hidden="true">
        <span className="co-skel-head">
          <span className="co-skel co-skel-icon" />
          <span className="co-skel co-skel-text" />
        </span>
        <span className="co-skel-field">
          <span className="co-skel co-skel-label" />
          <span className="co-skel co-skel-input" />
        </span>
        <span className="co-skel-row">
          <span className="co-skel-field">
            <span className="co-skel co-skel-label" />
            <span className="co-skel co-skel-input" />
          </span>
          <span className="co-skel-field">
            <span className="co-skel co-skel-label" />
            <span className="co-skel co-skel-input" />
          </span>
        </span>
        <span className="co-skel-row">
          <span className="co-skel-field">
            <span className="co-skel co-skel-label" />
            <span className="co-skel co-skel-input" />
          </span>
          <span className="co-skel-field">
            <span className="co-skel co-skel-label" />
            <span className="co-skel co-skel-input" />
          </span>
        </span>
      </div>
      <div className="co-skel-panel" aria-hidden="true">
        <span className="co-skel-head">
          <span className="co-skel co-skel-icon" />
          <span className="co-skel co-skel-text" />
        </span>
      </div>
    </>
  );
}
