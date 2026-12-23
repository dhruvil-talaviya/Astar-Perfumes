# ASTAR PERFUME — Final Production Deployment Verification Report

**Date:** 2026-12-23 (`Asia/Kolkata`)  
**Workspace:** `astart-fragrances`  
**Final Launch Verdict:** **NO-GO** for accepting real customer orders

---

## Executive Summary

The **ASTAR PERFUME** codebase, MongoDB Atlas schema indexes, outbox architecture, webhook signature verification logic, and all **43 automated backend tests** (`tests/api.test.js` 28/28, `tests/email.test.js` 8/8, `tests/email_failure_scenarios.test.js` 7/7) are implemented and passing in local/in-memory verification, and live **SMTP authentication** (`smtp.gmail.com:465`) plus **MongoDB Atlas indexes** (`ac-n5tqyqd-shard-00-01.fypbbom.mongodb.net` / `astar_perfumes`) were directly verified.

However, **the application is NOT yet deployed to production**, and critical production launch prerequisites remain unconfigured:
1. **No hosted production deployment or DNS exists:** `astarperfumes.com` has no `A`, `AAAA`, `MX`, or `TXT` DNS records, and active `.env` / `.env.local` files point exclusively to `http://localhost:3000` and `http://localhost:5001`.
2. **Razorpay is still in `test` mode without a webhook secret:** `RAZORPAY_MODE=test`, `RAZORPAY_KEY_ID=rzp_test_U5wZpNMnQj921j`, and `RAZORPAY_WEBHOOK_SECRET` is empty (`POST /api/v1/webhooks/razorpay` returned `HTTP 500` during local probe).
3. **Shiprocket webhook token is unset:** `SHIPROCKET_WEBHOOK_TOKEN` is empty (production mode blocks webhook ingestion with `HTTP 503`; dev probe accepted an unauthenticated payload with `HTTP 200 {"success":true,"ignored":true}`).
4. **Custom transactional email domain & bounce secret missing:** `EMAIL_FROM` uses consumer Gmail (`astarperfumes01@gmail.com`) with no SPF/DKIM/DMARC records on `astarperfumes.com`, and `EMAIL_WEBHOOK_SECRET` is unset.

Per the verification policy (**never claim production verification based solely on localhost or automated unit tests**), the system receives a **NO-GO** until hosted infrastructure, DNS, live payment credentials, and webhook secrets are configured and verified end-to-end on the live production URLs.

---

## Verification Matrix (12 Checks)

