# Admin console and runtime settings — contract (v1.10, 2026-12-04: the `chicago-late-fee` and `cook-deposit` questions target the new late fee calculator and Cook County deposit pages; v1.9, 2026-11-28: the `renters-insurance` question targets the new page; v1.8, 2026-11-26: AI citations can reach OpenAI through a compatible relay (`AI_CITATIONS_OPENAI_BASE_URL`), official sources are never pages to win, three questions target new pages (`pet-fee`, `move-in-fee`, `utility-fee`); v1.7, 2026-11-26: AI citations (58 questions), owner-added competitor pages; v1.6, 2026-11-23: Bing keyword research fixed (`country=us`, dates, last 4 weeks, failure log); v1.5, 2026-11-20: IndexNow; v1.4, 2026-11-20: Google index status; v1.3, 2026-11-20: search data, competitor pages and page ideas; v1.2, 2026-11-19: banner end, refunds apart from revokes, new events)

> **Superseded once the backend runs `@site-kit/server` 0.4.0** (switch prepared 2026-12-09, see
> `docs/site-kit-migration.md`). The contract is then site-kit's `docs/api/admin-api.md` (v1.3,
> derived from this v1.10), and the console is `@site-kit/admin`'s `AdminApp` (`app/admin/`).
> FeeState's own parts live in `server/site.config.js` (products, links, flags, events, monitor
> sources, competitor pages, AI questions, `admin` console block) and `lib/admin/` (`console.ts`,
> which must match that `admin` block; `vocabulary.ts`; `inventory.ts`). Kept here as the record
> of what the FeeState backend did before. Known differences: `docs/site-kit-migration.md`.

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
"gaConfigured": bool, "gscConfigured": bool, "bingConfigured": bool, "indexNowConfigured": bool, "monitorAlertsTo": string | null }`
(`gscConfigured`, `bingConfigured`: v1.3, see "Search data and page ideas"; `indexNowConfigured`: v1.5, see "IndexNow"). PUT takes a partial object of the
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
  "events": [ { "name": "check_started", "count": n } ],                    // the site's own event names only (list below)
  "landingPages": [ { "path": "/il/hb-3564/", "source": "chatgpt.com", "medium": "referral",
                      "sessions": n, "checks": n, "checkouts": n, "purchases": n } ]  // v1.3, top 200 by sessions
}
```
`landingPages` (v1.3): one row per landing page × `sessionSource` × `sessionMedium`. Two GA4 reports
merged on those three dimensions: `landingPage, sessionSource, sessionMedium → sessions`, and the same
dimensions plus `eventName` → `eventCount`, filtered to `check_started` (→ `checks`),
`checkout_started` (→ `checkouts`) and `purchase_completed` (→ `purchases`). A row with events but no
sessions keeps `sessions: 0`. GA4's `(not set)` landing page is passed through as is. These are GA4
counts: purchases here undercount real orders (EEA visitors without cookies, blockers, the restore
page), so they show direction only; money is read from `/api/admin/sales`.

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
kind: "html" | "pdf" | "json" }`. JSON sources can also set `list` (the top-level key of the
record array), `fields` (the record fields to keep), and `sortBy` (the field to sort on).
When `list` is omitted, `fields` and `sortBy` apply to the top-level array. These options
are internal to the monitor.

| id | label | url |
|---|---|---|
| `il-705-35` | 765 ILCS 705/35 (rental fee section) | ILGA document page for 765 ILCS 705/35 |
| `il-752-20` | 765 ILCS 752/20 (Safer Homes summary on page 1) | ILGA document page |
| `il-752-30` | 765 ILCS 752/30 (remedy) | ILGA document page |
| `idhr-summary-page` | IDHR page for the Summary of Rights for Safer Homes (html; the PDF's file name carries a version, so the page is watched) | IDHR resource page |
| `chicago-elms-5-12` | Chicago City Council: Chapter 5-12 (RLTO) ordinances (eLMS) | [City Clerk eLMS matters query](https://api.chicityclerkelms.chicago.gov/matter?search=%225-12%22&top=100) |
| `cook-rtlo-guidance` | Cook County RTLO guidance and FAQs | [County RTLO page](https://www.cookcountyil.gov/rtlo) |
| `cook-legistar-rtlo` | Cook County Board: RTLO ordinances and amendments (Legistar) | [Legistar matters query](https://webapi.legistar.com/v1/cook-county/matters?$filter=(MatterTypeName%20eq%20%27Ordinance%27%20or%20MatterTypeName%20eq%20%27Ordinance%20Amendment%27)%20and%20(substringof(%27Residential%20Tenant%27,MatterTitle)%20or%20substringof(%2742-10%27,MatterTitle)%20or%20substringof(%2742-11%27,MatterTitle))&$select=MatterId,MatterFile,MatterTypeName,MatterName,MatterStatusName,MatterIntroDate,MatterAgendaDate,MatterPassedDate&$orderby=MatterId) |

The Chicago eLMS query tracks the legislative record of ordinances whose text matches "5-12".
The monitor cannot check the ordinance text itself because American Legal and chicago.gov return HTTP 403
to automated requests. A new match or a change in status triggers an alert about the legislative
record, and enactment requires separate confirmation.

The Cook County guidance source tracks the visible wording of the county’s guidance. An amendment can
precede a guidance update. Replacing a linked document while keeping its link text also leaves
the HTML hash unchanged. The retired `cook-rtlo` URL identified the January 25, 2021 substitute
draft for file 20-3562. The guidance page gets its own baseline on its first successful check.

The Legistar query lists only `Ordinance` and `Ordinance Amendment` matters whose `MatterTitle`
contains “Residential Tenant”, “42-10”, or “42-11”. It can pick up unrelated Chapter 42
ordinances and miss RTLO amendments that use other wording. New matches and status changes
both trigger alerts about the legislative record, so verify enactment before treating an alert
as a change in law.

Behaviour:
- A check fetches each source with a 30 s timeout, a User-Agent naming the site, and no cookies.
  For HTML it hashes the extracted text after stripping markup and scripts, decoding entities,
  and normalising whitespace. For PDFs it hashes the response bytes.
- Only `UNABLE_TO_VERIFY_LEAF_SIGNATURE` and `UNABLE_TO_GET_ISSUER_CERT_LOCALLY` trigger
  chain completion. A separate TLS connection reads the peer certificate and closes before
  sending any HTTP. The monitor can fetch up to two intermediate certificates from HTTP or
  HTTPS CA Issuers URIs in the certificates' Authority Information Access (AIA) extensions.
  Each download has a 10 s timeout and a 64 KB limit and must contain a DER or PEM certificate.
- Each intermediate must be a currently valid, non-self-signed CA. The monitor checks the
  issuer relationship and the signature at each link, up to a root in Node's default trust
  store. All HTTPS content requests verify the certificate chain and hostname. The retry adds
  only the verified intermediates to its own CA list and follows up to five HTTPS redirects.
  After a successful TLS retry, the monitor caches the intermediates in memory by fingerprint.
  It reuses each cached intermediate only for hostnames that needed it. Other sources continue
  to use the regular fetch path.
- For JSON the monitor decodes UTF-8 and parses the response. If configured, it selects the
  `list` array, sorts records by the string value of `sortBy` in ascending order, and keeps
  the requested `fields` in the configured order, filling missing fields with `null`.
  It stores, hashes, and diffs the result of `JSON.stringify(value, null, 2)`. Without projection
  options, `value` is the full parsed response. Formatting whitespace is ignored. Reordering
  keys can trigger an event if it changes the serialized text.
- Invalid UTF-8 in JSON, malformed JSON, a missing or non-array `list`, or a
  top-level `meta.count` greater than the number of records in the selected list gives
  `Invalid response`.
- First successful check stores a baseline. A different hash later creates a **change event**
  with a line diff (unified, ≤ 200 lines, ≤ 20 KB) for HTML and JSON sources, and the size/hash for PDFs.
- Fetch failures preserve the last successful baseline, skip change events, and increment the
  consecutive failure count. Both `lastError` and the server log report
  `HTTP <status>` for an unsuccessful HTTP response, `Timed out` for the 30 s deadline,
  `TLS error: <CODE>` for TLS errors, `TLS error: <CODE> (chain completion failed)` if a
  repair fails, `Network error: <CODE>` for network errors, `Invalid response` for content errors,
  and `Fetch failed` for other failures. Codes must match `^[A-Z][A-Z0-9_]{1,63}$`.
  The admin console shows **Failing** from the third consecutive failure.
  When `MONITOR_ALERT_EMAIL` is set, the monitor emails on the third failure and every seven
  further consecutive failures (10, 17, 24, …). The email contains the source label, failure
  count, and admin link. A successful check resets the count to zero.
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

## Search data and page ideas (v1.3)

The console's **Page ideas** section suggests pages to add or improve. The backend only collects
data; the console scores it in the browser against the site's own page list and rules data
(`lib/seo/`). No idea is generated by an AI model and nothing is published or edited
automatically: the owner decides, and a chosen idea goes through the normal content process.
(The **AI citations** section, v1.7 below, does call AI engines, but only to record which pages
their answers cite; nothing they write reaches the site.)
No visitor data beyond what GA4 already collects is added.

Each source is independent. A source that is not configured answers `configured: false`; a source
that fails answers `configured: true, error: "upstream_error"` inside an otherwise normal `200`
(messages never carry credentials or API keys).

### Configuration (server env)

| Variable | Meaning |
|---|---|
| `GSC_SITE_URL` | Search Console property, `sc-domain:feestate.com` (domain property) or `https://feestate.com/` (URL-prefix property). Uses the same Google service account JSON as GA4 (`GA4_CREDENTIALS_FILE`); the account is added as a user of the property in Search Console. `gscConfigured` = both set. |
| `BING_WEBMASTER_API_KEY` | Bing Webmaster Tools API key (Settings → API access). Never logged, never returned. |
| `BING_SITE_URL` | The site as verified in Bing, `https://feestate.com/`. `bingConfigured` = both Bing variables set. |

