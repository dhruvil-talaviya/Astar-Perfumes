# ASTAR PERFUME — Email Concurrency, Reliability & Failure Test Report

**Test Suite Executed:** `npm --prefix astart-fragrances/backend test`  
**Result:** **3 Test Files Passed | 43 / 43 Tests Passed | 0 Failed | 0 Skipped**

---

## Verified Requirement Matrix (`backend/tests/email_failure_scenarios.test.js` & `email.test.js`)

| # | Requirement Tested | Reproducible Verification Result | Status |
|---|---|---|---|
| 1 | Undelivered / RTO / Failed never maps to Delivered | Tested `"Undelivered"`, `"  UNDELIVERED  "`, `"Delivery Attempt Failed - Undelivered"`, `"Not Delivered"`, `"RTO Initiated"`, `"RTO Delivered"`, `"Returned"`, `"FAILED"`, plus live Shiprocket webhook `"  Undelivered "` -> `orderStatus` stayed `'Out for Delivery'`, `0` false delivery emails. | **PASS** |
| 2 | Concurrent duplicate requests produce 1 email job | Fired `6` concurrent `enqueueEmail` calls (`Promise.all`) with identical `dedupeKey` -> `EmailJob.countDocuments === 1` (`1` created, `5` `duplicatePrevented`), `processDueEmailJobs` sent `1` email. | **PASS** |
| 3 | Concurrent quota reservations never exceed limit + rollback | Seeded `4` sent (`EMAIL_DAILY_LIMIT=5`, `1` slot left), fired `6` concurrent `enqueueEmail` calls -> `1` queued, `5` `quotaExceeded`. Triggered permanent `550` failure -> `reservedCount` rolled back cleanly (`4`, `rolledBackCount: 1`, `remaining: 1`). | **PASS** |
| 4 | Server restart does not lose pending emails | Enqueued job before worker run -> rebooted worker `processDueEmailJobs` picked up and delivered pending job cleanly. | **PASS** |
| 5 | Failed SMTP jobs can be retried | Permanent `550` marked job `status: 'failed'`; Admin `POST /api/v1/ops/email-jobs/:id/retry` re-queued and delivered successfully (`status: 'sent'`). | **PASS** |
| 6 | Permanent SMTP failures recorded | `EmailJob` and `Notification` both persist `status: 'failed'`, `lastError` (`550...`), and `auditEvents` trail without wasteful retries. | **PASS** |
| 7 | Webhooks respond independently of SMTP delays | Mocked `2,500 ms` SMTP stall + `ETIMEDOUT`; 3 concurrent signed Razorpay webhooks completed in **under 500 ms** (`HTTP 200`). | **PASS** |
| 8 | Duplicate Razorpay webhooks do not duplicate orders/stock/emails | 3 concurrent identical `evt_fast_*` webhooks deducted inventory **once** (`50 -> 48`) and created **1** `order_confirmation` `EmailJob`. | **PASS** |
| 9 | Invoice attachments remain valid after retries | Attempt 1 failed transiently (`421 ETIMEDOUT` after `2,500 ms`); Attempt 2 regenerated PDF invoice from DB (`%PDF-...%%EOF`) and attached cleanly. | **PASS** |
| 10 | Worker recovers abandoned processing jobs | Seeded `status: 'processing'` job with expired `leaseExpiresAt` from simulated dead worker (`dead_worker_999`) -> `processDueEmailJobs` reclaimed and sent it cleanly. | **PASS** |
| 11 | P2 Bounce/Complaint webhook ingestion | Signed `POST /api/v1/webhooks/email-events` (`email.bounced`) marked `Notification.status = 'bounced'` and set `NewsletterSubscriber.isSubscribed = false`. | **PASS** |