| # | Check | Local / Code / Atlas Verification | Hosted Production Verification | Status |
|---|---|---|---|---|
| 1 | MongoDB Atlas indexes & unique constraints | Direct query on `astar_perfumes` (`ac-n5tqyqd-shard-00-01.fypbbom.mongodb.net`) confirmed 30 collections and all required unique/compound indexes | Same Atlas cluster intended for production; `emailjobs` (`0` docs) & `emailquotas` (`0` docs) have no live traffic yet | **PASS (Indexes Verified)** |
| 2 | `EmailJob` worker automatic startup | `server.js` calls `startBackgroundJobs()`; `shipmentRetryJob.js` skips only when `NODE_ENV=test` and polls every `5000ms` (initial tick at `1500ms`) | Not deployed to Render/hosted server; no dedicated worker startup log emitted; single free/sleeper Render instance would halt `setInterval` if suspended | **BLOCKED (Not Deployed)** |
| 3 | `EmailQuota` across multiple backend instances | Atomic MongoDB `EmailQuota.findOneAndUpdate({ dateKey, reservedCount: { $lt: limit } }, { $inc: { reservedCount: 1 } })` verified in code & `email_failure_scenarios.test.js` | Single local backend process only; not exercised concurrently across multiple hosted instances against Atlas (`emailquotas` count = `0`) | **PARTIAL (Code & Test Only)** |
| 4 | Pending `EmailJob` survives server restarts | Verified in `tests/email_failure_scenarios.test.js` (reclaiming `pending` and expired `processing` leases with `leaseExpiresAt: 60000ms`) | Not exercised across a real hosted server restart (`emailjobs` count = `0` on Atlas) | **PARTIAL (Test Only)** |
| 5 | Razorpay production webhook signature & duplicate handling | HMAC-SHA256 verification, amount mismatch rejection, and atomic `processedEventIds` `$ne`/`$addToSet` passed in `43/43` tests | `RAZORPAY_WEBHOOK_SECRET` is `[EMPTY]`; live probe to `POST /api/v1/webhooks/razorpay` returned `HTTP 500` | **FAIL (Blocked)** |
| 6 | Shiprocket webhook signature & `Undelivered` classification | Explicit `classifyShiprocketStatus` + regression tests passed in `43/43` tests (`Undelivered`, `Not Delivered`, `RTO`, `Returned`, `Out for Delivery`, `Delivered`) | `SHIPROCKET_WEBHOOK_TOKEN` is `[EMPTY]`; production webhook route would return `HTTP 503`; dev probe returned `200 {"success":true,"ignored":true}` | **FAIL (Blocked)** |
| 7 | Production environment variables (redacted audit) | Checked `backend/.env`, `frontend/.env.local`, `backend/render.yaml`, `frontend/vercel.json` | Production secrets & URLs are missing from `render.yaml` and active `.env` still targets `development` / `localhost` | **FAIL (Incomplete)** |
| 8 | Frontend & Backend production URLs | Local Next.js (`http://localhost:3000`) -> `200 OK`; Local Express API (`http://localhost:5001/api/v1/health`) -> `200 OK` | `dig +short A/AAAA/MX/TXT astarperfumes.com` returned empty; no live Render or Vercel URLs deployed | **FAIL (Not Deployed)** |
| 9 | Razorpay live payment flow | `/api/v1/health` reports `"razorpayConfigured":true,"razorpayMode":"test"` | `RAZORPAY_MODE=test` (`rzp_test_U5wZpNMnQj921j`); no `rzp_live_*` key, no live webhook secret, no live ₹1 transaction/refund verified | **FAIL (Test Mode Only)** |
| 10 | Email delivery & invoice generation | Live `nodemailer` `transporter.verify()` succeeded (`smtpVerified: true` on `smtp.gmail.com:465`); PDF invoice generation verified in backend suite (`43/43`) | Uses consumer Gmail (`astarperfumes01@gmail.com`); no domain SPF/DKIM/DMARC; `EMAIL_WEBHOOK_SECRET` empty; not end-to-end tested from hosted prod | **PARTIAL (SMTP Auth OK)** |
| 11 | Admin email retry functionality | `GET /api/v1/ops/email-jobs` & `POST /api/v1/ops/email-jobs/:id/retry` wired to `retryFailedEmailJob` + Admin UI (`astar-portal/marketing/page.tsx`); unauthenticated `POST` probe returned `HTTP 401 ADMIN_UNAUTHORIZED` | Works in code/tests; `0` failed jobs on Atlas to retry manually in hosted production | **PARTIAL (Code/Auth OK)** |
| 12 | No `localhost` URLs remain in production config | `grep` identified `localhost` in `backend/.env`, `frontend/.env.local`, `env.js` defaults, 7 frontend API fallback constants, `next.config.ts`, and admin webhook copy buttons | Active configuration still resolves to `localhost:3000` and `localhost:5001` | **FAIL (`localhost` Present)** |

---

## Detailed Evidence Observed

### 1. MongoDB Atlas Database & Indexes
Inspected live Atlas cluster (`ac-n5tqyqd-shard-00-01.fypbbom.mongodb.net`, database `astar_perfumes`).

- **Collections present (30):** `addresses`, `adminusers`, `auditlogs`, `brands`, `carts`, `categories`, `complaints`, `coupons`, `customers`, `emailjobs`, `emailquotas`, `expenses`, `inventories`, `newslettersubscribers`, `notifications`, `orderitems`, `orders`, `payments`, `products`, `productvariants`, `purchaseitems`, `purchaseorders`, `reviews`, `settings`, `shipments`, `stockmovements`, `suppliers`, `taxsettings`, `users`, `wishlists`.
- **Verified unique & operational indexes on Atlas:**
  - `User`: `email_1` (unique), `googleId_1` (unique)
  - `AdminUser`: `staffCode_1` (unique), `email_1` (unique)
  - `Order`: `orderNumber_1` (unique), `idempotencyKey_1` (unique)
  - `Payment`: `razorpayOrderId_1` (unique), `razorpayPaymentId_1` (unique)
  - `Shipment`: `order_1` (unique)
  - `Product`: `slug_1` (unique)
  - `ProductVariant`: `sku_1` (unique), `product_1_sizeLabel_1` (unique)
  - `Inventory`: `variant_1` (unique)
  - `Coupon`: `code_1` (unique)
  - `EmailJob`: `dedupeKey_1` (unique with `partialFilterExpression`)
  - `EmailQuota`: `dateKey_1` (unique)
  - `Notification`: `channel_1_status_1_createdAt_-1`, `channel_1_metadata.dedupeKey_1_status_1`, `providerMessageId_1`