One Google token carries both scopes (`analytics.readonly`, `webmasters.readonly`).

Storage: three tables (`keyword_stats`, `competitor_pages`, `idea_decisions`) are created with
`CREATE TABLE IF NOT EXISTS` on every start, without changing the database version (`user_version`
stays 3), so a rollback by `deploy/update.sh` to the previous API keeps working on the same volume.

### `GET /api/admin/search?range=28d|90d`
Default `28d`; anything else → `400 bad_request`. Cached 6 hours per range.
```
200 {
  "range": "28d",
  "fetchedAt": "ISO",
  "google": {
    "configured": true,
    "dataThrough": "YYYY-MM-DD",            // last day included
    "rows": [ { "query": "illinois application fee cap", "page": "/il/application-fee/",
                "clicks": n, "impressions": n, "ctr": 0.031, "position": 7.4 } ],
    "previous": [ { "query": "…", "clicks": n, "impressions": n, "position": 9.1 } ]
  },
  "bing": {
    "configured": true,
    "dataThrough": "YYYY-MM-DD" | null,
    "rows": [ { "query": "…", "clicks": n, "impressions": n, "position": 6.2 | null } ]
  }
}
```
- Google: Search Analytics `query` with `dataState: "final"`. `dataThrough` = today (UTC) − 3 days;
  the range is the N days ending there. `rows` use dimensions `query,page`, `rowLimit` 5000, sorted by
  impressions; `page` is the URL path only (origin removed). `previous` is the N days just before,
  dimension `query` only. `ctr` is 0–1, `position` the average position as Google reports it.
  Queries Google anonymises are not returned at all; say so in the console.
