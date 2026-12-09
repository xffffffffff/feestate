# Payments and entitlement API — contract (v2.4, 2026-11-21: receipt description, statement suffix)

> **Superseded once the backend runs `@site-kit/server` 0.4.0** (switch prepared 2026-12-09, see
> `docs/site-kit-migration.md`): the contract is then site-kit's `docs/api/payments-api.md` (v1.1,
> derived from this v2.4). The routes, bodies and Stripe parameters FeeState relies on are
> unchanged and `tests/contract.test.ts` runs them against the kit app with `server/site.config.js`.
> Runtime switches now come as `site.flags` in `/api/config` (`site.flags.portfolioVisible`); the
> frontend still accepts the old top-level `portfolioVisible`.

The static site talks to a small backend for two things: taking a payment (Stripe) and
deciding whether a browser may use a paid tool. This file is the contract between the
frontend (`lib/payments.ts`, `components/Checkout.tsx`, `lib/entitlements.ts`) and the
backend (`server/`). Change it first, then both sides.

v2 replaces license keys with **restore by email**: there is nothing for the buyer to keep.
The browser that pays is unlocked at once; any other browser is unlocked by a one-time link
sent to the purchase email (Resend).

v2.3 (2026-11-19) adds, without breaking v2.2 clients:
- `/api/checkout/intent` also returns `product` and `paymentIntentId`, so the page can check the
  quote it is about to confirm against what the buyer saw, and can store the order **before**
  confirming (see "Retrying safely").
- `/api/checkout/complete` tells "Stripe could not be reached" (`502 upstream_error`, retry) apart
  from "no such order" (`404`), and a `402` carries the PaymentIntent status.
- Access, refunds and disputes are recorded separately. Revoking access is not a refund.

v2.4 (2026-11-21), server only, no change to requests or responses: the PaymentIntent carries a
`description` and a `statement_descriptor_suffix`, so the Stripe receipt names the product and the
card statement names FeeState (see `/api/checkout/intent`).

## Principles

- **Prices live on the server.** The client sends a product id, never an amount.
- **The server decides entitlement.** A browser holds a signed token; every unlock is
  confirmed by `GET /api/entitlements`, which checks the purchase row (paid, not refunded,
  not revoked) — not just the token signature.
- **No accounts, no passwords, no keys.** The purchase email is the only identity. It is
  used for the Stripe receipt, for restore links, and to find an order for support.
- **Card data never touches our server or our own form fields.** Stripe Elements collect it.
- The fee list, documents and portfolio data stay in the browser and are never sent here.

## Conventions

- Base path `/api`, same origin as the site in production (host nginx proxies `/api/` to the
  backend container). JSON in, JSON out, UTF-8.
- Errors: HTTP status + `{ "error": "<code>", "message": "<human text>" }`.
  Codes: `bad_request`, `not_found`, `unknown_product`, `product_unavailable`, `invalid_email`, `payments_disabled`,
  `restore_disabled`, `order_not_found`, `payment_not_complete`, `invalid_restore_token`,
  `license_revoked`, `unauthorized`, `rate_limited`, `sales_paused`, `upstream_error`, `server_error`.
- CORS: only origins listed in `CORS_ORIGINS` (comma separated) get CORS headers; none by default.
- Products: `pack` (Landlord Pack, 3900 usd cents), `portfolio` (Portfolio, 9900 usd cents).
  Since admin-api v1.1 the amounts are runtime settings with an optional time-limited promotion; the
  amount charged is the effective price at intent time (see `docs/admin-api.md`, "Effective price").
  One-time payments. Amounts are configured on the server.
- Products on sale (v2.1): `PRODUCTS_ON_SALE`, a comma-separated list of product ids, default
  `pack`. `portfolio` is not on sale at launch. A product that is known but not on sale cannot be
  bought (`product_unavailable`), and is left out of `/api/config`. Taking a product off sale never
  touches purchases already made: completing an order created while it was on sale, restore,
  token refresh and `/api/entitlements` work for it exactly as before. Ids in `PRODUCTS_ON_SALE`
  that the server does not know are ignored, and logged once at start-up.
- Emails are compared case-insensitively after trimming (`email_norm = lower(trim(email))`).
- Logs never contain an email address, a token, a restore link or a client secret.

## Endpoints

### `GET /api/health`
`200 { "ok": true }`.

### `GET /api/config`
`200 { "paymentsEnabled": true, "restoreEnabled": true, "products": [ { "id": "pack", "name": "Landlord Pack", "amount": 3900, "currency": "usd" }, { "id": "portfolio", "name": "Portfolio", "amount": 9900, "currency": "usd" } ] }`