- **Live outbox state in Atlas:**
  - `emailjobs` count: `0`
  - `emailquotas` documents: `0`
- **Observed Atlas connectivity latency/errors in `task-2945.log`:**
  - Initial startup attempts hit MongoDB Atlas IP whitelist/connection failures before succeeding at `08:52:17` / `09:22:51`.
  - Subsequent local dev reads hit intermittent `MongoNetworkError: read ETIMEDOUT` and `PoolClearedOnNetworkError` (`Connection to ac-n5tqyqd-shard-00-02.fypbbom.mongodb.net:27017 interrupted due to server monitor timeout`) as well as slow product queries (`15572ms`, `22463ms`). Render/hosted backend outbound IPs will need Atlas Network Access authorization and stable connectivity verification.

### 2. Automated Backend Suite Results (Executed Fresh)
Ran `npm --prefix astart-fragrances/backend test` (`vitest run` with `mongodb-memory-server`):
- `tests/api.test.js`: **28/28 passed** (`8593ms`)
- `tests/email.test.js`: **8/8 passed**
- `tests/email_failure_scenarios.test.js`: **7/7 passed** (`8841ms`)
- **Total:** **3 test files passed, 43/43 tests passed, 0 failed, 0 skipped** (`9.74s`).
- Note: These tests run against `mongodb-memory-server` and mocked SMTP/gateway adapters, not hosted production URLs or live Razorpay charges.

### 3. Live Local Endpoint & SMTP Verification
- **Backend health (`GET http://localhost:5001/api/v1/health`):**
  ```json
  {
    "success": true,
    "service": "astar-perfumes-api",
    "timezone": "Asia/Kolkata",
    "integrations": {
      "razorpayConfigured": true,
      "razorpayMode": "test",
      "shiprocketConfigured": true,
      "whatsappConfigured": false,
      "smtpConfigured": true,
      "googleOAuthConfigured": true,
      "cloudinaryConfigured": true
    }
  }
  ```
- **Frontend root (`HEAD http://localhost:3000`):** `HTTP/1.1 200 OK` with `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.
- **SMTP live handshake (`smtp.gmail.com:465`, `SMTP_SECURE=true`, `SMTP_USER=astarperfumes01@gmail.com`):** `transporter.verify()` returned `smtpVerified: true` (`smtpError: null`).
- **Webhook & Admin Auth probes against `http://localhost:5001`:**
  - `POST /api/v1/webhooks/razorpay` (`{"event":"ping"}`): returned `HTTP 500 {"success":false,"message":"Webhook processing error"}` because `RAZORPAY_WEBHOOK_SECRET` is empty.
  - `POST /api/v1/webhooks/shiprocket` (`{"awb":"TEST"}`): returned `HTTP 200 {"success":true,"ignored":true}` under `NODE_ENV=development` (in `NODE_ENV=production` `webhookController.js` fails closed with `HTTP 503` when `SHIPROCKET_WEBHOOK_TOKEN` is empty).
  - `POST /api/v1/ops/email-jobs/000000000000000000000000/retry` (unauthenticated): returned `HTTP 401 {"success":false,"code":"ADMIN_UNAUTHORIZED","message":"Administrator authentication required"}`.

### 4. Production Configuration Audit (Redacted)
Inspected `backend/.env`, `frontend/.env.local`, `backend/render.yaml`, `frontend/vercel.json`, and `backend/src/config/env.js`:

