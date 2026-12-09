// The frontend's API client (lib/payments.ts) driven against the real backend: @site-kit/server with
// FeeState's server/site.config.js (tests/kit-server.ts), Stripe and the mailer replaced by
// in-memory fakes. No network beyond localhost. This is what keeps the two halves honest about
// docs/payments-api.md.

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { restoreTokenFromHash } from '@/lib/license';
import { HAS_SERVER, listen, loadKit } from './kit-server';

type Client = typeof import('@/lib/payments');

interface FakeIntent {
  id: string;
  client_secret: string;
  amount: number;
  currency: string;
  status: string;
  metadata: Record<string, string>;
}

describe.skipIf(!HAS_SERVER)('frontend client against the backend', () => {
  let api: Client;
  let close: () => Promise<void>;
  let dir: string;
  const intents = new Map<string, FakeIntent>();
  const created: Record<string, unknown>[] = [];
  const sent: { to: string; subject: string; text: string; html: string }[] = [];
  let n = 0;

  const stripe = {
    paymentIntents: {
      create: async (params: { amount: number; currency: string; metadata: Record<string, string> }) => {
        created.push(params);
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
    const { createApp, config } = await loadKit();
    const app = createApp({
      config,
      env: {
        STRIPE_SECRET_KEY: 'sk_test_fake',
        STRIPE_WEBHOOK_SECRET: 'whsec_fake',
        LICENSE_SIGNING_SECRET: 'x'.repeat(48),
        RESEND_API_KEY: 're_fake',
        MAIL_FROM: 'FeeState <access@example.test>',
        PUBLIC_SITE_URL: 'https://feestate.com',
        // Both on sale here so the whole flow is exercised for each product (contract v2.1).
        PRODUCTS_ON_SALE: 'pack,portfolio',
        BACKUP_KEEP: '0',
      },
      stripe,
      mailer,
      dataDir: dir,
    });
    close = app.close;
    process.env.NEXT_PUBLIC_API_BASE = await listen(app);
    api = await import('@/lib/payments'); // reads the API base when first imported
  });

  afterAll(async () => {
    await close?.();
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

  it('sends the site switches under site.flags, where lib/siteConfig.ts reads them first', async () => {
    const config = await api.getConfig();
    expect(config.site?.flags).toEqual({ portfolioVisible: false });
    expect(config.site).not.toHaveProperty('portfolioVisible');
    expect(Object.keys(config.site?.links ?? {}).sort()).toEqual(['alerts', 'feedback', 'waitlist']);
  });

  let packToken = '';

  it('creates the PaymentIntent the receipt and the card statement rely on (v2.4)', async () => {
    created.length = 0;
    const intent = await api.createIntent('portfolio', 'receipt@example.com');
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      amount: 9900,
      currency: 'usd',
      receipt_email: 'receipt@example.com',
      description: 'FeeState Portfolio',
      statement_descriptor_suffix: 'FEESTATE',
      metadata: { order_id: intent.orderId, product: 'portfolio' },
    });
  });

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
    // The wording and the /unlock/ page the old server used (server/site.config.js emails.restore).
    expect(sent[0]!.subject).toBe('Your FeeState access link');
    expect(sent[0]!.text).toMatch(/^Your FeeState access link: https:\/\/feestate\.com\/unlock\/#restore=[A-Za-z0-9_-]{43}\n\nThis link expires in 30 minutes and can be used once\.\nIf you did not ask for it, you can ignore this email\.$/);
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
