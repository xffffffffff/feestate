# Admin console and runtime settings — contract (v1.2, 2026-11-19: banner end, refunds apart from revokes, new events)

The admin console is a static page at `/admin/` (same site, `noindex`) that talks to the backend
under `/api/admin/`. This document is the contract between the page (Claude) and the backend
(Codex). Change it here first. Payments endpoints stay in `docs/payments-api.md`.

## Access: Cloudflare Access only

- Cloudflare Access protects `/admin*` and `/api/admin/*` (Zero Trust application, owner's email
  only). The site has no other login.
- The backend does not trust the network: every `/api/admin/*` request must carry the
  `Cf-Access-Jwt-Assertion` header, verified on the server:
  - RS256 signature against the team's keys at `https://<CF_ACCESS_TEAM_DOMAIN>/cdn-cgi/access/certs`
    (cached, refreshed when a `kid` is unknown, at most once a minute);
  - `aud` contains `CF_ACCESS_AUD`; `iss` is `https://<CF_ACCESS_TEAM_DOMAIN>`; `exp`/`nbf` valid
    with 60 s leeway;
  - if `ADMIN_EMAILS` (comma separated) is set, the token's `email` must be in it.
- Missing or invalid token → `401 { error: "unauthorized" }`. Admin is disabled entirely
  (`404 not_found` on every `/api/admin/*`) when `CF_ACCESS_TEAM_DOMAIN` or `CF_ACCESS_AUD` is unset.
- Every write is logged (action, admin email, time; never secrets or customer emails).
- Tests inject a verifier; there is no bypass switch in production code paths.

## Runtime settings

Stored in the database (table `settings`, one JSON value per key). On first start they are seeded
from the environment; after that the database is the source of truth.

