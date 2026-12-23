# ASTAR PERFUME — Independent Email Production-Readiness Audit Report

**Audit Date:** 2026-12-23 (Asia/Kolkata)  
**Audit Type:** Independent Adversarial & Production-Failure Audit  
**Verdict:** **NO-GO FOR COMMERCIAL LAUNCH** *(until the 4 blocking bugs documented below are resolved)*

---

## 1. Executive Summary

While basic unit/happy-path tests passed previously, an independent concurrency, crash-recovery, webhook-timing, and courier-status inspection revealed **4 production-blocking defects** in `emailService.js`, `checkoutController.js`, `webhookController.js`, and DNS/provider readiness:

1. **BLOCKER — Shiprocket `"Undelivered"` Substring Bug (`webhookController.js:169`):** `statusLower.includes('delivered')` evaluates to `true` for `"Undelivered"` / `"Delivery Failed - Undelivered"`, falsely transitioning failed parcels to **`Delivered`** and emailing customers `"Order is Delivered"`.
2. **HIGH — Non-Atomic Duplicate Prevention & Quota Races (`emailService.js:107-175`):** Both `dedupeKey` checks and `EMAIL_DAILY_LIMIT` checks use check-then-act queries *before* `await transport.sendMail()`, allowing concurrent requests to send **4/4 duplicate emails** and **5/5 quota-exceeding emails** across a 1-slot budget.
3. **HIGH — Blocking Webhook I/O & Crash Data Loss (`checkoutController.js:225`, `webhookController.js:205`, `emailService.js:176-195`):** Webhooks synchronously `await` Gmail SMTP (`1,941 ms` measured live on a tiny text email; up to `~31.5s` on timeout + 2 retries), risking Razorpay's 5-second webhook timeout. Mid-flight crashes leave **no `queued` record** in MongoDB, and failed emails lack saved HTML/attachment context or a retry endpoint for recovery.
4. **HIGH — Missing Bounce Handling & Domain Authentication (`astarperfumes.com`):** Live `dig` confirms `astarperfumes.com` has **no MX, no SPF (`v=spf1`), and no DMARC** records; consumer `@gmail.com` SMTP provides zero bounce webhooks (asynchronous `550` DSNs remain `status: 'sent'` in DB).

---

## 2. Detailed Checklist Verification (Items 1–10)

| # | Audit Area | Observed Reality | Pass / Fail |
|---|---|---|---|
| 1 | 450 daily limit across restarts & multiple instances | Persists in MongoDB `Notification` across restarts (`4` kept), **but overshoots under concurrency (`5` sent with `1` slot left -> total `9`)** and fails cross-instance synchronization without atomic counter locking. | **PARTIAL FAIL** |
| 2 | Concurrent requests & atomic `dedupeKey` | `4` concurrent identical `dedupeKey` calls sent **`4` emails** before `Notification.create({ status: 'sent' })` ran. No unique index on `dedupeKey`. | **FAIL** |
| 3 | Simultaneous Razorpay webhooks | `3` simultaneous `payment.captured` webhooks returned `[200, 200, 200]`, deducted stock **once** (`50 -> 48`), and sent **`1` confirmation email** (protected by `Order.findOneAndUpdate({ inventoryDeducted: false })`). *Note: `payment.save()` remains vulnerable to Mongoose `VersionError` under slower concurrent writes if `$addToSet` isn't used.* | **PASS (with caveat)** |
| 4 | Retry behavior after server crash | In-memory `for` + `setTimeout` loop only; a simulated hang/crash mid-flight left **`null`** in `Notification`. Unsent emails cannot resume on restart. | **FAIL** |
| 5 | Failed email persistence & recovery | Permanent `550` failures persist `status: 'failed'` and `error`, **but omit `html`/attachment snapshots and lack any retry job or admin resend endpoint**. | **PARTIAL FAIL** |
| 6 | Invoice PDF attachment integrity | 25-item multi-page PDF (`5,948 bytes`) and GST-disabled PDF (`3,530 bytes`) generated valid `%PDF-...%%EOF` streams cleanly. | **PASS** |
| 7 | Controlled inbox delivery, bounce & spam posture | 1 controlled relay to configured store Gmail succeeded in `1,941 ms` (`250 2.0.0 OK`). **Zero bounce capture exists**; `astarperfumes.com` DNS has **no SPF/DKIM/DMARC/MX**; external recipient Spam/Promotions placement was not verified with external seed mailboxes. | **FAIL (Bounce/Auth)** |
| 8 | Gmail SMTP limits & quotas | Consumer `@gmail.com` limits (~500/24h shared across manual mailbox usage + per-minute burst throttling) conflict with unqueued burst bursts. | **RISK / NO-SCALE** |
| 9 | Webhook reliability during slow SMTP | With `1,200 ms` SMTP delay, Razorpay webhook took **`1,361 ms`**. Under 10s–15s Gmail timeouts + retries, webhooks block past Razorpay's 5s timeout. | **FAIL** |
| 10 | Shiprocket duplicate & status events | Sequential `"In Transit"` deduplicated (`1` email). **Concurrent `"In Transit"` races**; **`"Undelivered"` falsely triggers `orderStatus = 'Delivered'` + `"Order is Delivered"` email.** | **FAIL (Critical Bug)** |

---

## 3. Must-Fix Blockers Before GO

1. **Fix `webhookController.js` status matcher:** Check `undelivered` / `failed` / `rto` **before** matching `delivered` (`/\bdelivered\b/.test(statusLower) && !statusLower.includes('undelivered')`), and transition failed deliveries cleanly without sending false delivery emails.
2. **Decouple Webhooks from SMTP I/O (Persistent Email Queue):** Enqueue emails into MongoDB (`EmailJob` / `Notification` with `status: 'queued'`, `html`, `dedupeKey` unique partial index, `nextRetryAt`, `attempts`), return `HTTP 200` to Razorpay/Shiprocket immediately (`<150ms`), and dispatch via a background worker loop with crash recovery and an Admin **Retry Failed Email** action.
3. **Atomic Deduplication & Quota Reservation:** Use a unique partial index on `dedupeKey` (or atomic `findOneAndUpdate` on a daily UTC/IST counter doc) *before* invoking SMTP so concurrent calls cannot double-send or overshoot the daily cap.
4. **Domain Authentication & ESP Migration:** Configure SPF, DKIM, and DMARC on `astarperfumes.com` and switch transactional SMTP to Resend / Amazon SES (`ap-south-1`) / Postmark with bounce webhook handling before high-volume marketing or traffic spikes.
