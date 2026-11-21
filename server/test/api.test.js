import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp, createRateLimiter } from '../src/app.js';
import { callApi } from './http.js';

async function setup(options = {}) {
  const dir = options.dataDir || mkdtempSync(join(tmpdir(), 'fs-api-'));
  const intents = new Map(), mails = [];
  let n = 0, time = Date.now();
  const stripe = options.stripe || { paymentIntents: {
    async create(input) {
      if (options.stripeFailure) throw new Error(typeof options.stripeFailure === 'string' ? options.stripeFailure : 'Stripe unavailable');
      const id = 'pi_' + ++n;
      const pi = { ...input, id, client_secret: id + '_secret_fake', status: 'processing' };
      intents.set(id, pi); return pi;
    },
    async retrieve(id) { if (!intents.has(id)) throw Error('missing'); return intents.get(id); },
  }, webhooks: { constructEvent(raw, signature) { if (signature !== 'valid') throw Error('bad signature'); return JSON.parse(raw.toString()); } } };
  const env = {
    STRIPE_SECRET_KEY: 'sk_fake', STRIPE_WEBHOOK_SECRET: 'wh_fake',
    RESEND_API_KEY: 're_fake', MAIL_FROM: 'FeeState <access@feestate.com>',
    LICENSE_SIGNING_SECRET: '0123456789abcdef0123456789abcdef',
    PUBLIC_SITE_URL: 'https://feestate.com',
    ...options.env,
  };
  const mailer = { async send(message) { if (options.mailFailure) { const e = new Error('buyer@example.com https://secret.test/restore'); e.status = 422; throw e; } mails.push(message); } };
  const app = createApp({ env, stripe, mailer, dataDir: dir, clock: () => time });
  const call = (...args) => callApi(app.server, ...args);
  async function intent(email = 'buyer@example.com', product = 'pack') {
    return (await call('/api/checkout/intent', 'POST', { product, email })).body;
  }
  async function pay(email, product) {
    const order = await intent(email, product);
    const id = order.paymentIntentId;
    intents.get(id).status = 'succeeded';
    const result = await call('/api/checkout/complete', 'POST', { orderId: order.orderId, paymentIntentId: id });
    return { order, id, result };
  }
  async function restore(email = 'buyer@example.com') {
    const response = await call('/api/restore/request', 'POST', { email });
    const token = mails.at(-1)?.text.match(/#restore=([A-Za-z0-9_-]+)/)?.[1];
    return { response, token };
  }
  function webhook(id, type, object, created) {
    return call('/api/webhooks/stripe', 'POST', { id, type, data: { object }, created }, { 'stripe-signature': 'valid' });
  }
  function refund(id) {
    return webhook('evt_' + ++n, 'charge.refunded', { payment_intent: id, amount_refunded: intents.get(id).amount });
  }
  async function close() { await app.close(); if (!options.dataDir) rmSync(dir, { recursive: true, force: true }); }
  return { app, dir, stripe, intents, mails, call, intent, pay, restore, refund, webhook, close, advance: ms => { time += ms; } };
}
async function fixture(t, options) { const f = await setup(options); t.after(f.close); return f; }
const bearer = token => ({ Authorization: 'Bearer ' + token });

test('payment method configuration is absent by default and passed to Stripe when set', async t => {
  const unconfigured = await fixture(t);
  assert.equal((await unconfigured.call('/api/config')).body.paymentMethodConfiguration, null);
  await unconfigured.intent();
  const defaultIntent = [...unconfigured.intents.values()][0];
  assert.equal(Object.hasOwn(defaultIntent, 'payment_method_configuration'), false);
  assert.deepEqual(defaultIntent.automatic_payment_methods, { enabled: true });

  const id = 'pmc_test123';
  const configured = await fixture(t, { env: { STRIPE_PAYMENT_METHOD_CONFIGURATION: id } });
  assert.equal((await configured.call('/api/config')).body.paymentMethodConfiguration, id);
  await configured.intent();
  const configuredIntent = [...configured.intents.values()][0];
  assert.equal(configuredIntent.payment_method_configuration, id);
  assert.deepEqual(configuredIntent.automatic_payment_methods, { enabled: true });
});
test('payment intent names the product on the receipt and FeeState on the card statement', async t => {
  const f = await fixture(t, { env: { PRODUCTS_ON_SALE: 'pack,portfolio' } });
  await f.intent('Buyer@Example.com', 'pack');
  await f.intent('buyer@example.com', 'portfolio');
  const [pack, portfolio] = [...f.intents.values()];
  assert.equal(pack.description, 'FeeState Landlord Pack');
  assert.equal(portfolio.description, 'FeeState Portfolio');
  for (const pi of [pack, portfolio]) {
    assert.equal(pi.statement_descriptor_suffix, 'FEESTATE');
    assert.equal(Object.hasOwn(pi, 'statement_descriptor'), false); // card payments take only the suffix
    assert.doesNotMatch(pi.description, /@|example/i);
  }
  assert.equal(pack.receipt_email, 'Buyer@Example.com');
});
test('invalid payment method configuration fails at startup without exposing its value', () => {
  for (const value of ['invalid_secret_value', 'pmc_', 'pmc_bad value']) {
    assert.throws(
      () => createApp({ env: { STRIPE_PAYMENT_METHOD_CONFIGURATION: value } }),
      error => error.message.includes('STRIPE_PAYMENT_METHOD_CONFIGURATION') && !error.message.includes(value),
    );
  }
});

test('default sale contains only pack in config and checkout', async t => {
  const f = await fixture(t);
  assert.deepEqual((await f.call('/api/config')).body.products.map(p => p.id), ['pack']);
  assert.equal((await f.call('/api/checkout/intent', 'POST', { product: 'pack', email: 'buyer@example.com' })).status, 200);
  const before = f.app.db.prepare('SELECT count(*) n FROM orders').get().n;
  const stripeCalls = f.intents.size;
  const unavailable = await f.call('/api/checkout/intent', 'POST', { product: 'portfolio', email: 'buyer@example.com' });
  assert.equal(unavailable.status, 400);
  assert.deepEqual(unavailable.body, { error: 'product_unavailable', message: 'This product is not on sale right now.' });
  assert.equal(f.app.db.prepare('SELECT count(*) n FROM orders').get().n, before);
  assert.equal(f.intents.size, stripeCalls);
});
test('unknown product remains unknown and has no checkout side effects', async t => {
  const f = await fixture(t);
  const result = await f.call('/api/checkout/intent', 'POST', { product: 'other', email: 'buyer@example.com' });
  assert.equal(result.status, 400);
  assert.equal(result.body.error, 'unknown_product');
  assert.equal(f.app.db.prepare('SELECT count(*) n FROM orders').get().n, 0);
  assert.equal(f.intents.size, 0);
});
test('explicit sale list trims entries and allows both products', async t => {
  const f = await fixture(t, { env: { PRODUCTS_ON_SALE: ' pack, , portfolio,pack ' } });
  assert.deepEqual((await f.call('/api/config')).body.products.map(p => p.id), ['pack', 'portfolio']);
  assert.equal((await f.call('/api/checkout/intent', 'POST', { product: 'pack', email: 'buyer@example.com' })).status, 200);
  assert.equal((await f.call('/api/checkout/intent', 'POST', { product: 'portfolio', email: 'buyer@example.com' })).status, 200);
  assert.equal(f.intents.size, 2);
});
test('unknown sale ids are ignored and logged once without their values', async t => {
  const original = console.warn, lines = [];
  console.warn = (...items) => lines.push(items.join(' '));
  let f;
  try { f = await setup({ env: { PRODUCTS_ON_SALE: 'pack,unexpected_secret,unexpected_secret,other' } }); }
  finally { console.warn = original; }
  t.after(() => f.close());
  assert.deepEqual((await f.call('/api/config')).body.products.map(p => p.id), ['pack']);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /Ignored 2 unknown product id\(s\) in PRODUCTS_ON_SALE/);
  assert.doesNotMatch(lines[0], /unexpected_secret|other/);
});
test('portfolio purchases and pending orders remain usable after sale ends', async () => {
  const before = await setup({ env: { PRODUCTS_ON_SALE: 'pack,portfolio' } });
  let after;
  try {
    const paid = await before.pay('buyer@example.com', 'portfolio');
    assert.equal(paid.result.status, 200);
    const pending = await before.intent('buyer@example.com', 'portfolio');
    const pendingPi = pending.clientSecret.split('_secret_')[0];
    before.intents.get(pendingPi).status = 'succeeded';
    const webhookOrder = await before.intent('buyer@example.com', 'portfolio');
    const webhookPi = before.intents.get(webhookOrder.clientSecret.split('_secret_')[0]);
    before.app.db.prepare("UPDATE settings SET value=? WHERE key='productsOnSale'").run(JSON.stringify(['pack']));
    after = await setup({ dataDir: before.dir, stripe: before.stripe });
    assert.deepEqual((await after.call('/api/config')).body.products.map(p => p.id), ['pack']);
    assert.equal((await after.call('/api/checkout/complete', 'POST', { orderId: pending.orderId, paymentIntentId: pendingPi })).status, 200);
    const event = { id: 'evt_portfolio_after_sale', type: 'payment_intent.succeeded', data: { object: { ...webhookPi, status: 'succeeded' } } };
    assert.equal((await after.call('/api/webhooks/stripe', 'POST', event, { 'stripe-signature': 'valid' })).status, 200);
    assert.equal(after.app.db.prepare('SELECT status FROM orders WHERE id=?').get(webhookOrder.orderId).status, 'paid');
    assert.equal((await after.call('/api/entitlements', 'GET', undefined, bearer(paid.result.body.token))).status, 200);
    const refreshed = await after.call('/api/token/refresh', 'POST', undefined, bearer(paid.result.body.token));
    assert.equal(refreshed.status, 200);
    assert.equal(refreshed.body.product, 'portfolio');
    assert.deepEqual(refreshed.body.entitlements, ['portfolio']);
    assert.equal((await after.call('/api/entitlements', 'GET', undefined, bearer(refreshed.body.token))).status, 200);
    const { response, token } = await after.restore();
    assert.equal(response.status, 200);
    const restored = await after.call('/api/restore/confirm', 'POST', { token });
    assert.equal(restored.status, 200);
    assert.deepEqual(restored.body.grants.map(g => g.product), ['portfolio', 'portfolio', 'portfolio']);
    assert.equal((await after.call('/api/entitlements', 'GET', undefined, bearer(restored.body.grants[0].token))).status, 200);
  } finally {
    if (after) await after.close();
    await before.close();
  }
});

