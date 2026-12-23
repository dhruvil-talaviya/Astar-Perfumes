# ASTAR PERFUME — Email Critical Fix Report (P0, P1 & P2)

**Completion Date:** 2026-12-23 (Asia/Kolkata)  
**Test Verification:** **43 / 43 automated tests passed** across `api.test.js` (28), `email.test.js` (8), and `email_failure_scenarios.test.js` (7); Frontend `next build` passed (`58/58` routes).

---

## Summary of Fixes Implemented

### P0 — Shiprocket Status Classification (`backend/src/webhooks/webhookController.js`)
- **Problem:** `statusLower.includes('delivered')` matched `"Undelivered"`, falsely transitioning failed deliveries to `orderStatus: 'Delivered'` and dispatching `"Order is Delivered"` customer emails.
- **Fix:** Added exported `classifyShiprocketStatus(rawStatus)` helper (`L16-L81`) normalizing whitespace/separators and matching negative outcomes (`undelivered`, `not delivered`, `delivery failed`, `delivery attempt failed`, `ndr`, `rto`, `return to origin`, `returned`, `failed`) **before** positive milestones (`out for delivery`, exact `delivered`, `in transit`, `shipped`).
- **Behavior on Negative Delivery Events:** Keeps `orderStatus` unchanged (never falsely `'Delivered'`), logs courier exception into `order.statusHistory`, sets `shipment.currentStatus`, emits a `Courier Delivery Alert` in the Admin Notification Center, and sends zero false delivery emails.

### P1 — Atomic Email Deduplication & Daily Quota (`backend/src/models/EmailJob.js`, `EmailQuota.js`, `emailService.js`)
- **Problem:** Concurrent requests raced past check-then-act `Notification.findOne` deduplication (`4/4` duplicates sent) and `Notification.countDocuments` quota limits (`5/5` burst sends bypassed 1-slot cap).
- **Fix:**
  - Created `EmailJob` with a **unique partial index on `dedupeKey`** (`{ unique: true, partialFilterExpression: { dedupeKey: { $type: 'string', $gt: '' } } }`). Concurrent identical triggers collide atomically at MongoDB `E11000` (`1` job created, duplicates blocked cleanly).
  - Created `EmailQuota` (`dateKey` in `Asia/Kolkata`) with conditional atomic reservation: `EmailQuota.findOneAndUpdate({ dateKey, reservedCount: { $lt: limit } }, { $inc: { reservedCount: 1 } })`.
  - Implemented automatic quota slot **rollback** (`rollbackDailyQuotaSlot`) when `E11000` dedupe collides or when an email fails permanently (`5xx` or exhausted retries).

### P1 — Persistent Email Outbox, Crash Recovery & Webhook Decoupling (`emailService.js`, `shipmentRetryJob.js`, `adminOpsController.js`)
- **Problem:** Webhooks awaited inline SMTP (`~1.94s` live, risking 5s Razorpay timeouts), mid-flight crashes lost unsent emails, and failed emails discarded HTML/attachments with no retry mechanism.
- **Fix:**
  - All webhooks (`handleRazorpayWebhook`, `handleShiprocketWebhook`), `finalizePaidOrder`, `shipOrderNow`, and `updateOrderStatusAdmin` enqueue persistent `EmailJob` documents (`awaitDelivery: false`) and return HTTP `200` immediately (`<300ms` even under 2.5s SMTP stalls).
  - Stores full `html`, `text`, `subject`, `to`, `replyTo`, `metadata`, `auditEvents`, and regenerable `attachmentSpec: { kind: 'order_invoice', orderId, orderNumber }` so **PDF invoices remain valid on every retry and crash recovery**.
  - Background worker (`runEmailOutboxTick()` in `shipmentRetryJob.js`, polling every `EMAIL_WORKER_INTERVAL_MS=5000ms`) atomically claims pending jobs and reclaims stale `processing` jobs whose `leaseExpiresAt` expired after a server crash.
  - Added Admin APIs `GET /api/v1/ops/email-jobs` and `POST /api/v1/ops/email-jobs/:id/retry` plus the **Persistent Email Outbox** UI tab in `/astar-portal/marketing`.

### P2 — Domain Authentication & Bounce/Complaint Webhook Readiness (`webhookRoutes.js`, `webhookController.js`, `.env.example`)
- **Implemented:** `POST /api/v1/webhooks/email-events` (`handleEmailProviderWebhook`) guarded by constant-time `EMAIL_WEBHOOK_SECRET` verification (`x-email-webhook-secret`), updating `Notification` status to `bounced` / `complained`, logging audit events on `EmailJob`, suppressing `NewsletterSubscriber.isSubscribed = false`, and raising an Admin alert.
- **Domain Configuration Prepared:** Documented exact custom-domain sender environment variables (`EMAIL_FROM`, `EMAIL_REPLY_TO`, `EMAIL_WEBHOOK_SECRET`) cleanly in `backend/.env.example` without fabricating DNS keys.