| Key | Type | Seeded from | Meaning |
|---|---|---|---|
| `salesEnabled` | boolean | `true` | Master switch for new checkouts. Off: `/api/checkout/intent` → `503 sales_paused`. Completing an order already paid, webhooks, restore and entitlements keep working. |
| `restoreEnabled` | boolean | `true` | Off: `/api/restore/request` → `503 restore_disabled` (same as no Resend key). |
| `productsOnSale` | string[] | `PRODUCTS_ON_SALE` (default `pack`) | Replaces the env list at runtime. Same rules as payments contract v2.1. |
| `portfolioVisible` | boolean | `false` | Show the Portfolio product on the site (menu link, product page tool, checkout plan). The page decides from `/api/config`. Selling also needs `portfolio` in `productsOnSale`; the console sets both together. |
| `banner` | `{ enabled: boolean, text: string (≤ 280 chars, plain text), tone: "info" \| "warn", linkUrl: string \| null, linkLabel: string \| null (≤ 60 chars), endsAt: string \| null }` | disabled | Site-wide notice shown at the top of every public page. `linkUrl` must be `https://…` or a same-site path starting with a single `/`; anything else → `400 bad_request`. The page also drops any other link. `endsAt` (v1.2): optional ISO 8601 instant (UTC); from then on `/api/config` reports the banner as disabled, and the page hides it at that instant too. A PUT without `endsAt` (a v1.1 console) is accepted and stored as `null`; a stored banner without it reads as `null`. When `enabled` and `endsAt` is set, it must be in the future. |
| `links` | `{ waitlist: string \| null, alerts: string \| null, feedback: string \| null }` | `NEXT_PUBLIC_WAITLIST_URL` etc. if present | External form links. `https://` only, ≤ 500 chars. |
| `prices` | `{ pack: number, portfolio: number }` (US cents) | `PRICE_PACK_CENTS` (3900), `PRICE_PORTFOLIO_CENTS` (9900) | Regular price of each product. Integers, 50 to 100000 (Stripe's USD minimum is 50 cents). Replaces the env prices at runtime. |
| `promo` | `{ enabled: boolean, label: string (≤ 40 chars, plain text), priceCents: number, products: string[], startsAt: string \| null, endsAt: string \| null }` | disabled | A time-limited price. `startsAt`/`endsAt` are ISO 8601 instants (UTC). Validation when `enabled`: `endsAt` required and later than `startsAt` (or now, when `startsAt` is null); `priceCents` 50 to 100000; `products` non-empty, known ids; `priceCents` lower than the regular price of every listed product. |

**Effective price** (the only amount the server ever charges): for a product, if `promo.enabled`
and the product is in `promo.products` and `startsAt ≤ now < endsAt` (a null `startsAt` counts as
already started), the price is `min(promo.priceCents, prices[product])`; otherwise `prices[product]`.
It is computed on every request, so a promotion starts and ends on its own without anyone acting.
`/api/checkout/intent` creates the PaymentIntent and the order with the effective price at that
moment; an order keeps the amount it was created with even if the promotion ends before payment.

### `GET /api/config` (public, extends payments contract v2.1)

```
200 {
  "paymentsEnabled": bool,        // Stripe key present AND salesEnabled
  "restoreEnabled": bool,         // Resend key present AND restoreEnabled
  "products": [                   // on sale only (productsOnSale ∩ known)
    {
      "id": "pack", "name": "Landlord Pack", "currency": "usd",
      "amount": 1990,              // effective price now (what checkout will charge)
      "regularAmount": 3900,       // prices[product]
      "promo": { "label": "Launch offer", "endsAt": "2027-01-01T06:00:00Z" } | null   // only while it applies to this product
    }
  ],
  "site": {
    "portfolioVisible": bool,
    "banner": { "enabled": bool, "text": "...", "tone": "info", "linkUrl": null, "linkLabel": null },
    "links": { "waitlist": null, "alerts": null, "feedback": null }
  }
}
```
`Cache-Control: public, max-age=N`, where N is 60, or the whole seconds left until the next known
change if that is sooner (a promotion's `startsAt`/`endsAt`, the banner's `endsAt`), at least 1
(v1.2). The banner in this answer already honours `endsAt`. The site treats a failed request as:
nothing extra shown (no banner, no links, Portfolio hidden), payments as before; it asks again
when the tab is shown again, at a known change time, and at most every 60 s while open (v1.2).

## Admin endpoints (all require Access)

Errors as in the payments contract: `{ error, message }`. Writes take and return JSON.

### `GET /api/admin/me`
`200 { "email": "owner@example.com" }`

### `GET /api/admin/settings` · `PUT /api/admin/settings`
GET returns all settings above plus `{ "stripeConfigured": bool, "resendConfigured": bool,
"gaConfigured": bool, "monitorAlertsTo": string | null }`. PUT takes a partial object of the
writable keys and returns the full GET shape. Validation errors → `400 bad_request` with a message
naming the field.

### `GET /api/admin/sales?from=YYYY-MM-DD&to=YYYY-MM-DD`
Dates are UTC, inclusive, default last 30 days, at most 400 days.
Before v1.2 an operator revoke counted as a refund of the full price. v1.2 counts only refunds Stripe
reported (`charge.refunded`). Orders revoked or refunded before v1.2 carry `revokeReason: "legacy"`
and no refund amount: check them in the Stripe dashboard.
```
200 {
  "range": { "from": "...", "to": "..." },
  "totals": {
    "paidOrders": n, "grossCents": n,          // every order paid in the range (by paid_at), including ones refunded or revoked later
    "refundedOrders": n, "refundedCents": n,   // v1.2: orders whose refund was recorded in the range (by refunded_at), and the amount Stripe reports refunded
    "netCents": n,                             // v1.2: grossCents − refundedCents of the same range (can be negative); not Stripe's payout, no fees
    "revokedOrders": n,                        // v1.2: access revoked in the range, any reason (operator, refund, dispute)
    "disputedOrders": n                        // v1.2: disputes opened in the range; adds nothing to refundedCents
  },
  "byProduct": [ { "product": "pack", "paidOrders": n, "grossCents": n } ],
  "byDay": [ { "date": "YYYY-MM-DD", "paidOrders": n, "grossCents": n } ],   // every day in range, zeros included
  "allTime": { "paidOrders": n, "paidOrdersLast12Months": n }               // operating figures only; not a tax threshold (v1.2)
}
```

### `GET /api/admin/orders?status=&product=&q=&cursor=&limit=`
`status` ∈ `pending|paid|failed` (payment state of the order) or, v1.2, `revoked` (access revoked),
`refunded` (a refund recorded), `disputed` (a dispute recorded). `q` = exact email
(normalised) or order id. `limit` ≤ 100, default 50. Newest first.
```
200 { "orders": [ { "id", "product", "email", "status", "amountCents", "currency", "createdAt", "paidAt",
                    "accessRevokedAt", "revokeReason", "refundedCents", "refundedAt", "disputedAt" } ], "nextCursor": string | null }
```
`status` is the payment state only (`pending|paid|failed`); v1.2 no longer writes `refunded` there.
`revokeReason` ∈ `admin|refund|dispute|legacy|null`.
Emails are returned in full (the admin needs them to answer support mail); never logged.

### `POST /api/admin/orders/:id/revoke`
Same effect as `cli.js revoke`: the access of a paid order ends (`accessRevokedAt` set, reason
`admin`). Its payment state and refund figures do not change: it does **not** refund money in Stripe
(that is done in the Stripe dashboard, and the refund webhook then records it).
`200 { "order": {...} }`, `404 order_not_found`, `409 bad_request` if not paid or already revoked.

### `GET /api/admin/traffic?range=7d|28d|90d`
Read from the Google Analytics 4 Data API with a service account (server env
`GA4_PROPERTY_ID`, `GA4_CREDENTIALS_FILE` path to the service-account JSON, read-only "Viewer"
on the property). Cached 10 minutes per range.
```
200 {
  "configured": true,
  "range": "28d",
  "totals": { "pageViews": n, "sessions": n, "users": n },
  "byDay": [ { "date": "YYYY-MM-DD", "pageViews": n, "sessions": n } ],
  "topPages": [ { "path": "/il/", "pageViews": n } ],                       // top 20
  "sources": [ { "source": "google", "medium": "organic", "sessions": n } ], // top 20, sessionSource / sessionMedium
  "events": [ { "name": "check_started", "count": n } ]                     // the site's own event names only (list below)
}
```
The site's events (v1.2), names only, no parameters:
`checker_first_input` (first answer or fee typed in the checker; v1.2), `check_started` (fee step
entered), `report_generated`, `report_copied`, `report_printed`, `listing_checked`, `draft_printed`,
`checkout_started` (checkout sheet opened), `checkout_payable` (sheet ready to take a payment; v1.2),
`purchase_completed` (unlocked in the sheet). Purchases are counted from paid orders in
`/api/admin/sales`, not from events: a payment finished on the restore page sends no event.

Not configured → `200 { "configured": false }`. GA error → `502 upstream_error` (message without
credentials).

### Law change monitor

Sources are defined in the backend (`server/src/monitor-sources.js`), each `{ id, label, url,
kind: "html" | "pdf" }`. Initial list:

| id | label | url |
|---|---|---|
| `il-705-35` | 765 ILCS 705/35 (rental fee section) | ILGA document page for 765 ILCS 705/35 |
| `il-752-20` | 765 ILCS 752/20 (Safer Homes summary on page 1) | ILGA document page |
| `il-752-30` | 765 ILCS 752/30 (remedy) | ILGA document page |
| `idhr-summary-page` | IDHR page for the Summary of Rights for Safer Homes (html; the PDF's file name carries a version, so the page is watched) | IDHR resource page |
| `chicago-5-12` | Chicago RLTO, ch. 5-12 | American Legal Publishing page |
| `cook-rtlo` | Cook County RTLO (County PDF) | County publication URL |

Behaviour:
- A check fetches each source (30 s timeout, polite User-Agent naming the site, no cookies),
  extracts text (HTML: strip tags and scripts, decode entities; PDF: hash the bytes, no text
  extraction required in v1), normalises whitespace, and hashes it.
- First successful check stores a baseline. A different hash later creates a **change event**
  with a line diff (unified, ≤ 200 lines, ≤ 20 KB) for HTML sources, and the size/hash for PDFs.
- Fetch failures are recorded per source (`lastError`, `lastErrorAt`) and are not change events;
  three failures in a row are flagged.
- Runs once a day (in process, at `MONITOR_HOUR_UTC`, default 14) and on demand.
- New change events are emailed through Resend to `MONITOR_ALERT_EMAIL` when set (subject and
  source label only, plus a link to `/admin/#monitor`; no diff in the email).

Endpoints:
- `GET /api/admin/monitor` → `200 { "sources": [ { "id", "label", "url", "kind", "lastCheckedAt", "lastChangedAt", "lastError", "failures", "openEvents" } ], "events": [ { "id", "sourceId", "detectedAt", "status": "new" | "reviewed", "note", "reviewedAt" } ] }` (events newest first, last 100)
- `GET /api/admin/monitor/events/:id` → event plus `{ "diff": string | null, "oldHash", "newHash" }`
- `POST /api/admin/monitor/check` → runs a check now (one at a time; `409 busy` if running) and returns the GET shape.
- `POST /api/admin/monitor/events/:id/review` body `{ "note": string ≤ 1000 }` → marks reviewed.

A change event means "the page changed", not "the law changed": navigation, dates or formatting can
change a page. The console says so.

## What the site page does with this

- Public pages read `/api/config` once per page load (shared, cached in memory) for the banner,
  the form links, Portfolio visibility and the products on sale.
- `/admin/` is excluded from the sitemap and robots, carries `noindex`, and loads nothing until the
  first `/api/admin/me` succeeds.
