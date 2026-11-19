'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';

/** 'loading': Stripe has not said yet. 'ready': the element is showing. 'empty': it has nothing to show. */
export type SlotState = 'loading' | 'ready' | 'empty';

/** Must match the 240ms transitions on .co-slot in globals.css. */
const EASE_MS = 240;
/**
 * Stripe goes on sizing its frame and fading it in for about half a second after 'ready'
 * (measured on the live checkout, 2026-11-19). The placeholder stays until the element has
 * kept the same height this long and its frame is fully shown...
 */
const STILL_MS = 150;
/** ...but never longer than this after 'ready'. */
const MAX_WAIT_MS = 1500;

/**
 * loading: placeholder holds the room; the element sizes itself, unseen, underneath.
 * waiting: Stripe said ready but is still settling; looks the same as loading.
 * easing:  placeholder fades out over the element while the slot eases to the element's height.
 * done:    placeholder gone; height left to the content (or 0 when empty).
 */
type Phase = 'loading' | 'waiting' | 'easing' | 'done';

const stillMotion = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/**
 * Where a Stripe element is mounted, with a neutral placeholder in its place until the element
 * has finished appearing. The hand-over is one move: the height eases once, from the
 * placeholder's to the element's, never back and forth. When the element has nothing to show
 * the slot eases shut instead.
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
  const [phase, setPhase] = useState<Phase>(state === 'loading' ? 'loading' : 'done');
  /** The slot's height when the hand-over starts. */
  const from = useRef(0);
  const seen = useRef<SlotState>(state);

  // Follow Stripe's state: back to loading, or wait for the element to settle and hand over.
  useLayoutEffect(() => {
    const el = outer.current;
    const before = seen.current;
    seen.current = state;
    if (!el || before === state) return;
    el.style.height = '';
    if (state === 'loading') {
      setPhase('loading');
      return;
    }
    const handOver = () => {
      from.current = el.offsetHeight;
      setPhase('easing');
    };
    if (state === 'empty') {
      handOver();
      return;
    }
    setPhase('waiting');
    const mount = body.current?.querySelector<HTMLElement>('.co-slot-mount');
    const begun = performance.now();
    let lastHeight = -1;
    let stillSince = begun;
    let frame = 0;
    const check = (now: number) => {
      const height = mount?.offsetHeight ?? 0;
      if (height !== lastHeight) {
        lastHeight = height;
        stillSince = now;
      }
      const shown = !mount || [...mount.querySelectorAll('iframe')].every((f) => Number(getComputedStyle(f).opacity) >= 0.99);
      if ((height > 0 && shown && now - stillSince >= STILL_MS) || now - begun >= MAX_WAIT_MS) handOver();
      else frame = requestAnimationFrame(check);
    };
    frame = requestAnimationFrame(check);
    return () => cancelAnimationFrame(frame);
  }, [state]);

  // The hand-over: runs before the browser paints the new layout, so the old height is what
  // shows first and the slot eases from it.
  useLayoutEffect(() => {
    const el = outer.current;
    const inner = body.current;
    if (phase !== 'easing' || state === 'loading' || !el) return; // back to loading: the effect above resets
    const target = () => (state === 'ready' && inner ? inner.offsetHeight : 0);
    if (stillMotion()) {
      el.style.height = state === 'empty' ? '0px' : '';
      setPhase('done');
      return;
    }
    el.style.height = `${from.current}px`;
    void el.offsetHeight; // apply the start height before easing away from it
    el.style.height = `${target()}px`;
    // In case Stripe still changes its height during the ease: follow it.
    const follow =
      state === 'ready' && inner && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            el.style.height = `${target()}px`;
          })
        : null;
    if (inner) follow?.observe(inner);
    // A timer rather than transitionend: it also ends the cross-fade when the height does not
    // change, and it cannot be lost when a transition is cut short.
    const timer = window.setTimeout(() => {
      follow?.disconnect();
      if (state === 'ready') el.style.height = '';
      setPhase('done');
    }, EASE_MS + 40);
    return () => {
      window.clearTimeout(timer);
      follow?.disconnect();
    };
  }, [phase, state]);

  // After the page has been hidden (another app or window in front), Chrome may stop drawing the
  // frames nested inside Stripe's frame (the Google Pay and PayPal buttons) until Stripe's frame
  // itself repaints: they show as an empty outline until the pointer passes over the Link button.
  // Nothing in the page changes meanwhile. Making the frame 1px narrower for two frames makes
  // Stripe repaint, which brings them back; too brief and too small to see. Found and checked
  // in Chrome on macOS, 2026-11-19.
  useEffect(() => {
    const mount = body.current?.querySelector<HTMLElement>('.co-slot-mount');
    if (phase !== 'done' || state !== 'ready' || !mount) return;
    let frame = 0;
    const repaint = () => {
      if (document.visibilityState !== 'visible') return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        mount.style.paddingRight = '1px';
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(() => {
            mount.style.paddingRight = '';
          });
        });
      });
    };
    document.addEventListener('visibilitychange', repaint);
    return () => {
      document.removeEventListener('visibilitychange', repaint);
      cancelAnimationFrame(frame);
      mount.style.paddingRight = '';
    };
  }, [phase, state]);

  return (
    <div
      ref={outer}
      className="co-slot"
      data-state={state}
      data-phase={phase}
      aria-busy={phase === 'loading' || phase === 'waiting'}
      aria-hidden={state === 'empty' || undefined}
    >
      <div ref={body} className="co-slot-body">
        <div className="co-slot-stack">
          <div ref={mountRef} className={`co-slot-mount ${mountClassName}`} />
          {phase !== 'done' ? <div className="co-slot-skeleton">{skeleton}</div> : null}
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
 * Stands in for the payment form: one opened panel with field shapes, sized like Stripe's
 * accordion with its first item open (measured on the live checkout, 2026-11-19: about 373px
 * tall, 393px when the column is narrower than 340px and a line in it wraps). Other payment
 * methods, when Stripe shows any, appear below it as their own panels; the slot eases to fit.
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
        <span className="co-skel-line">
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
        <span className="co-skel-field">
          <span className="co-skel co-skel-label" />
          <span className="co-skel co-skel-input" />
        </span>
        <span className="co-skel-check">
          <span className="co-skel co-skel-box" />
          <span className="co-skel-lines">
            <span className="co-skel co-skel-checkline" />
            <span className="co-skel co-skel-checkline" />
          </span>
        </span>
      </div>
    </>
  );
}