- Bing: `GetQueryStats` (JSON endpoint, weekly rows). Rows whose week starts on or after the range
  start are summed per query; `position` is the impression-weighted mean of `AvgImpressionPosition`,
  ignoring missing or negative values (`null` when none). Bing has no page dimension here.
  `dataThrough` = the latest week's date, or `null` when Bing returns no weeks (then `rows: []`).
- Not configured: `"google": { "configured": false }` (likewise `bing`).

**Google searches tab (console only, 2026-11-24; no API change).** The console lists every row of
`google.rows` (a search and the page Google showed), most impressions first, with clicks, CTR and
position as Google reports them, where the search went in the ideas (left out as brand or unrelated,
no subject matched, an idea, already answered, or a subject that has its own page), and a verdict on
the shown page, by fixed rules in `lib/seo/ideas.ts` (`searchVerdict`): another state or left out →
no verdict; subject without its own page → needs a page; its own page not among the pages Google
showed → link to it; fewer than 10 impressions → not judged; position ≤ 10.5 with CTR under half of
`expectedCtr` → rewrite title and description; position ≤ 10.5 otherwise → no change; ≤ 20.5 →
strengthen the page; further back → check the page answers it. The Markdown export lists the rows
that ask for a change.

### `POST /api/admin/keywords`
Bing Webmaster keyword research (United States: `country=us`, `language=en-US`) for seed terms chosen
by the console.
Body `{ "keywords": string[] }`: 1–50 items; each is trimmed, lower-cased and must match
`^[a-z0-9][a-z0-9 .'/§-]{1,79}$`; duplicates are dropped. Otherwise `400 bad_request`.
```
200 {
  "configured": true,
  "results": [ { "keyword": "illinois pet fee", "impressions": n | null, "weeks": n,
                 "related": [ { "keyword": "…", "impressions": n } ],
                 "fetchedAt": "ISO" | null, "pending": false, "error": null | "upstream_error" } ]
}
```
- Each keyword is cached for 7 days (only the keyword and Bing's numbers are stored).
- At most 20 uncached keywords are fetched per request, one Bing call at a time, at least 300 ms
  apart, and no new keyword is started once 15 s have passed since the request began (the API sits
  behind nginx with a 30 s read timeout). The rest come back with `"pending": true,
  "impressions": null` and the console asks again.
- Bing methods (JSON endpoint, GET, parameters in the query string). Microsoft's reference gives only
  the signatures; the formats below were checked against the live API from the server on 2026-11-23.
  - `country` is lower case: `us`. Bing answers `US` with `400 {"ErrorCode":8,"Message":"… (Parameter
    'country')"}`; before v1.6 every keyword failed this way and showed as `upstream_error`.
  - `GetKeywordStats(q, country, language)` gives the weekly history, about six months of rows
    (`Date` is a WCF date, `/Date(ms)/`). Only the latest 4 weeks are used: `impressions` = the sum of
    their `Impressions` (not `BroadImpressions`); `weeks` = how many weeks were summed (0–4).
  - `GetRelatedKeywords(q, country, language, startDate, endDate)` gives `related` (at most 20) over
    those weeks (`startDate` = the first of them, `endDate` = the last + 6 days, not after today), or
    the 28 days ending today when there is no history. Both dates are written `YYYY-MM-DDT00:00:00`;
    `2026-10-27T00:00:00` to `2026-11-23T00:00:00` answered `200`. A range longer than about four
    weeks has not been tried, which is why only 4 weeks are used.
  - `{"d": null}` or `{"d": []}` is an answer with no data, not an error: `impressions: 0`, `weeks: 0`
    or `related: []`, cached like any result. (Not seen yet for a rare term; handled either way.)
- A keyword that fails (HTTP error, network error, unexpected shape) → `error: "upstream_error"`, not
  cached, and one log line: `bing keyword failed <method> <HTTP status | network | shape> <Bing
  ErrorCode or -> <Bing Message, at most 200 characters, with the API key removed>`. The key and the
  request URL are never logged.
- Not configured → `200 { "configured": false }`.
- The console shows the source as failing (warning, with how many keywords failed) whenever a result
  carries `error`, and as still loading while any is `pending`; "ok" only when every keyword answered.

### Competitor pages
A fixed list in the backend (`server/src/competitor-sources.js`, `{ id, label, url }`): public pages
that explain the same law. The backend reads each page's outline, not its text:
- At most once every 7 days per page (checked about a minute after the API starts, then daily, in
  process), and on demand. Pages are read in parallel, each within 20 s in total (robots.txt,
  redirects and body), so a check answers inside the 30 s proxy timeout.
- Before fetching, it reads the host's `robots.txt` (once per check run per host); a path disallowed
  for `*` or for the backend's user-agent token is skipped with `error: "robots_disallowed"`.
- Fetch: User-Agent naming the site, no cookies, 30 s timeout, at most 3 redirects, at most 2 MB,
  HTML only (`error: "not_html"` otherwise).
- Kept: `title`; `h1`–`h3` headings (whitespace collapsed, ≤ 200 chars each, ≤ 200 per page);
  `questions` = headings and `<summary>` texts ending in "?", plus `name` of `Question` items in
  FAQPage JSON-LD (≤ 100). The page body is not stored.
- Errors keep the last good outline and set `error` (`"upstream_error"`, `"robots_disallowed"`,
  `"not_html"`, `"too_large"`).

Endpoints:
- `GET /api/admin/competitors` → `200 { "sources": [ { "id", "label", "url", "fetchedAt": "ISO" | null,
  "error": string | null, "title": string | null, "headings": [ { "level": 1 | 2 | 3, "text" } ],
  "questions": [ string ] } ] }`
- `POST /api/admin/competitors/check` → fetches every source now (one run at a time; `409 busy`
  while running) and returns the GET shape. Logged as a write.

### Idea decisions
The console derives ideas and gives each a stable key (e.g. `fee:pet-fee`, `local:evanston`,
`faq:/il/application-fee/:a1b2c3d4`). The backend only stores the owner's decision per key.
- `GET /api/admin/ideas` → `200 { "decisions": [ { "key", "status", "note", "updatedAt" } ] }`
  (all, newest first, at most 2000).
- `PUT /api/admin/ideas/:key` (key URL-encoded) body `{ "status": "planned" | "later" | "rejected" | "done",
  "note": string ≤ 1000 (optional, default "") }` → `200 { "decision": { … } }`. The decoded key must
  match `^[a-z0-9:/_.-]{1,160}$`; otherwise, or for a bad status or note, `400 bad_request`. Upserts;
  logged as a write (key and status only, not the note).

### Google index status (v1.4)
Search Console's URL Inspection API, for the site's own pages: whether Google has indexed each one.
Uses the same service account and `GSC_SITE_URL` as `/api/admin/search`, plus `PUBLIC_SITE_URL`
(the site origin, already set for mail links).

`POST /api/admin/inspect` body `{ "paths": string[] }`: 1–60 site paths, each matching
`^/[A-Za-z0-9/_.~-]{0,199}$`; duplicates dropped. Otherwise `400 bad_request`. The inspected URL is
`PUBLIC_SITE_URL` + path; the console never sends a full URL.
```
200 {
  "configured": true,
  "results": [ { "path": "/il/hb-3564/",
                 "verdict": "PASS" | "PARTIAL" | "FAIL" | "NEUTRAL" | "VERDICT_UNSPECIFIED" | null,
                 "coverageState": "Submitted and indexed" | string | null,
                 "indexingState": string | null, "robotsTxtState": string | null,
                 "pageFetchState": string | null, "lastCrawlTime": "ISO" | null,
                 "googleCanonical": string | null, "userCanonical": string | null,
                 "inspectedAt": "ISO" | null, "pending": false, "error": null | "upstream_error" } ]
}
```
- Google: `POST https://searchconsole.googleapis.com/v1/urlInspection/index:inspect` with
  `{ inspectionUrl, siteUrl: GSC_SITE_URL, languageCode: "en-US" }`; the fields above are copied from
  `inspectionResult.indexStatusResult` (missing → `null`).
- Each path is cached for 24 hours (the path and Google's fields only). Errors are not cached.
- Google allows 2,000 inspections a day and 600 a minute per property; the site has about 30 pages.
- At most 4 inspections run at once; none is started once 15 s have passed since the request began,
  and calls in flight are abandoned at 25 s (nginx's read timeout is 30 s). Paths not reached come
  back with `"pending": true` and the console asks again.
- Not configured (`gscConfigured` false) → `200 { "configured": false }`.

The console turns a verdict other than `PASS` into an "improve" idea (not indexed, with Google's
coverage state and last crawl), and a Google canonical that differs from the page's own into another.

## IndexNow (v1.5)

Tells search engines that take IndexNow (Bing, and through it Copilot and ChatGPT search; also
Yandex, Seznam, Naver and others; not Google) which pages are new or changed, so they are crawled
sooner. Google is reached through the sitemap only.

- **Key.** `INDEXNOW_KEY` (8–128 characters, `[A-Za-z0-9-]`). The site serves it as a public file,
  `/<key>.txt` containing the key and nothing else (`public/<key>.txt`; the key is not a secret,
  it proves the site is ours). Compose passes the repository's key by default, so the two match.
  No key → `configured: false` and nothing runs.
- **What is due.** The backend reads `PUBLIC_SITE_URL` + `/sitemap.xml` (30 s timeout, at most 5 MB)
  and takes each `<url>`'s `<loc>` and optional `<lastmod>`, keeping only URLs on the site's own
  host. A URL is due if it has never been submitted, or its `lastmod` differs from the one recorded
  at its last successful submission. The site keeps each page's `lastmod` (the page's `updated`
  date) current, which is what makes a changed page due again.
- **Key check.** Before submitting, the backend fetches `PUBLIC_SITE_URL` + `/<key>.txt` and requires
  `200` with the body (trimmed) equal to the key; otherwise the run ends as `error`
  `key_unreachable` and nothing is sent.
- **Submit.** All due URLs in one `POST https://api.indexnow.org/indexnow`, `Content-Type:
  application/json; charset=utf-8`, body `{ "host", "key", "keyLocation", "urlList" }` (at most
  10,000; the site has about 30). `200` or `202` → each URL is recorded as submitted with its
  `lastmod`. Any other answer → the run is `error` with `bad_request` (400), `key_invalid` (403),
  `url_mismatch` (422), `too_many_requests` (429) or `upstream_error`, and the URLs stay due.
- **When.** About 60 s after the API starts (so after each deploy, once the new sitemap is live),
  then daily, and on demand. One run at a time. Nothing due → a run recorded as `nothing_due`,
  no request to IndexNow.
- **Storage.** `indexnow_urls(url TEXT PRIMARY KEY, lastmod TEXT, submitted_at TEXT NOT NULL)` and
  `indexnow_runs(id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, status TEXT NOT NULL,
  submitted INTEGER NOT NULL, urls TEXT, error TEXT)` (`urls`: JSON array of the URLs sent), the newest 50 runs kept; created with
  `CREATE TABLE IF NOT EXISTS` at start, `user_version` stays 3 (rollback-safe, as above).

Endpoints:
- `GET /api/admin/indexnow` → `200 { "configured": true, "keyLocation": "https://feestate.com/<key>.txt",
  "tracked": n, "runs": [ { "at": "ISO", "status": "submitted" | "nothing_due" | "error",
  "submitted": n, "urls": [ string ] (the URLs sent, at most 50 listed), "error": string | null } ] }`
  (newest first, at most 20). Not configured → `200 { "configured": false }`.
- `POST /api/admin/indexnow/submit` → runs now and returns the GET shape; `409 busy` while a run is
  going. Logged as a write.

## AI citations (v1.7)

Once a week the backend asks a fixed list of questions, the full questions a landlord would type
into an AI assistant, to AI engines through their APIs, and records which pages each answer cites.
The console then shows which pages the engines keep citing, whether FeeState is among them, and
what changed since the previous week. The answers are stored for the owner to read in the console
only; nothing an engine writes is published or used as site content (YMYL: an answer may state an
early draft provision as law). API answers are not the same as what the consumer apps (ChatGPT,
Perplexity, Gemini) show a signed-in user; the console says so.

Tests inject `http` (the same injected fetch the other sources use); no network in tests.

### Questions
A fixed list in the backend, `server/src/ai-questions.js`: `{ id, text, target }`. `id` matches
`^[a-z0-9-]{1,40}$`; `target` is the site path of the page meant to answer it, or `null` when the
site has no such page yet (asked anyway: what the engines cite for it shows which pages to add;
when a page is added, set its path as the target). **Changing a question's wording means a new `id`**, so week-to-week
comparisons only ever compare the same text (the console also compares the stored text).

| id | text | target |
|---|---|---|
| `banned-fees` | What rental fees are banned in Illinois starting in 2027? | `/il/banned-fees/` |
| `hb-3564` | What is Illinois HB 3564 and how does it affect landlords? | `/il/hb-3564/` |
| `hb-3564-steps` | What do Illinois landlords need to do before the rental fee law takes effect? | `/il/hb-3564-compliance/` |
| `application-fee` | Is there a cap on rental application fees in Illinois? | `/il/application-fee/` |
| `late-fee` | Can an Illinois landlord charge a late fee, and how much? | `/il/late-fee/` |
| `admin-fee` | Can Illinois landlords charge administrative or processing fees? | `/il/admin-fee/` |
| `amenity-fee` | Can I charge tenants an amenity fee in Illinois? | `/il/amenity-fee/` |
| `security-deposit` | Are security deposits affected by the Illinois rental fee law? | `/il/security-deposit/` |
| `first-page` | What has to be on the first page of an Illinois lease about fees? | `/il/first-page-disclosure/` |
| `listings` | Do Illinois rental listings have to disclose fees? | `/il/listing-disclosure/` |
| `chicago` | What rental fees are restricted under the Chicago RLTO? | `/il/chicago-rlto/` |
| `cook-county` | Do Cook County landlords have extra rules about rental fees? | `/il/cook-county-rtlo/` |
| `renewal-fee` | Can an Illinois landlord charge a lease renewal fee? | `/il/lease-renewal-fee/` |
| `inspection-fee` | Can a landlord charge a move-in or move-out inspection fee in Illinois? | `/il/move-in-move-out-inspection-fee/` |
| `maintenance-fee` | Can Illinois landlords charge a fee for maintenance visits? | `/il/maintenance-trip-fee/` |
| `eviction-notice-fee` | Can a landlord charge a fee for an eviction notice in Illinois? | `/il/eviction-notice-fee/` |
| `pet-fee` | Can Illinois landlords charge pet fees or pet rent? | `/il/pet-fee/` |
| `tenants` | As a tenant in Illinois, what fees can my landlord no longer charge? | `/il/tenants/` |
| `checklist` | Is there a checklist for Illinois landlords reviewing lease fees for 2027? | `/il/compliance-checklist/` |
| `checker` | Is there a tool to check my Illinois rental fees against the new law? | `/il/` |
| `junk-fee-law` | What is the new Illinois junk fee law for renters and landlords? | `/il/hb-3564/` |
| `section-35` | What does 765 ILCS 705/35 require landlords to do? | `/il/hb-3564/` |
| `junk-fee-ban-act` | Is the Illinois rental fee law the same as the Illinois Junk Fee Ban Act? | `/il/faq/` |
| `effective-date` | When does the Illinois rental fee law take effect? | `/il/faq/` |
| `existing-leases` | Does the Illinois rental fee law apply to leases signed before 2027? | `/il/faq/` |
| `owner-occupied` | Are small owner-occupied buildings exempt from the Illinois rental fee law? | `/il/faq/` |
| `non-optional-fee` | What counts as a non-optional fee in an Illinois lease? | `/il/first-page-disclosure/` |
| `disclosure-template` | Is there a template for the Illinois lease fee disclosure? | `/il/landlord-pack/` |
| `tenant-remedies` | What can an Illinois tenant do if a landlord charges a prohibited fee? | `/il/tenants/` |
| `move-in-fee` | Are move-in fees allowed in Illinois? | `/il/move-in-fee/` |
| `screening-fee` | Can an Illinois landlord charge a separate fee for a credit or background check? | `/il/application-add-on-fee/` |
| `reusable-screening` | Do Illinois landlords have to accept a reusable tenant screening report? | `/il/faq/` |
| `pest-control-fee` | Can Illinois landlords charge tenants for pest control? | `/il/pest-control-fee/` |
| `after-hours-fee` | Can an Illinois landlord charge a fee for after-hours maintenance requests? | `/il/after-hours-maintenance-fee/` |
| `hotline-fee` | Can an Illinois landlord charge tenants for a maintenance hotline? | `/il/maintenance-hotline-fee/` |
| `contact-fee` | Can Illinois landlords charge a fee for contacting the landlord or property manager? | `/il/landlord-contact-fee/` |
| `routine-maintenance-fee` | Can Illinois landlords charge a monthly maintenance fee? | `/il/routine-maintenance-fee/` |
| `chicago-late-fee` | How much can a Chicago landlord charge for a late fee? | `/il/late-fee-calculator/` |
| `cook-deposit` | Is there a security deposit limit in Cook County, Illinois? | `/il/cook-county-security-deposit/` |
| `parking-fee` | Can Illinois landlords charge a separate parking fee? | `null` |
| `utility-fee` | Can Illinois landlords charge tenants for trash, water or other utilities on top of rent? | `/il/utility-fee/` |
| `payment-fee` | Can an Illinois landlord charge a fee for paying rent online or by credit card? | `null` |
| `lease-break-fee` | Can an Illinois landlord charge an early lease termination fee? | `null` |
| `zillow-listings` | Do Zillow listings for Illinois rentals have to show all fees? | `/il/listing-disclosure/` |
| `cleaning-fee` | Can an Illinois landlord charge a move-out cleaning fee? | `null` |
| `key-fee` | Can an Illinois landlord charge for lost keys or lockouts? | `null` |
| `renters-insurance` | Can an Illinois landlord require renters insurance or charge a fee for it? | `/il/renters-insurance/` |
| `nsf-fee` | Can an Illinois landlord charge a returned check (NSF) fee? | `null` |
| `technology-fee` | Can an Illinois landlord charge a technology or smart home fee? | `null` |
| `sublet-fee` | Can an Illinois landlord charge a fee to sublet or add a roommate? | `null` |
| `holding-deposit` | Can an Illinois landlord charge a holding deposit to reserve an apartment? | `null` |
| `hoa-fee` | Can an Illinois landlord pass condo or HOA fees on to a tenant? | `null` |
| `new-fee-mid-lease` | Can an Illinois landlord add a new fee in the middle of a lease? | `null` |
| `raise-rent-instead` | Can an Illinois landlord raise the rent instead of charging fees? | `null` |
| `property-managers` | What do Illinois property managers need to change before the 2027 rental fee law? | `null` |
| `penalties` | What are the penalties for Illinois landlords who charge banned fees? | `null` |
| `deposit-return` | How long does an Illinois landlord have to return a security deposit? | `null` |
| `other-states` | Which other states ban junk fees in rental housing? | `null` |

### Engines (server env)

| Variable | Meaning |
|---|---|
| `PERPLEXITY_API_KEY` | Perplexity API key. Engine `perplexity` is configured when set. |
| `OPENAI_API_KEY` | OpenAI API key (or the relay's key, v1.8). Engine `openai` is configured when set and `AI_CITATIONS_OPENAI_BASE_URL` is valid or unset. |
| `GEMINI_API_KEY` | Google AI Studio (Gemini API) key. Engine `gemini` is configured when set. |
| `AI_CITATIONS_PERPLEXITY_MODEL` · `AI_CITATIONS_OPENAI_MODEL` · `AI_CITATIONS_GEMINI_MODEL` | Model per engine. Defaults: the vendor's current low-cost model that supports its web search, chosen from the vendor's documentation when implemented and written here: perplexity `sonar`, openai `gpt-6-luna`, gemini `gemini-3.1-flash-lite`. |
| `AI_CITATIONS_OPENAI_BASE_URL` (v1.8) | Base of an OpenAI-compatible API, including its version path. Default `https://api.openai.com/v1`. The `openai` engine posts to `<base>/responses`. Set it to use a relay that serves the same Responses API with web search; `OPENAI_API_KEY` is then the relay's key, and `AI_CITATIONS_OPENAI_MODEL` must name a model the relay offers. Accepted: an absolute `https:` URL without user name, password, query or fragment; one trailing `/` is ignored. Anything else leaves the `openai` engine unconfigured (`configured: false`, nothing is sent to that address) while the rest of the server starts normally, and logs `ai citations invalid AI_CITATIONS_OPENAI_BASE_URL` once at start, without the value. Empty or whitespace means the default. |

Keys are never logged, never returned, never put in a URL (Gemini's goes in the `x-goog-api-key`
header). An engine without a key is skipped; with no engine configured nothing runs.

A relay sees every question and answer and could alter them. That is acceptable only because the
answers are unchecked records that never reach the site. The console does not show which address
answered: switching between OpenAI and a relay is not marked in the week-to-week comparison, except
when the reported model changes.

How each is asked (the implementer checks request and response shapes against the vendor's current
documentation and corrects this section if they differ):
- **Same for all:** the question text alone as the user message. No system prompt, no mention of
  FeeState, vendor default temperature. Where the API takes an approximate user location, it is
  United States / Illinois.
- **`perplexity`** (synchronous Sonar Chat Completions): `POST https://api.perplexity.ai/v1/sonar`.
  Perplexity serves synchronous requests through its Sonar compatibility path during migration to the Agent API.
  `{ model, messages: [{ role: "user", content }], web_search_options: { user_location: { country: "US", region: "Illinois" } } }`. Citations: `search_results[]` (`url`, `title`)
  in order, or `citations[]` (URLs) when `search_results` is absent. Searches: not reported → `[]`.
- **`openai`** (Responses API with web search): `POST <AI_CITATIONS_OPENAI_BASE_URL>/responses`
  (default `https://api.openai.com/v1/responses`)
  `{ model, input, tools: [{ type: "web_search", user_location: { type: "approximate", country: "US", region: "Illinois" } }] }`,
  with `tool_choice: "required"` forcing the sole tool, web search. Citations: the `url_citation` annotations of the output text, in order of
  first appearance. Searches: `web_search_call.action.queries` when the action is `search`, falling back to the deprecated singular `action.query` when supplied.
- **`gemini`** (Gemini API, Google Search grounding):
  `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` with
  `tools: [{ google_search: {} }]`. Citations: `groundingMetadata.groundingChunks[].web` in order.
  Keep a direct web `uri` as supplied. For a Google grounding redirect, resolve it with one request (`redirect: "manual"`, read
  `Location`, do not read the body, 10 s). If it cannot be resolved, keep the citation with
  `url: null` and the `title` Gemini gives (usually the domain). Searches:
  `groundingMetadata.webSearchQueries`.
- **Model recorded:** the model the response reports (`model` / `modelVersion`), else the
  configured one. The console compares week to week only within the same model.

Normalising what is kept:
- Citation: `{ "url": string | null, "domain": string, "title": string | null }`. `url` with the
  fragment and every `utm_*` query parameter removed; `domain` = the URL's host in lower case
  without a leading `www.` (for an unresolved Gemini citation, taken from `title`, lower case,
  without `www.`). Duplicates within one answer are dropped (first position kept). At most 30.
- `searches`: at most 10, each trimmed, at most 200 characters.
- `text`: the answer text, at most 20,000 characters. `named` = the text contains `feestate`
  (case-insensitive).
- Errors per answer: `upstream_error` (HTTP error or unexpected shape), `timeout`, `empty`
  (`200` without answer text). Each call has 90 s; on `429`, `5xx` or a network error it is
  retried once after 10 s. One log line per failed answer:
  `ai citations failed <engine> <questionId> <HTTP status | network | timeout | shape>`; never keys,
  never request or response bodies.
- Engines run in parallel; within one engine the questions are asked one at a time, at least 2 s
  apart. One run = 58 questions × configured engines (174 answers with all three); a retried
  call is paid again, and a manual run adds a run.

### Cited pages
After all answers are in, every distinct cited `url` that is not on the site's own host
(`PUBLIC_SITE_URL`, with or without `www.`) and was not checked in the last 7 days is read once,
under the competitor-page fetch rules (robots.txt for `*` and the backend's token, the same
User-Agent, no cookies, at most 3 redirects, at most 2 MB, HTML only, 20 s per page); at most
4 at a time and 200 per run. These URLs come from engine answers, so the reader connects only to
public addresses (checked on the addresses actually resolved, redirects included); a private,
loopback or link-local address fails as `upstream_error`. Kept per URL, nothing else:
- `mentions`: the visible text (scripts, styles, comments removed) contains `feestate`
  (case-insensitive);
- `links`: the page has an `<a href>` to the site's own host (with or without `www.`).
A failure keeps the last good values and sets `error` (`robots_disallowed`, `not_html`,
`too_large`, `upstream_error`).

### When
- **Due** when no run (other than an `interrupted` one) has started in the last 7 days. Checked
  about 5 minutes after the API starts, then hourly, in process. One run at a time.
- At start, a run still marked `running` (the process stopped during it) becomes `interrupted`.
- On demand through the endpoint below.

### Storage
Created with `CREATE TABLE IF NOT EXISTS` at start; `user_version` stays 3 (rollback-safe, as above).
- `ai_runs(id INTEGER PRIMARY KEY AUTOINCREMENT, started_at TEXT NOT NULL, finished_at TEXT,
  status TEXT NOT NULL CHECK(status IN ('running','done','interrupted')),
  trigger TEXT NOT NULL CHECK(trigger IN ('schedule','manual')), total INTEGER NOT NULL)`
- `ai_answers(id INTEGER PRIMARY KEY AUTOINCREMENT, run_id INTEGER NOT NULL REFERENCES ai_runs(id)
  ON DELETE CASCADE, question_id TEXT NOT NULL, question TEXT NOT NULL, engine TEXT NOT NULL,
  model TEXT, asked_at TEXT NOT NULL, text TEXT, named INTEGER NOT NULL DEFAULT 0,
  citations TEXT NOT NULL DEFAULT '[]', searches TEXT NOT NULL DEFAULT '[]', error TEXT)`
  (index on `run_id`)
- `ai_cited_pages(url TEXT PRIMARY KEY, checked_at TEXT, mentions INTEGER, links INTEGER,
  error TEXT, error_at TEXT)`
- The newest 26 runs are kept; older runs, their answers, and cited pages no kept answer cites are
  deleted after each run.

### Endpoints
`GET /api/admin/ai-citations`
```
200 {
  "engines": [ { "id": "perplexity" | "openai" | "gemini", "configured": true, "model": "…" } ],  // always all three
  "questions": [ { "id": "banned-fees", "text": "…", "target": "/il/banned-fees/" | null } ],
  "running": null | { "id": 12, "startedAt": "ISO", "trigger": "manual", "done": 31, "total": 60 },
  "nextDueAt": "ISO" | null,          // null when no engine is configured
  "runs": [                           // newest first, at most 8, status done or interrupted
    { "id": 11, "startedAt": "ISO", "finishedAt": "ISO" | null, "status": "done" | "interrupted",
      "trigger": "schedule" | "manual",
      "answers": [ { "id": 345, "questionId": "banned-fees", "question": "<the text asked>",
                     "engine": "perplexity", "model": "…" | null, "askedAt": "ISO",
                     "error": null | "upstream_error" | "timeout" | "empty", "named": false,
                     "citations": [ { "url": "https://…" | null, "domain": "example.com", "title": "…" | null } ],
                     "searches": [ "…" ] } ] } ],
  "pages": [ { "url": "https://…", "checkedAt": "ISO" | null, "mentions": true | false | null,
               "links": true | false | null, "error": string | null } ]   // every url cited in the returned runs that has a row
}
```
The answer `text` is not in this response.

`GET /api/admin/ai-citations/answers/:id` (positive integer) → `200 { …the answer as above, "runId": n,
"text": string | null }`; unknown → `404 not_found`.

`POST /api/admin/ai-citations/run` → starts a run and answers at once `202 { "running": { … } }`
(a run takes minutes, longer than the proxy timeout; the console polls the GET). `409 busy` while
a run is going; `409 too_soon` when a run other than an `interrupted` one started less than
20 hours ago (each run costs money); `409 not_configured` when no engine is configured. Logged as a
write.

### Owner-added competitor pages (v1.7)
So that pages the engines keep citing can be watched like the fixed competitor list:
- `competitor_added(id TEXT PRIMARY KEY, label TEXT NOT NULL, url TEXT NOT NULL UNIQUE,
  added_at TEXT NOT NULL)`. The sources are the fixed list, then the added ones, oldest first.
  Every source in the competitor GET shape gains `"added": boolean`.
- `POST /api/admin/competitors/sources` body `{ "url": string, "label"?: string }`. `url`: `https:`
  or `http:`, no credentials, at most 500 characters; fragment and `utm_*` parameters removed;
  not on the site's own host; not already a source (fixed or added) after that normalising.
  `label`: trimmed, 1–120 characters, default host + path. At most 40 added. Otherwise
  `400 bad_request`. `id` = `added-` + the first 10 hex characters of SHA-256 of the normalised URL.
  Answers `200 { "sources": [ … ] }` (the GET shape); the page is read on the next check (due at
  once, since it has never been read). Logged as a write (URL only).
- `DELETE /api/admin/competitors/sources/:id` removes an added source and its stored outline →
  `200 { "sources": [ … ] }`. A fixed source → `400 bad_request`; unknown → `404 not_found`. Logged.

### What the console does with it
`lib/seo/aiCitations.ts` (pure, tested) works on the GET response:
- Own site = `domain` `feestate.com`. For each engine in a run: answers without error; **site
  cited** (any citation on the site); **page cited** (a citation whose path is the question's
  `target`); **first pick** (the first citation is on the site); **named** (`named`).
- Week to week: the latest run against the previous one, counting only questions asked with the
  same text by the same engine and model in both; an engine whose model changed is shown apart and
  not compared.
- Cited domains and pages in the latest run, ranked by the number of answers citing them, with the
  previous rank; for pages, whether they mention or link to FeeState and whether they are already
  a competitor source (with a button to add them).
- **Page to win:** cited by 2 or more answers in the latest run, not known to mention FeeState,
  and not an **official source** (v1.8): a government site (`.gov`, `.mil`, `.gov.<country>`, a US
  locality name such as `ci.evanston.il.us`) or a publisher of governments' own codes
  (`amlegal.com`, `municode.com`, `ecode360.com`, `codepublishing.com`). Official sources still
  count in the domain ranking, marked "official"; they will not mention FeeState, so they are not
  pages to win. A page check that failed shows why (robots.txt, not a web page, too large, could
  not read), in the console and in the Markdown export.
- The searches the engines ran, counted; per question, which engines cited what; an answer's text
  on demand, marked as an unchecked AI answer.

## What the site page does with this

- Public pages read `/api/config` once per page load (shared, cached in memory) for the banner,
  the form links, Portfolio visibility and the products on sale.
- `/admin/` is excluded from the sitemap and robots, carries `noindex`, and loads nothing until the
  first `/api/admin/me` succeeds.