| Setting / Area | Current Observed Value | Production Requirement |
|---|---|---|
| `NODE_ENV` (`backend/.env`) | `development` | `production` (`render.yaml` sets `production`) |
| `COOKIE_SECURE` (`backend/.env`) | `false` | `true` (`render.yaml` sets `"true"`) |
| `COOKIE_DOMAIN` (`backend/.env`) | `[EMPTY]` | Set cookie domain if API & storefront share a root domain (e.g., `.astarperfumes.com`), or configure SameSite/CORS carefully for cross-subdomain cookies |
| `FRONTEND_URL` (`backend/.env`) | `http://localhost:3000` | `https://astarperfumes.com` (or live Vercel domain) |
| `BACKEND_URL` (`backend/.env`) | `http://localhost:5001` | `https://api.astarperfumes.com` (or live Render HTTPS URL) |
| `CORS_ORIGINS` (`backend/.env`) | `http://localhost:3000,https://astarperfumes.com` | Remove `http://localhost:3000`; include exact deployed frontend origin(s) |
| `RAZORPAY_MODE` | `test` | `live` |
| `RAZORPAY_KEY_ID` | `rzp_test_U5wZpNMnQj921j` | Live `rzp_live_*` key |
| `RAZORPAY_KEY_SECRET` | `[SET len=24]` (test) | Live Razorpay secret |
| `RAZORPAY_WEBHOOK_SECRET` | `[EMPTY]` | Must be set (also enforced by `env.js` boot guard in `production` + `live` mode) |
| `SHIPROCKET_EMAIL` / `PASSWORD` | `talaviyapooja059@gmail.com` / `[SET len=34]` | Active (note: perfume liquid/alcohol hazmat rules apply per courier) |
| `SHIPROCKET_WEBHOOK_TOKEN` | `[EMPTY]` | Must be set (required in `NODE_ENV=production` by `webhookController.js`) |
| `EMAIL_FROM` / `SMTP_USER` | `astarperfumes01@gmail.com` (`smtp.gmail.com:465`) | Consumer Gmail (~500/day limit); migrate to verified domain ESP (`orders@astarperfumes.com`) with SPF/DKIM/DMARC |
| `EMAIL_WEBHOOK_SECRET` | `[EMPTY]` | Must be set if bounce/complaint webhook ingestion is enabled (`503` in production if unset) |
| `WHATSAPP_*` | `[EMPTY]` | Optional (`whatsappConfigured: false`) |
| `JWT_*` secrets | `[SET]` (41–64 chars) | Ensure Render Dashboard sets unique production secrets (`env.js` rejects default dev strings in production) |
| `NEXT_PUBLIC_SITE_URL` (`frontend/.env.local`) | `http://localhost:3000` | Production Vercel/custom domain URL |
| `NEXT_PUBLIC_API_URL` (`frontend/.env.local`) | `http://localhost:5001/api/v1` | Production backend API HTTPS URL |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` (`frontend/.env.local`) | `rzp_test_U5wZpNMnQj921j` | Live `rzp_live_*` key |

### 5. `localhost` Reference Scan (`backend/` & `frontend/`)
`grep -rn "localhost"` across `astart-fragrances/backend` and `astart-fragrances/frontend` (excluding `node_modules`, `.next`, `tests`, `docs`) returned:
- **Env files:** `backend/.env`, `backend/.env.example`, `frontend/.env.local`, `frontend/.env.example`
- **Backend defaults:** `backend/src/config/env.js` (`FRONTEND_URL`, `BACKEND_URL`, `CORS_ORIGINS` defaults fall back to `http://localhost:3000` / `http://localhost:5001` if unset)
- **Frontend API URL fallbacks (`http://localhost:5001/api/v1`):**
  - `frontend/lib/api.ts:1`
  - `frontend/app/page.tsx:9`
  - `frontend/app/about/page.tsx:14`
  - `frontend/app/brands/page.tsx:6`
  - `frontend/app/brands/[slug]/page.tsx:6`
  - `frontend/app/product/[slug]/page.tsx:6`
  - `frontend/app/shipping-policy/page.tsx:15`
  - `frontend/app/sitemap.ts:4`
- **Next.js config:** `frontend/next.config.ts:17` (`remotePatterns` includes `{ protocol: 'http', hostname: 'localhost' }`)
- **Admin webhook copy URL helpers:**
  - `frontend/app/astar-portal/settings/payment/page.tsx` and `frontend/app/astar-portal/settings/shipping/page.tsx` construct copied webhook URLs using `window.location.origin.replace(':3000', ':5001')`, which will display the frontend origin instead of the separate backend API origin (`NEXT_PUBLIC_API_URL`) in hosted production unless rewritten or reverse-proxied.

### 6. DNS & Hosting Readiness
- `dig +short A astarperfumes.com` -> empty
- `dig +short AAAA astarperfumes.com` -> empty
- `dig +short MX astarperfumes.com` -> empty
- `dig +short TXT astarperfumes.com` -> empty
- `backend/render.yaml` configures only `NODE_ENV`, `TZ`, `COOKIE_SECURE`, `PORT`, `startCommand: npm start`, and `healthCheckPath: /api/v1/health`. All sensitive env vars (`MONGODB_URI`, `JWT_*`, `RAZORPAY_*`, `SHIPROCKET_*`, `SMTP_*`, `FRONTEND_URL`, `BACKEND_URL`, `CORS_ORIGINS`, `GOOGLE_*`, `CLOUDINARY_*`) must be added in Render Dashboard.
- `frontend/vercel.json` configures `{ "framework": "nextjs", "buildCommand": "npm run build", "outputDirectory": ".next" }`. Note that `next.config.ts` sets `experimental.turbopackPluginRuntimeStrategy: 'workerThreads'`, which Next.js 16.5.3 on Node 25 logs a warning about and falls back to `'childProcesses'` (non-blocking, worth noting during Vercel Node version selection).