test('checkout completion returns only contract v2 fields', async t => {
  const f = await fixture(t), { result } = await f.pay();
  assert.equal(result.status, 200);
  assert.deepEqual(Object.keys(result.body).sort(), ['entitlements', 'expiresAt', 'product', 'status', 'token'].sort());
  assert.deepEqual(result.body.entitlements, ['pack']);
});
test('intent returns the stored quote and PaymentIntent ID', async t => {
  const f = await fixture(t, { env: { PRODUCTS_ON_SALE: 'pack,portfolio' } });
  const response = await f.call('/api/checkout/intent', 'POST', { product: 'portfolio', email: 'buyer@example.com', amount: 1 });
  assert.equal(response.status, 200);
  const order = f.app.db.prepare('SELECT * FROM orders WHERE id=?').get(response.body.orderId);
  assert.equal(order.amount, 9900);
  assert.deepEqual(response.body, {
    orderId: order.id, paymentIntentId: order.payment_intent_id, product: order.product,
    amount: order.amount, currency: order.currency, clientSecret: f.intents.get(order.payment_intent_id).client_secret,
  });
});
test('complete distinguishes Stripe errors from missing or mismatched orders', async t => {
  const f = await fixture(t), { orderId, paymentIntentId } = await f.intent();
  const pi = f.intents.get(paymentIntentId);
  const complete = (id = orderId) => f.call('/api/checkout/complete', 'POST', { orderId: id, paymentIntentId });
  f.intents.delete(paymentIntentId);
  const upstream = await complete();
  assert.equal(upstream.status, 502);
  assert.equal(upstream.body.error, 'upstream_error');
  assert.equal((await complete('ord_missing')).status, 404);
  for (const mismatch of [{ id: 'pi_other' }, { metadata: { ...pi.metadata, order_id: 'ord_other' } },
    { metadata: { ...pi.metadata, product: 'portfolio' } }, { amount: pi.amount + 1 }, { currency: 'eur' }]) {
    f.intents.set(paymentIntentId, { ...pi, status: 'succeeded', ...mismatch });
    const result = await complete();
    assert.equal(result.status, 404);
    assert.equal(result.body.error, 'order_not_found');
  }
  f.intents.set(paymentIntentId, { ...pi, status: 'succeeded' });
  assert.equal((await complete()).status, 200);
});
test('complete returns paymentStatus for unfinished payments', async t => {
  const f = await fixture(t), { orderId, paymentIntentId } = await f.intent();
  for (const status of ['requires_payment_method', 'requires_action', 'requires_confirmation', 'requires_capture', 'canceled']) {
    f.intents.get(paymentIntentId).status = status;
    const result = await f.call('/api/checkout/complete', 'POST', { orderId, paymentIntentId });
    assert.equal(result.status, 402);
    assert.deepEqual(result.body, { error: 'payment_not_complete', message: 'Payment is not complete', paymentStatus: status });
  }
});
test('order stores normalized indexed email', async t => {
  const f = await fixture(t); await f.intent(' Buyer@Example.COM ');
  assert.equal(f.app.db.prepare('SELECT email_norm FROM orders').get().email_norm, 'buyer@example.com');
  assert.ok(f.app.db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='orders_email_norm_idx'").get());
});
test('completion is idempotent', async t => {
  const f = await fixture(t), { order, id } = await f.pay();
  const again = await f.call('/api/checkout/complete', 'POST', { orderId: order.orderId, paymentIntentId: id });
  assert.equal(again.status, 200);
  assert.equal(f.app.db.prepare("SELECT count(*) n FROM orders WHERE status='paid'").get().n, 1);
});
test('processing payment returns 202', async t => {
  const f = await fixture(t), order = await f.intent();
  assert.equal((await f.call('/api/checkout/complete', 'POST', { orderId: order.orderId, paymentIntentId: order.clientSecret.split('_secret_')[0] })).status, 202);
});
test('wrong intent cannot complete an order', async t => {
  const f = await fixture(t), a = await f.intent(), b = await f.intent();
  assert.equal((await f.call('/api/checkout/complete', 'POST', { orderId: a.orderId, paymentIntentId: b.clientSecret.split('_secret_')[0] })).body.error, 'order_not_found');
});
test('successful webhook marks a purchase paid', async t => {
  const f = await fixture(t), order = await f.intent(), pi = f.intents.get(order.clientSecret.split('_secret_')[0]);
  const event = { id: 'evt_paid', type: 'payment_intent.succeeded', data: { object: { ...pi, status: 'succeeded' } } };
  assert.equal((await f.call('/api/webhooks/stripe', 'POST', event, { 'stripe-signature': 'valid' })).status, 200);
  assert.equal(f.app.db.prepare('SELECT status FROM orders WHERE id=?').get(order.orderId).status, 'paid');
});
test('entitlements recheck the database after refund', async t => {
  const f = await fixture(t), paid = await f.pay();
  await f.refund(paid.id);
  assert.equal((await f.call('/api/entitlements', 'GET', undefined, bearer(paid.result.body.token))).body.error, 'license_revoked');
});
test('refund webhooks replace cumulative amounts across duplicate and out-of-order deliveries', async t => {
  const f = await fixture(t), { id, result } = await f.pay();
  const refund = (eventId, cents, time) => f.webhook(eventId, 'charge.refunded', { payment_intent: id, amount_refunded: cents }, time);
  const first = 1795000000, latest = first + 60;
  for (const [eventId, cents, time] of [
    ['evt_first', 300, first], ['evt_latest', 900, latest], ['evt_latest', 900, latest],
    ['evt_late', 500, first + 20], ['evt_same_second', 600, latest],
  ]) assert.equal((await refund(eventId, cents, time)).status, 200);
  const row = f.app.db.prepare('SELECT * FROM orders WHERE payment_intent_id=?').get(id);
  assert.equal(row.refunded_cents, 900);
  assert.equal(row.refunded_at, new Date(latest * 1000).toISOString());
  assert.equal(row.access_revoked_at, new Date(first * 1000).toISOString());
  assert.equal(row.revoke_reason, 'refund');
  assert.equal(row.status, 'paid');
  assert.equal(f.app.db.prepare('SELECT count(*) n FROM webhook_events').get().n, 4);
  assert.equal((await f.call('/api/entitlements', 'GET', undefined, bearer(result.body.token))).status, 403);
});
test('a refund before success records payment without restoring access', async t => {
  const f = await fixture(t), { orderId, paymentIntentId } = await f.intent();
  assert.equal((await f.refund(paymentIntentId)).status, 200);
  const pi = f.intents.get(paymentIntentId);
  pi.status = 'succeeded';
  assert.equal((await f.webhook('evt_success', 'payment_intent.succeeded', pi)).status, 200);
  const row = f.app.db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
  assert.equal(row.status, 'paid');
  assert.ok(row.paid_at);
  assert.equal(row.refunded_at, row.created_at); // No event.created supplied; the fixture clock is fixed.
  assert.equal(row.revoke_reason, 'refund');
  assert.equal(row.refunded_cents, pi.amount);
  const complete = await f.call('/api/checkout/complete', 'POST', { orderId, paymentIntentId });
  assert.equal(complete.status, 403);
  assert.equal(complete.body.error, 'license_revoked');
  assert.deepEqual((await f.restore()).response.body, { ok: true });
  assert.equal(f.mails.length, 0);
});
test('a dispute blocks an in-flight completion and records no refund', async t => {
  const f = await fixture(t), { orderId, paymentIntentId } = await f.intent();
  const pi = f.intents.get(paymentIntentId);
  f.stripe.charges = { async retrieve(id) {
    assert.equal(id, 'ch_disputed');
    return { payment_intent: { id: paymentIntentId } };
  } };
  f.stripe.paymentIntents.retrieve = async () => {
    const result = await f.webhook('evt_dispute', 'charge.dispute.created', { charge: 'ch_disputed' }, 1795000000);
    assert.equal(result.status, 200);
    return { ...pi, status: 'succeeded' };
  };
  const complete = await f.call('/api/checkout/complete', 'POST', { orderId, paymentIntentId });
  assert.equal(complete.status, 403);
  assert.equal(complete.body.error, 'license_revoked');
  const row = f.app.db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
  assert.equal(row.status, 'paid');
  assert.equal(row.revoke_reason, 'dispute');
  assert.equal(row.disputed_at, new Date(1795000000 * 1000).toISOString());
  assert.equal(row.access_revoked_at, row.disputed_at);
  assert.equal(row.refunded_at, null);
  assert.equal(row.refunded_cents, 0);
});
test('webhook accounting and event ID roll back and retry together', async t => {
  const f = await fixture(t), { id } = await f.pay();
  const db = f.app.db;
  const deliver = () => f.webhook('evt_retry', 'charge.refunded', { payment_intent: id, amount_refunded: 200 });
  db.exec("CREATE TRIGGER fail_refund BEFORE UPDATE OF refunded_cents ON orders BEGIN SELECT RAISE(ABORT, 'forced failure'); END");
  assert.equal((await deliver()).status, 500);
  assert.equal(db.prepare('SELECT count(*) n FROM webhook_events').get().n, 0);
  assert.equal(db.prepare('SELECT access_revoked_at FROM orders').get().access_revoked_at, null);
  db.exec('DROP TRIGGER fail_refund');
  assert.equal((await deliver()).status, 200);
  assert.equal(db.prepare('SELECT count(*) n FROM webhook_events').get().n, 1);
  assert.equal(db.prepare('SELECT refunded_cents FROM orders').get().refunded_cents, 200);
});
test('restore happy path emails a single-use fragment link', async t => {
  const f = await fixture(t); await f.pay();
  const { response, token } = await f.restore();
  assert.deepEqual(response.body, { ok: true });
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(f.mails[0].subject, 'Your FeeState access link');
  assert.match(f.mails[0].text, /expires in 30 minutes and can be used once/);
  assert.match(f.mails[0].html, /#restore=/);
  assert.equal((await f.call('/api/restore/confirm', 'POST', { token })).body.grants[0].product, 'pack');
  assert.equal(f.app.db.prepare('SELECT token_hash FROM restore_tokens').get().token_hash.length, 64);
});
test('unknown email returns same response and sends no mail', async t => {
  const f = await fixture(t); await f.pay();
  const known = await f.restore(), unknown = await f.restore('missing@example.com');
  assert.equal(unknown.response.status, known.response.status);
  assert.deepEqual(unknown.response.body, known.response.body);
  assert.equal(unknown.response.headers.get('content-type'), known.response.headers.get('content-type'));
  assert.equal(f.mails.length, 1);
});
test('per-email limit silently suppresses fourth email', async t => {
  const f = await fixture(t); await f.pay();
  for (let i = 0; i < 4; i++) assert.deepEqual((await f.restore()).response.body, { ok: true });
  assert.equal(f.mails.length, 3);
});
test('restore request has ten-per-IP limit', async t => {
  const f = await fixture(t);
  for (let i = 0; i < 10; i++) assert.equal((await f.restore('person' + i + '@example.com')).response.status, 200);
  assert.equal((await f.restore('last@example.com')).response.status, 429);
});
test('expired restore token is rejected', async t => {
  const f = await fixture(t); await f.pay(); const { token } = await f.restore();
  f.advance(1800001);
  assert.equal((await f.call('/api/restore/confirm', 'POST', { token })).body.error, 'invalid_restore_token');
});
test('used restore token is rejected', async t => {
  const f = await fixture(t); await f.pay(); const { token } = await f.restore();
  await f.call('/api/restore/confirm', 'POST', { token });
  assert.equal((await f.call('/api/restore/confirm', 'POST', { token })).body.error, 'invalid_restore_token');
});
test('restore after refund returns revoked', async t => {
  const f = await fixture(t), paid = await f.pay(), { token } = await f.restore();
  await f.refund(paid.id);
  assert.equal((await f.call('/api/restore/confirm', 'POST', { token })).body.error, 'license_revoked');
});
test('two paid purchases under one email produce two grants', async t => {
  const f = await fixture(t, { env: { PRODUCTS_ON_SALE: 'pack,portfolio' } }); await f.pay(); await f.pay('buyer@example.com', 'portfolio');
  const { token } = await f.restore();
  assert.deepEqual((await f.call('/api/restore/confirm', 'POST', { token })).body.grants.map(g => g.product).sort(), ['pack', 'portfolio']);
});
test('restore email matching ignores case and surrounding whitespace', async t => {
  const f = await fixture(t); await f.pay(' Buyer@Example.COM ');
  const { token } = await f.restore(' buyer@example.com ');
  assert.equal((await f.call('/api/restore/confirm', 'POST', { token })).status, 200);
});
test('token refresh returns a fresh grant for the same purchase', async t => {
  const f = await fixture(t), paid = await f.pay();
  f.advance(1000);
  const response = await f.call('/api/token/refresh', 'POST', undefined, bearer(paid.result.body.token));
  assert.equal(response.status, 200);
  assert.equal(response.body.product, 'pack');
  assert.notEqual(response.body.token, paid.result.body.token);
});
test('default token lifetime is ninety days', async t => {
  const f = await fixture(t), paid = await f.pay();
  const claims = JSON.parse(Buffer.from(paid.result.body.token.split('.')[1], 'base64url'));
  assert.equal(claims.exp - claims.iat, 90 * 86400);
});
test('expired token cannot refresh', async t => {
  const f = await fixture(t, { env: { TOKEN_TTL_DAYS: '1' } }), paid = await f.pay();
  f.advance(86400001);
  assert.equal((await f.call('/api/token/refresh', 'POST', undefined, bearer(paid.result.body.token))).body.error, 'unauthorized');
});
test('revoked purchase cannot refresh', async t => {
  const f = await fixture(t), paid = await f.pay(); await f.refund(paid.id);
  assert.equal((await f.call('/api/token/refresh', 'POST', undefined, bearer(paid.result.body.token))).body.error, 'license_revoked');
});
test('mailer failure still responds 200 and logs no sensitive data', async t => {
  const f = await fixture(t, { mailFailure: true }); await f.pay();
  const original = console.error, lines = []; console.error = (...items) => lines.push(items.join(' '));
  try { assert.deepEqual((await f.restore()).response.body, { ok: true }); }
  finally { console.error = original; }
  assert.deepEqual(lines, ['restore email failed 422']);
});
test('restore is disabled without Resend API key', async t => {
  const f = await fixture(t, { env: { RESEND_API_KEY: '' } });
  assert.equal((await f.call('/api/config')).body.restoreEnabled, false);
  assert.equal((await f.restore()).response.body.error, 'restore_disabled');
});
test('limiter prunes expired buckets and caps tracked keys', () => {
  let time = 0; const limiter = createRateLimiter(() => time, 2);
  assert.equal(limiter.limited('a', 1, 100), false);
  assert.equal(limiter.limited('b', 1, 100), false);
  assert.equal(limiter.limited('c', 1, 100), true);
  time = 101;
  assert.equal(limiter.limited('c', 1, 100), false);
  assert.equal(limiter.buckets.size, 1);
});
test('limiter bounds hit history for a busy key', () => {
  const limiter = createRateLimiter(() => 0, 2);
  for (let i = 0; i < 1000; i++) limiter.limited('busy', 2, 3600000);
  assert.equal(limiter.buckets.get('busy').hits.length, 3);
});
test('restore confirm is limited to twenty requests per IP', async t => {
  const f = await fixture(t);
  for (let i = 0; i < 20; i++) {
    assert.equal((await f.call('/api/restore/confirm', 'POST', { token: 'x'.repeat(43) })).status, 404);
  }
  assert.equal((await f.call('/api/restore/confirm', 'POST', { token: 'x'.repeat(43) })).body.error, 'rate_limited');
});
test('Resend configuration requires a sender', () => {
  assert.throws(() => createApp({
    env: { RESEND_API_KEY: 're_fake', LICENSE_SIGNING_SECRET: '0123456789abcdef0123456789abcdef' },
  }), /MAIL_FROM is required/);
});
test('public site URL rejects insecure remote HTTP', () => {
  assert.throws(() => createApp({ env: { PUBLIC_SITE_URL: 'http://feestate.com' } }), /HTTPS/);
});
test('Stripe intent failure marks order failed', async t => {
  const f = await fixture(t, { stripeFailure: true });
  assert.equal((await f.call('/api/checkout/intent', 'POST', { product: 'pack', email: 'buyer@example.com' })).body.error, 'server_error');
  assert.equal(f.app.db.prepare('SELECT status FROM orders').get().status, 'failed');
});
test('server error log includes method and route but redacts sensitive values', async t => {
  const f = await fixture(t, { stripeFailure: 'buyer@example.com pi_abc_secret_xyz https://feestate.com/unlock/#restore=secret' });
  const original = console.error, lines = []; console.error = (...items) => lines.push(items.join(' '));
  try { await f.call('/api/checkout/intent', 'POST', { product: 'pack', email: 'buyer@example.com' }); }
  finally { console.error = original; }
  assert.match(lines[0], /Request failed POST \/api\/checkout\/intent Error/);
  assert.doesNotMatch(lines[0], /buyer@example.com|pi_abc_secret_xyz|restore=secret/);
});
test('unknown route returns not_found', async t => {
  const f = await fixture(t);
  assert.equal((await f.call('/api/missing')).body.error, 'not_found');
});
test('URL longer than 2KB is rejected', async t => {
  const f = await fixture(t);
  assert.equal((await f.call('/api/health?' + 'x'.repeat(2050))).status, 400);
});
test('configured request timeouts are bounded', async t => {
  const f = await fixture(t);
  assert.deepEqual([f.app.server.requestTimeout, f.app.server.headersTimeout, f.app.server.keepAliveTimeout], [15000, 10000, 5000]);
});
test('transaction failure rolls back before next request', async t => {
  const f = await fixture(t), paid = await f.pay();
  f.app.db.exec("CREATE TRIGGER fail_paid BEFORE UPDATE OF status ON orders WHEN NEW.status='paid' BEGIN SELECT RAISE(ABORT, 'forced failure'); END");
  const order = await f.intent('next@example.com'), id = order.clientSecret.split('_secret_')[0];
  f.intents.get(id).status = 'succeeded';
  assert.equal((await f.call('/api/checkout/complete', 'POST', { orderId: order.orderId, paymentIntentId: id })).status, 500);
  f.app.db.exec('BEGIN');
  f.app.db.exec('ROLLBACK');
  assert.equal((await f.call('/api/entitlements', 'GET', undefined, bearer(paid.result.body.token))).status, 200);
});
