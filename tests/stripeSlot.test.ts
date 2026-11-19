// The placeholders shown in the payment sheet while Stripe loads (components/StripeSlot.tsx).
// Which payment methods appear is Stripe's decision, so the placeholders must never name one.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ExpressSkeleton, PaymentSkeleton, StripeSlot, type SlotState } from '@/components/StripeSlot';

const METHOD_NAMES =
  /apple\s*pay|google\s*pay|pay\s*pal|\blink\b|klarna|affirm|afterpay|clearpay|cash\s*app|amazon\s*pay|venmo|\bach\b|\bbank|\bcards?\b|\bvisa\b|mastercard|\bamex\b|discover|wallet|\bpay\s+with\b/i;

const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

const slot = (state: SlotState, skeleton = createElement(PaymentSkeleton)) =>
  renderToStaticMarkup(
    createElement(StripeSlot, {
      state,
      mountRef: () => {},
      mountClassName: 'co-payment',
      skeleton,
      after: createElement('div', { className: 'co-or' }, 'OR'),
    }),
  );

describe('payment placeholders', () => {
  it('name no payment method, in text or in markup', () => {
    for (const html of [renderToStaticMarkup(createElement(ExpressSkeleton)), renderToStaticMarkup(createElement(PaymentSkeleton))]) {
      expect(html).not.toMatch(METHOD_NAMES);
    }
  });

  it('are shapes only: no fields, no images, nothing to type into', () => {
    const html = renderToStaticMarkup(createElement('div', null, createElement(ExpressSkeleton), createElement(PaymentSkeleton)));
    expect(html).not.toMatch(/<(input|textarea|select|iframe|img|svg|button)\b/i);
    expect(text(html)).toBe('Loading secure payment form…');
  });

  it('stand in for one opened panel only: further methods are Stripe’s to add below it', () => {
    const html = renderToStaticMarkup(createElement(PaymentSkeleton));
    expect(html.match(/class="co-skel-panel"/g)).toHaveLength(1);
  });

  it('cover the mount point while loading and tell assistive tech it is busy', () => {
    const html = slot('loading');
    expect(html).toContain('data-state="loading"');
    expect(html).toContain('data-phase="loading"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('class="co-slot-mount co-payment"');
    expect(html).toContain('class="co-slot-skeleton"');
    expect(html).toContain('role="status"');
  });

  it('are gone once the element is ready, and the slot is left to its content', () => {
    const html = slot('ready');
    expect(html).not.toContain('co-slot-skeleton');
    expect(html).toContain('data-phase="done"');
    expect(html).toContain('aria-busy="false"');
    expect(html).toContain('class="co-or"');
  });

  it('shut away an element with nothing to show, line under it included', () => {
    const html = slot('empty', createElement(ExpressSkeleton));
    expect(html).toContain('data-state="empty"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('co-slot-skeleton');
  });
});
