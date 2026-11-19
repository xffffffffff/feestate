// The frontend's API client (lib/payments.ts) driven against the real backend (server/src/app.js),
// with Stripe and the mailer replaced by in-memory fakes. No network beyond localhost.
// This is what keeps the two halves honest about docs/payments-api.md.

import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { restoreTokenFromHash } from '@/lib/license';

const SERVER = join(__dirname, '..', 'server', 'src', 'app.js');

type Client = typeof import('@/lib/payments');

interface FakeIntent {
  id: string;
  client_secret: string;
  amount: number;
  currency: string;
  status: string;
  metadata: Record<string, string>;
}

// The web image is built without server/ in its context; the test only runs where both halves exist.
describe.skipIf(!existsSync(SERVER))('frontend client against the backend', () => {
  let api: Client;
  let close: () => void;
  let dir: string;
  const intents = new Map<string, FakeIntent>();
  const sent: { to: string; subject: string; text: string; html: string }[] = [];
  let n = 0;

  const stripe = {
    paymentIntents: {
      create: async (params: { amount: number; currency: string; metadata: Record<string, string> }) => {
        const id = `pi_test_${(n += 1)}`;
        const pi = { id, client_secret: `${id}_secret_x`, amount: params.amount, currency: params.currency, status: 'succeeded', metadata: params.metadata };
        intents.set(id, pi);
        return pi;
      },
      retrieve: async (id: string) => {
        const pi = intents.get(id);
        if (!pi) throw new Error('no such payment_intent');
        return pi;
      },
    },
    webhooks: {
      constructEvent: () => {
        throw new Error('not used here');
      },
    },
  };
  const mailer = { send: async (m: (typeof sent)[number]) => void sent.push(m) };

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'feestate-contract-'));
    const { createApp } = (await import(/* @vite-ignore */ SERVER)) as {
      createApp: (o: unknown) => { server: import('node:http').Server; close: () => void };
    };
    const app = createApp({
      env: {
        STRIPE_SECRET_KEY: 'sk_test_fake',
        STRIPE_WEBHOOK_SECRET: 'whsec_fake',
        LICENSE_SIGNING_SECRET: 'x'.repeat(48),
        RESEND_API_KEY: 're_fake',
        MAIL_FROM: 'FeeState <access@example.test>',
        PUBLIC_SITE_URL: 'https://feestate.com',
        // Both on sale here so the whole flow is exercised for each product (contract v2.1).
        PRODUCTS_ON_SALE: 'pack,portfolio',
      },
      stripe,
      mailer,
      dataDir: dir,
    });
    await new Promise<void>((r) => app.server.listen(0, '127.0.0.1', r));
    close = app.close;
    process.env.NEXT_PUBLIC_API_BASE = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}/api`;
    api = await import('@/lib/payments'); // reads the API base when first imported
  });

  afterAll(() => {
    close?.();
    rmSync(dir, { recursive: true, force: true });
  });

  const lastLinkToken = () => {
    const link = /https:\/\/\S+/.exec(sent.at(-1)!.text)![0];
    return restoreTokenFromHash(new URL(link).hash);
  };

  it('reports what can be bought, with server-side prices', async () => {
    const config = await api.getConfig();
    expect(config.paymentsEnabled).toBe(true);
    expect(config.restoreEnabled).toBe(true);
    expect(config.products.map((p) => [p.id, p.amount, p.currency])).toEqual([
      ['pack', 3900, 'usd'],
      ['portfolio', 9900, 'usd'],
    ]);
  });

  let packToken = '';

  it('pays for the pack and is unlocked without anything to keep', async () => {
    const intent = await api.createIntent('pack', ' Buyer@Example.com ');
    expect(intent.amount).toBe(3900);
    expect(intent.clientSecret).toContain('_secret_');
    const paid = await api.completeCheckout(intent.orderId, intent.clientSecret.split('_secret_')[0]!);
    expect(paid.status).toBe('paid');
    expect(paid.entitlements).toEqual(['pack']);
    expect(paid).not.toHaveProperty('licenseKey');
    packToken = paid.token;
    expect((await api.getEntitlements(packToken)).entitlements).toEqual(['pack']);
  });

  it('returns the order’s own quote and PaymentIntent id (v2.3)', async () => {
    const intent = await api.createIntent('pack', 'quote@example.com');
    expect(intent.product).toBe('pack');
    expect(intent.paymentIntentId).toBe(intent.clientSecret.split('_secret_')[0]);
    expect(api.intentIdOf(intent)).toBe(intent.paymentIntentId);
    expect(intent.currency).toBe('usd');
  });

  it('tells "nothing charged", "unfinished" and "could not check" apart when an outcome is unknown (v2.3)', async () => {
    const intent = await api.createIntent('pack', 'unknown@example.com');
    const id = api.intentIdOf(intent);
    intents.get(id)!.status = 'requires_payment_method';
    expect(await api.checkOrder(intent.orderId, id)).toEqual({ kind: 'not_charged', paymentStatus: 'requires_payment_method' });
    intents.get(id)!.status = 'requires_action';
    expect(await api.checkOrder(intent.orderId, id)).toEqual({ kind: 'unfinished', paymentStatus: 'requires_action' });
    intents.get(id)!.status = 'processing';
    expect(await api.checkOrder(intent.orderId, id)).toEqual({ kind: 'processing' });
    // Stripe unreachable: 502, never "not found" — the order may be paid.
    const saved = intents.get(id)!;
    intents.delete(id);
    expect(await api.checkOrder(intent.orderId, id)).toEqual({ kind: 'unknown' });
    intents.set(id, { ...saved, status: 'succeeded' });
    const check = await api.checkOrder(intent.orderId, id);
    expect(check.kind).toBe('paid');
  });

  it('charges the server price whatever the client would like', async () => {
    const intent = await api.createIntent('portfolio', 'buyer@example.com');
    expect(intents.get(intent.clientSecret.split('_secret_')[0]!)!.amount).toBe(9900);
    await api.completeCheckout(intent.orderId, intent.clientSecret.split('_secret_')[0]!);
  });

  it('refuses to complete an order with someone else’s payment', async () => {
    const mine = await api.createIntent('pack', 'other@example.com');
    const theirs = await api.createIntent('pack', 'third@example.com');
    await expect(api.completeCheckout(mine.orderId, theirs.clientSecret.split('_secret_')[0]!)).rejects.toMatchObject({ status: 404, code: 'order_not_found' });
  });

  it('turns backend errors into messages a buyer can read', async () => {
    await expect(api.createIntent('pack', 'not-an-email')).rejects.toMatchObject({ status: 400, code: 'invalid_email', message: 'That email address does not look right.' });
    await expect(api.getEntitlements(`${packToken}x`)).rejects.toMatchObject({ status: 401 });
  });

  it('restores every purchase under an email through a one-time link', async () => {
    sent.length = 0;
    await api.requestRestore('BUYER@example.com');
    await new Promise((r) => setTimeout(r, 50)); // the mail is sent after the response
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to.toLowerCase()).toBe('buyer@example.com');
    const token = lastLinkToken();
    expect(token).toBeTruthy(); // the frontend's own parser understands the backend's link
    const grants = await api.confirmRestore(token!);
    expect(grants.map((g) => g.product).sort()).toEqual(['pack', 'portfolio']);
    for (const g of grants) expect((await api.getEntitlements(g.token)).entitlements).toEqual([g.product]);
    // single use
    await expect(api.confirmRestore(token!)).rejects.toMatchObject({ status: 404, code: 'invalid_restore_token' });
  });

  it('answers the same for an address with no purchase, and sends nothing', async () => {
    sent.length = 0;
    await expect(api.requestRestore('nobody@example.com')).resolves.toEqual({ ok: true });
    await new Promise((r) => setTimeout(r, 50));
    expect(sent).toHaveLength(0);
  });

  it('refreshes a token for the same purchase', async () => {
    const fresh = await api.refreshToken(packToken);
    expect(fresh.entitlements).toEqual(['pack']);
    expect((await api.getEntitlements(fresh.token)).entitlements).toEqual(['pack']);
  });
});