`products` lists only the products on sale. Also `"paymentMethodConfiguration": "pmc_…" | null` (v2.2): the Stripe
payment method configuration the server uses, from `STRIPE_PAYMENT_METHOD_CONFIGURATION`; the checkout page passes
the same id to Stripe Elements so the methods shown are the ones the PaymentIntent accepts. `paymentsEnabled` is false without a Stripe secret key. `restoreEnabled` is false without a
Resend API key.

`npm run build` also reads this endpoint once (`next.config.ts`), so the static HTML shows the current
price, promotion and site banner. If it cannot be reached, the build falls back to the regular prices in
`lib/site.ts` and no banner. The browser still reads it on each page load, and that answer wins. A price
or banner change therefore reaches visitors at once, and reaches the static HTML at the next build.

### `POST /api/checkout/intent`
Body `{ "product": "pack", "email": "buyer@example.com" }`. The email is required: it is the
only way the buyer can restore the purchase later.

Creates a pending order and a Stripe PaymentIntent (`automatic_payment_methods.enabled = true`,
`receipt_email`, `metadata.order_id`, `metadata.product`; plus `payment_method_configuration` when
`STRIPE_PAYMENT_METHOD_CONFIGURATION` is set, v2.2).

v2.4: also `description` = `"FeeState " + product name` (e.g. `FeeState Landlord Pack`), which the
Stripe receipt shows as the line item, and `statement_descriptor_suffix` = `"FEESTATE"`. Card
statements then read `<shortened descriptor>* FEESTATE` (for example `WINDX* FEESTATE`); the prefix
is the account's shortened descriptor in the Stripe Dashboard (Public details, 2–10 characters), and
Stripe cuts the whole descriptor at 22 characters. Neither field contains the buyer's email or
anything the client sent. Both are set only when the PaymentIntent is created; receipts already
sent do not change.

`200 { "orderId": "ord_…", "paymentIntentId": "pi_…", "product": "pack", "clientSecret": "pi_…_secret_…", "amount": 3900, "currency": "usd" }`

`amount`, `currency` and `product` are the order's own values: the server prices the order at
this moment (effective price, `docs/admin-api.md`) and the order keeps that amount. The page
compares them with the price the buyer saw and agreed to; when any of the three differs it does
**not** confirm the payment, shows the new quote and asks the buyer to agree again. The client
still never sends an amount.

Errors: `400 unknown_product | product_unavailable | invalid_email | bad_request`, `503 payments_disabled`, `429 rate_limited`.
`unknown_product`: the id is not a product. `product_unavailable`: a known product that is not in
`PRODUCTS_ON_SALE`. Both are checked before anything is written or sent to Stripe.

### `POST /api/checkout/complete`
Body `{ "orderId": "ord_…", "paymentIntentId": "pi_…" }`.

The server retrieves the PaymentIntent from Stripe and checks that it belongs to this order
(id, amount, currency, metadata).

- succeeded → `200 { "status": "paid", "product": "pack", "token": "<jwt>", "entitlements": ["pack"], "expiresAt": "<ISO>" }`
- still processing → `202 { "status": "processing" }` (the client polls every 2–3 s, up to ~1 min)
- anything else → `402 { "error": "payment_not_complete", "message": "…", "paymentStatus": "<PaymentIntent status>" }`
  (v2.3). `requires_payment_method` and `canceled` mean nothing was charged on this order;
  `requires_action` / `requires_confirmation` mean the buyer has not finished it.
- unknown order, or a PaymentIntent that is not this order's → `404 order_not_found`
- Stripe could not be reached or answered with an error → `502 upstream_error` (v2.3; before, this
  was reported as `404`). The order may well be paid: the client keeps it and tries again.
- access revoked (refund, dispute, or revoked by the operator) → `403 license_revoked`

Idempotent: calling it again for a paid order returns a fresh token.

### `POST /api/webhooks/stripe`
Stripe-signed (raw body, `STRIPE_WEBHOOK_SECRET`). Source of truth for payment state.
`payment_intent.succeeded` → order paid (idempotent). Anything else → `200`, ignored.

v2.3, recorded separately on the order (columns of the `orders` table; with site-kit, in `@site-kit/server`'s `src/storage.js`):
- `charge.refunded` → `refunded_cents` = the charge's cumulative `amount_refunded` (set, not added,
  so a repeated or out-of-order event cannot double it), `refunded_at` = event time; access revoked
  (`access_revoked_at`, reason `refund`), as before.