---

## Unresolved Risks Before Accepting Real Orders

1. **CRITICAL — No Hosted Production Deployment / DNS:** Storefront and API only exist on `localhost:3000` / `localhost:5001`.
2. **CRITICAL — Payment Gateway Not Live:** `RAZORPAY_MODE=test` and `RAZORPAY_WEBHOOK_SECRET` is unset. Live card/UPI charges cannot succeed and webhook reconciliation will fail (`500`/`503`).
3. **CRITICAL — Shiprocket Webhook Unauthenticated / Token Missing:** `SHIPROCKET_WEBHOOK_TOKEN` is unset, blocking live shipping status webhooks in production (`503`).
4. **HIGH — Render Instance Sleep / Worker Availability:** `EmailJob` relies on an in-process `setInterval` inside `server.js`. On free/idle-sleeping web plans, background email retries stop while asleep. Use an Always-On Render instance (or separate background worker) and add an explicit startup log confirmation.
5. **HIGH — Email Deliverability & Daily Cap:** `astarperfumes01@gmail.com` is a consumer Gmail account (~500 emails/day cap) without custom-domain SPF/DKIM/DMARC records on `astarperfumes.com`; order confirmations/invoices risk throttling or spam placement under real volume.
6. **MEDIUM — Atlas Network Latency & Whitelisting:** Observed intermittent `MongoNetworkError: read ETIMEDOUT` / monitor timeouts in dev logs; verify Render egress IP access and cluster tier latency before launch.
7. **MEDIUM — Admin Webhook Copy UI & Next.js `NEXT_PUBLIC_API_URL` Enforcement:** Without `NEXT_PUBLIC_API_URL` set during the Vercel build step, SSR and client pages fall back to `http://localhost:5001/api/v1`; additionally, payment/shipping webhook copy buttons assume `:3000` -> `:5001` port replacement rather than `NEXT_PUBLIC_API_URL`.
8. **HIGH (Business Compliance) — Courier Perfume/Hazmat Restrictions:** Alcohol-based perfumes (`EDP`/`EDT`) are classified as flammable liquids (Class 3 DG) by several domestic air couriers; verify enabled Shiprocket surface/DG courier partners before activating automated AWB booking.

---

## Pre-Launch Go-Live Sequence (Required to Flip NO-GO -> GO)

1. Deploy `backend` to Render (Always-On service), whitelist Render outbound IPs in MongoDB Atlas Network Access, and populate all production env vars in Render Dashboard (`NODE_ENV=production`, `COOKIE_SECURE=true`, `FRONTEND_URL`, `BACKEND_URL`, `CORS_ORIGINS`, strong `JWT_*`, `MONGODB_URI`, `CLOUDINARY_*`, `GOOGLE_*`).
2. Deploy `frontend` to Vercel with `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL`, and `NEXT_PUBLIC_RAZORPAY_KEY_ID` set prior to `npm run build`.
3. Configure DNS (`A`/`CNAME`) for `astarperfumes.com` / `api.astarperfumes.com` and verify HTTPS + CORS + `SameSite`/`COOKIE_DOMAIN` cookies across storefront & admin login.
4. Configure Razorpay Live keys (`RAZORPAY_MODE=live`, `rzp_live_*`, live `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`), register `https://api.astarperfumes.com/api/v1/webhooks/razorpay` in Razorpay Dashboard, and complete one real ₹1 test order + refund check.
5. Configure `SHIPROCKET_WEBHOOK_TOKEN`, register `https://api.astarperfumes.com/api/v1/webhooks/shiprocket` in Shiprocket Dashboard, verify webhook ingestion + `Undelivered`/`Delivered` classification, and confirm DG/perfume-approved surface couriers.
6. Configure transactional email domain authentication (`SPF`, `DKIM`, `DMARC`) and `EMAIL_WEBHOOK_SECRET`, then verify live order confirmation + PDF invoice email + Admin `Email Outbox` retry in production.

**Current Verdict:** **NO-GO** for accepting real customer orders.

