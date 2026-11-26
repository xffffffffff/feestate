import { createServer } from 'node:http';
import { createHmac, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { activeOrder, openStore } from './storage.js';
import { createMailer } from './mailer.js';
import { seedSettings, readSettings, effectivePrice } from './settings.js';
import { createAdmin } from './admin.js';

const errors = {
  bad_request: [400, 'Invalid request'], not_found: [404, 'Not found'],
  unknown_product: [400, 'Unknown product'], product_unavailable: [400, 'This product is not on sale right now.'], invalid_email: [400, 'Invalid email'],
  payments_disabled: [503, 'Payments are disabled'], sales_paused: [503, 'Sales are paused'], restore_disabled: [503, 'Restore is disabled'],
  order_not_found: [404, 'Order not found'], payment_not_complete: [402, 'Payment is not complete'],
  invalid_restore_token: [404, 'Invalid restore token'], license_revoked: [403, 'Purchase revoked'],
  unauthorized: [401, 'Unauthorized'], rate_limited: [429, 'Too many requests'],
  too_soon: [409, 'An AI citation run started within the last 20 hours'], not_configured: [409, 'No AI citation engine is configured'],
  server_error: [500, 'Server error'], upstream_error: [502, 'Upstream service unavailable'], busy: [409, 'Monitor check is running'],
};
const b64 = value => Buffer.from(value).toString('base64url');
const sha = value => createHash('sha256').update(value).digest('hex');
const normalizeEmail = value => value.trim().toLowerCase();
const validEmail = value => typeof value === 'string' && value.trim().length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function equal(a, b) {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}
function safeErrorMessage(error) {
  return String(error?.message || '')
    .replace(/https?:\/\/\S+/g, '[url]')
    .replace(/pi_[A-Za-z0-9_]+_secret_[A-Za-z0-9_]+/g, '[client-secret]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/[A-Za-z0-9_-]{32,}/g, '[secret]');
}

export function createRateLimiter(clock = () => Date.now(), cap = 10000) {
  const buckets = new Map();
  let calls = 0;
  function sweep(time) {
    for (const [key, bucket] of buckets) {
      const live = bucket.hits.filter(t => time - t < bucket.window);
      if (live.length) bucket.hits = live;
      else buckets.delete(key);
    }
  }
  function limited(key, count, window) {
    const time = clock();
    if (++calls % 256 === 0 || buckets.size >= cap) sweep(time);
    let bucket = buckets.get(key);
    if (!bucket) {
      if (buckets.size >= cap) return true;
      bucket = { hits: [], window };
      buckets.set(key, bucket);
    }
    bucket.hits = bucket.hits.filter(t => time - t < window);
    if (bucket.hits.length <= count) bucket.hits.push(time);
    return bucket.hits.length > count;
  }
  return { limited, sweep, buckets };
}

export function createApp({ env = process.env, stripe, mailer, dataDir = env.DATA_DIR || '/data', clock = () => Date.now(), accessVerifier, fetchJwks, http, fetchSource, monitorSources } = {}) {
  const paymentMethodConfiguration = env.STRIPE_PAYMENT_METHOD_CONFIGURATION || null;
  if (paymentMethodConfiguration && !/^pmc_[A-Za-z0-9]+$/.test(paymentMethodConfiguration)) throw new Error('Invalid STRIPE_PAYMENT_METHOD_CONFIGURATION');
  const secret = env.LICENSE_SIGNING_SECRET || '';
  if (secret && secret.length < 32) throw new Error('LICENSE_SIGNING_SECRET must be at least 32 characters');
  if ((env.STRIPE_SECRET_KEY || env.RESEND_API_KEY) && !secret) throw new Error('LICENSE_SIGNING_SECRET is required when payments or restore are enabled');
  if (env.RESEND_API_KEY && !env.MAIL_FROM) throw new Error('MAIL_FROM is required when RESEND_API_KEY is set');
  const site = env.PUBLIC_SITE_URL || 'https://feestate.com';
  if (!/^https:\/\//.test(site) && !/^http:\/\/localhost(?::\d+)?(?:\/|$)/.test(site)) throw new Error('PUBLIC_SITE_URL must use HTTPS or localhost HTTP');
  const siteUrl = new URL(site);
  if (siteUrl.search || siteUrl.hash || siteUrl.username || siteUrl.password) throw new Error('Invalid PUBLIC_SITE_URL');
  const ttl = Number(env.TOKEN_TTL_DAYS || 90) * 86400;
  if (!Number.isSafeInteger(ttl) || ttl < 1) throw new Error('Invalid token TTL');
  const products = [['pack', 'Landlord Pack'], ['portfolio', 'Portfolio']].map(([id, name]) => ({ id, name, currency: 'usd' }));
  // Card statements read "<account's shortened descriptor>* FEESTATE"; Stripe applies the suffix to card payments only.
  const statementSuffix = 'FEESTATE';
  const knownIds = new Set(products.map(p => p.id));
  const enabled = Boolean(env.STRIPE_SECRET_KEY), restoreEnabled = Boolean(env.RESEND_API_KEY);
  const sender = mailer || (restoreEnabled ? createMailer(env) : null);
  const db = openStore(dataDir);
  seedSettings(db, env, knownIds);
  const origins = new Set((env.CORS_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean));
  const limiter = createRateLimiter(clock);
  const pendingEmails = new Set();
  const timestamp = () => new Date(clock()).toISOString();
  function signed(order) {
    const iat = Math.floor(clock() / 1000), exp = iat + ttl;
    const header = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = b64(JSON.stringify({ sub: order.id, ent: [order.product], iat, exp }));
    const body = `${header}.${payload}`;
    return { token: `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`, expiresAt: new Date(exp * 1000).toISOString() };
  }
  function verifyToken(value) {
    if (!secret || typeof value !== 'string') return null;
    const parts = value.split('.'); if (parts.length !== 3) return null;
    const body = `${parts[0]}.${parts[1]}`;
    if (!equal(parts[2], createHmac('sha256', secret).update(body).digest('base64url'))) return null;
    try {
      const h = JSON.parse(Buffer.from(parts[0], 'base64url'));
      const p = JSON.parse(Buffer.from(parts[1], 'base64url'));
      const time = Math.floor(clock() / 1000);
      if (h.alg !== 'HS256' || h.typ !== 'JWT' || typeof p.sub !== 'string' || !Array.isArray(p.ent) || !Number.isInteger(p.iat) || !Number.isInteger(p.exp) || p.exp <= time || p.iat > time) return null;
      return p;
    } catch { return null; }
  }
  function send(res, status, payload) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(payload)); }
  function fail(res, code, message, details) { const [status, standard] = errors[code]; send(res, status, { error: code, message: message || standard, ...details }); }
  async function body(req, limit, raw = false) {
    const chunks = []; let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > limit) { const e = new Error('too large'); e.code = 'bad_request'; throw e; }
      chunks.push(chunk);
    }
    const bytes = Buffer.concat(chunks);
    if (raw) return bytes;
    if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] || '')) { const e = new Error('content type'); e.code = 'bad_request'; throw e; }
    try { const parsed = JSON.parse(bytes.toString('utf8')); if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed; } catch {}
    const e = new Error('json'); e.code = 'bad_request'; throw e;
  }
  function transaction(work) {
    db.exec('BEGIN');
    try { const result = work(); db.exec('COMMIT'); return result; }
    catch (error) {
      try { db.exec('ROLLBACK'); } catch {}
      throw error;
    }
  }
  function markPaid(pi) {
    db.prepare(`UPDATE orders SET status='paid', payment_intent_id=?, paid_at=COALESCE(paid_at, ?)
      WHERE id=? AND (payment_intent_id=? OR payment_intent_id IS NULL)
        AND product=? AND amount=? AND currency=? AND status IN ('pending','failed')`)
      .run(pi.id, timestamp(), pi.metadata?.order_id ?? null, pi.id, pi.metadata?.product ?? null, pi.amount, pi.currency);
  }
  async function recordWebhook(event) {
    if (db.prepare('SELECT 1 FROM webhook_events WHERE id=?').get(event.id)) return;
    const obj = event.data?.object || {};
    const refund = event.type === 'charge.refunded';
    const dispute = event.type === 'charge.dispute.created';
    let pi = obj.payment_intent;
    if (dispute && !pi && obj.charge) {
      const charge = typeof obj.charge === 'string' ? await stripe.charges.retrieve(obj.charge) : obj.charge;
      pi = charge.payment_intent;
    }
    const piId = typeof pi === 'string' ? pi : pi?.id;
    transaction(() => {
      const recorded = db.prepare('INSERT INTO webhook_events (id,created_at) VALUES (?,?) ON CONFLICT(id) DO NOTHING').run(event.id, timestamp());
      if (!recorded.changes) return;
      if (event.type === 'payment_intent.succeeded') {
        markPaid(obj);
      } else if ((refund || dispute) && piId) {
        const time = new Date(event.created == null ? clock() : event.created * 1000).toISOString();
        db.prepare(`UPDATE orders SET access_revoked_at=?, revoke_reason=?
          WHERE payment_intent_id=? AND access_revoked_at IS NULL`).run(time, refund ? 'refund' : 'dispute', piId);
        if (refund) {
          // Stripe sends a cumulative snapshot. Older snapshots can arrive after newer ones.
          db.prepare(`UPDATE orders SET refunded_cents=?, refunded_at=? WHERE payment_intent_id=?
            AND (refunded_at IS NULL OR refunded_at < ? OR (refunded_at = ? AND refunded_cents <= ?))`)
            .run(obj.amount_refunded, time, piId, time, time, obj.amount_refunded);
        } else {
          db.prepare('UPDATE orders SET disputed_at=? WHERE payment_intent_id=?').run(time, piId);
        }
      }
    });
  }
  const activeOrders = emailNorm => db.prepare(`SELECT id, product FROM orders WHERE email_norm=? AND ${activeOrder} ORDER BY created_at, id`).all(emailNorm);
  const orderWithAccess = db.prepare(`SELECT id, product, access_revoked_at, (${activeOrder}) AS active FROM orders WHERE id=?`);
  function grant(order) { return { product: order.product, ...signed(order), entitlements: [order.product] }; }
  function authenticate(req, res) {
    const match = /^Bearer (\S+)$/.exec(req.headers.authorization || '');
    const claims = verifyToken(match?.[1]);
    if (!claims) { fail(res, 'unauthorized'); return null; }
    const order = orderWithAccess.get(claims.sub);
    if (!order || !equal(JSON.stringify(claims.ent), JSON.stringify([order.product]))) { fail(res, 'unauthorized'); return null; }
    if (!order.active) { fail(res, 'license_revoked'); return null; }
    return { claims, order };
  }
  const admin = createAdmin({ db, env, siteUrl, clock, send, fail, body, knownIds, mailer: sender, accessVerifier, fetchJwks, http, fetchSource, monitorSources });
  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Cache-Control', 'no-store');
    const origin = req.headers.origin;
    if (origins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    }
    if (Buffer.byteLength(req.url || '') > 2048) return fail(res, 'bad_request');
    if ((req.url || '').startsWith('/api/admin/') && (!env.CF_ACCESS_TEAM_DOMAIN || !env.CF_ACCESS_AUD)) return fail(res, 'not_found');
    const ip = env.TRUST_PROXY === '1' && req.headers['x-forwarded-for'] ? req.headers['x-forwarded-for'].split(',').at(-1).trim() : req.socket.remoteAddress;
    let path = '/[unknown]';
    try {
      const url = new URL(req.url, 'http://localhost'); path = url.pathname;
      if (await admin.handle(req,res,path,url)) return;
      if (req.method === 'OPTIONS') {
        if (origins.has(origin)) { res.writeHead(204); res.end(); } else fail(res, 'bad_request');
        return;
      }
      if (req.method === 'GET' && path === '/api/health') return send(res, 200, { ok: true });
      if (req.method === 'GET' && path === '/api/config') {
        const settings = readSettings(db), now = clock();
        const { promo, banner } = settings;
        const changes = [promo.startsAt, promo.endsAt, banner.endsAt].map(Date.parse).filter(time => time > now);
        const maxAge = Math.max(1, Math.min(60, ...changes.map(time => Math.floor((time - now) / 1000))));
        res.setHeader('Cache-Control', `public, max-age=${maxAge}`);
        if (banner.endsAt !== null && Date.parse(banner.endsAt) <= now) banner.enabled = false;
        return send(res, 200, {
          paymentsEnabled: enabled && settings.salesEnabled, restoreEnabled: restoreEnabled && settings.restoreEnabled,
          paymentMethodConfiguration,
          products: products.filter(product => settings.productsOnSale.includes(product.id)).map(product => ({ ...product, ...effectivePrice(settings, product.id, now) })),
          site: { portfolioVisible: settings.portfolioVisible, banner, links: settings.links },
        });
      }
      if (req.method === 'POST' && path === '/api/checkout/intent') {
        const settings=readSettings(db);
        if (!settings.salesEnabled) return fail(res, 'sales_paused');
        if (!enabled) return fail(res, 'payments_disabled');
        if (limiter.limited(`intent:${ip}`, 20, 3600000)) return fail(res, 'rate_limited');
        const input = await body(req, 65536);
        const product = products.find(p => p.id === input.product); if (!product) return fail(res, 'unknown_product');
        if (!settings.productsOnSale.includes(product.id)) return fail(res, 'product_unavailable');
        if (!validEmail(input.email)) return fail(res, 'invalid_email');
        const email = input.email.trim(), id = `ord_${randomBytes(16).toString('hex')}`;
        const amount = effectivePrice(settings, product.id, clock()).amount;
        db.prepare("INSERT INTO orders (id,product,email,email_norm,amount,currency,status,created_at) VALUES (?,?,?,?,?,?,'pending',?)").run(id, product.id, email, normalizeEmail(email), amount, product.currency, timestamp());
        let pi;
        try { pi = await stripe.paymentIntents.create({ amount, currency: product.currency, automatic_payment_methods: { enabled: true }, ...(paymentMethodConfiguration && { payment_method_configuration: paymentMethodConfiguration }), receipt_email: email, description: `FeeState ${product.name}`, statement_descriptor_suffix: statementSuffix, metadata: { order_id: id, product: product.id } }, { idempotencyKey: id }); }
        catch (error) {
          db.prepare("UPDATE orders SET status='failed' WHERE id=? AND status='pending'").run(id);
          throw error;
        }
        const order = db.prepare(`UPDATE orders SET payment_intent_id=? WHERE id=?
          RETURNING id AS orderId, payment_intent_id AS paymentIntentId, product, amount, currency`).get(pi.id, id);
        return send(res, 200, { ...order, clientSecret: pi.client_secret });
      }
      if (req.method === 'POST' && path === '/api/checkout/complete') {
        if (!enabled) return fail(res, 'payments_disabled');
        const input = await body(req, 65536);
        if (typeof input.orderId !== 'string' || typeof input.paymentIntentId !== 'string') return fail(res, 'bad_request');
        const order = db.prepare('SELECT * FROM orders WHERE id=?').get(input.orderId);
        if (!order || order.payment_intent_id !== input.paymentIntentId) return fail(res, 'order_not_found');
        let pi;
        try { pi = await stripe.paymentIntents.retrieve(input.paymentIntentId); }
        catch { return fail(res, 'upstream_error', 'Unable to check payment status. Retry this order.'); }
        if (pi?.id !== order.payment_intent_id || pi.metadata?.order_id !== order.id || pi.metadata?.product !== order.product ||
            pi.amount !== order.amount || pi.currency !== order.currency) return fail(res, 'order_not_found');
        if (pi.status === 'succeeded') markPaid(pi);
        // Access may have been revoked while Stripe was answering.
        const current = orderWithAccess.get(order.id);
        if (!current) return fail(res, 'order_not_found');
        if (pi.status === 'succeeded') {
          if (!current.active) return fail(res, 'license_revoked');
          return send(res, 200, { status: 'paid', ...grant(current) });
        }
        if (current.access_revoked_at !== null) return fail(res, 'license_revoked');
        if (pi.status === 'processing') return send(res, 202, { status: 'processing' });
        return fail(res, 'payment_not_complete', undefined, { paymentStatus: pi.status });
      }
      if (req.method === 'POST' && path === '/api/webhooks/stripe') {
        if (!enabled) return fail(res, 'payments_disabled');
        const raw = await body(req, 262144, true);
        let event;
        try { event = stripe.webhooks.constructEvent(raw, req.headers['stripe-signature'], env.STRIPE_WEBHOOK_SECRET); } catch { return fail(res, 'bad_request'); }
        await recordWebhook(event);
        return send(res, 200, { ok: true });
      }
      if (req.method === 'POST' && path === '/api/restore/request') {
        if (!restoreEnabled || !readSettings(db).restoreEnabled) return fail(res, 'restore_disabled');
        if (limiter.limited(`restore-ip:${ip}`, 10, 3600000)) return fail(res, 'rate_limited');
        const input = await body(req, 65536);
        if (!validEmail(input.email)) return fail(res, 'invalid_email');
        const emailNorm = normalizeEmail(input.email);
        const emailLimited = limiter.limited(`restore-email:${emailNorm}`, 3, 3600000);
        const value = randomBytes(32).toString('base64url');
        const orders = activeOrders(emailNorm);
        db.prepare('DELETE FROM restore_tokens WHERE expires_at<=? OR used_at IS NOT NULL').run(timestamp());
        if (!emailLimited && orders.length) {
          db.prepare('INSERT INTO restore_tokens (token_hash,email_norm,created_at,expires_at,used_at) VALUES (?,?,?,?,NULL)').run(sha(value), emailNorm, timestamp(), new Date(clock() + 1800000).toISOString());
          const link = `${siteUrl.toString().replace(/\/$/, '')}/unlock/#restore=${value}`;
          const text = `Your FeeState access link: ${link}\n\nThis link expires in 30 minutes and can be used once.\nIf you did not ask for it, you can ignore this email.`;
          const html = `<p>Your FeeState access link: <a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p><p>This link expires in 30 minutes and can be used once.</p><p>If you did not ask for it, you can ignore this email.</p>`;
          try {
            const sending = Promise.resolve(sender.send({ to: input.email.trim(), subject: 'Your FeeState access link', text, html }))
              .catch(error => console.error('restore email failed', Number.isInteger(error?.status) ? error.status : 'unknown'));
            pendingEmails.add(sending);
            sending.finally(() => pendingEmails.delete(sending));
          } catch (error) {
            console.error('restore email failed', Number.isInteger(error?.status) ? error.status : 'unknown');
          }
        }
        return send(res, 200, { ok: true });
      }
      if (req.method === 'POST' && path === '/api/restore/confirm') {
        if (limiter.limited(`confirm:${ip}`, 20, 3600000)) return fail(res, 'rate_limited');
        const input = await body(req, 65536);
        if (typeof input.token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(input.token)) return fail(res, 'invalid_restore_token');
        const hash = sha(input.token);
        const row = transaction(() => {
          const found = db.prepare('SELECT email_norm FROM restore_tokens WHERE token_hash=?').get(hash);
          const changed = db.prepare('UPDATE restore_tokens SET used_at=? WHERE token_hash=? AND used_at IS NULL AND expires_at>?').run(timestamp(), hash, timestamp()).changes;
          return changed === 1 ? found : null;
        });
        db.prepare('DELETE FROM restore_tokens WHERE expires_at<=? OR (used_at IS NOT NULL AND token_hash<>?)').run(timestamp(), hash);
        if (!row) return fail(res, 'invalid_restore_token');
        const orders = activeOrders(row.email_norm);
        if (!orders.length) return fail(res, 'license_revoked');
        return send(res, 200, { grants: orders.map(grant) });
      }
      if (req.method === 'POST' && path === '/api/token/refresh') {
        const auth = authenticate(req, res); if (!auth) return;
        return send(res, 200, grant(auth.order));
      }
      if (req.method === 'GET' && path === '/api/entitlements') {
        if (limiter.limited(`ent:${ip}`, 120, 60000)) return fail(res, 'rate_limited');
        const auth = authenticate(req, res); if (!auth) return;
        return send(res, 200, { entitlements: [auth.order.product], expiresAt: new Date(auth.claims.exp * 1000).toISOString() });
      }
      return fail(res, 'not_found');
    } catch (error) {
      if (error.code === 'bad_request') return fail(res, 'bad_request', /^Invalid (?:[A-Za-z]+|banner\.endsAt|prices\.(?:pack|portfolio)|promo\.(?:enabled|label|priceCents|products|startsAt|endsAt))$/.test(error.message) ? error.message : undefined);
      const safePath = /^\/api\/(?:checkout\/(?:intent|complete)|webhooks\/stripe|restore\/(?:request|confirm)|token\/refresh|entitlements|health|config)$/.test(path) ? path : '/[unknown]';
      console.error('Request failed', req.method, safePath, safeErrorMessage({ message: error?.name || 'Error' }), safeErrorMessage(error));
      return fail(res, 'server_error');
    }
  });
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  server.keepAliveTimeout = 5000;
  return { server, db, limiter, close() {
    admin.close();
    return new Promise(resolve => server.close(async () => {
      await Promise.allSettled([...pendingEmails]);
      db.close();
      resolve();
    }));
  } };
}