- `charge.dispute.created` → `disputed_at`; access revoked (reason `dispute`), as before. A dispute
  is not a refund and adds nothing to `refunded_cents`.
- A refund or dispute that arrives before `payment_intent.succeeded` still blocks access: the later
  success event marks the order paid but does not restore access.

## Retrying safely (v2.3)

One purchase attempt must not turn into two charges.
- The page stores `{ orderId, paymentIntentId }` (`feestate:pending-order:v1`) as soon as
  `/checkout/intent` answers, **before** it asks Stripe to confirm. If it cannot store it, it does
  not confirm.
- While the checkout sheet stays open, a retry for the same product and email reuses the same
  order and PaymentIntent (same `clientSecret`) instead of asking for a new one.
- If the outcome of a confirmation is unknown (network error, page closed), the page asks
  `/checkout/complete` before offering to pay again: `paid` → unlock; `processing` → wait;
  `402` with `requires_payment_method` or `canceled` → nothing was charged, a new attempt is safe;
  `502` → keep the order and check again; never say "you have not been charged" without that answer.
- While a stored order is unresolved, the sheet offers to check it first and keeps the pay
  buttons disabled until the buyer has checked it or chosen to start again.

### `POST /api/restore/request`
Body `{ "email": "buyer@example.com" }`.

**Always** answers `200 { "ok": true }` for a well-formed address, whether or not a purchase
exists under it (no account enumeration; do not vary timing noticeably). If there is at least
one paid, non-revoked purchase for that address, one email is sent through Resend containing
a link of the form `PUBLIC_SITE_URL/unlock/#restore=<restoreToken>`.

- The restore token is random (at least 256 bits), stored only as a hash, valid for 30
  minutes, single use.
- The link carries the token in the URL **fragment** so it never reaches server logs.
- Rate limits: per IP and, separately, per email address (at most 3 emails per address per hour).

Errors: `400 invalid_email | bad_request`, `429 rate_limited`, `503 restore_disabled`.

### `POST /api/restore/confirm`
Body `{ "token": "<restoreToken>" }`.

`200 { "grants": [ { "product": "pack", "token": "<jwt>", "entitlements": ["pack"], "expiresAt": "…" }, … ] }`
— one grant per paid, non-revoked purchase under that email. The restore token is consumed.

Errors: `404 invalid_restore_token` (unknown, expired or already used), `403 license_revoked`
(the token was fine but nothing under that email is active any more), `429 rate_limited`.

### `POST /api/token/refresh`
Header `Authorization: Bearer <token>` (still valid). Returns a new token for the same purchase:
`200 { "token": "<jwt>", "entitlements": ["pack"], "product": "pack", "expiresAt": "…" }`.
`401 unauthorized` for a bad or expired token, `403 license_revoked`.

### `GET /api/entitlements`
Header `Authorization: Bearer <token>`.

`200 { "entitlements": ["pack"], "expiresAt": "…" }` when the token verifies **and** the
purchase is still good in the database (paid and `access_revoked_at` empty; v2.3). Otherwise `401 unauthorized` or `403 license_revoked`.

## Token

HS256 JWT signed with `LICENSE_SIGNING_SECRET`. Claims: `sub` (purchase/license id), `ent`
(array of product ids), `iat`, `exp` (`TOKEN_TTL_DAYS`, default 90). The client calls
`/api/token/refresh` when less than 30 days remain. A browser left unused past expiry
restores by email.

## What the browser stores

`localStorage["feestate:licenses:v3"] = { "pack": { "token": "<jwt>", "expiresAt": "…", "verifiedAt": "…" }, … }`

If the backend cannot be reached, a previously verified entitlement keeps working for 7 days
(offline grace). A `401` or `403` from the backend removes it at once.

## Email (Resend)

One transactional message, sent only on a restore request that matches a purchase:
subject "Your FeeState access link", plain text plus simple HTML, the link, a line that it
expires in 30 minutes and can be used once, and a line that it can be ignored if the reader
did not ask for it. No tracking pixels, no marketing. Server env: `RESEND_API_KEY`,
`MAIL_FROM` (a verified sender, e.g. `FeeState <access@feestate.com>`), `PUBLIC_SITE_URL`.

## What this does and does not protect

Server-side checks make access per-buyer, revocable on refund or dispute, and impossible to obtain
without paying. The paid tools themselves still run in the browser, so someone who edits the
page's JavaScript can still reach them. A buyer who mistypes their email at checkout cannot
restore on another device; support can find the order by Stripe's payment reference.
