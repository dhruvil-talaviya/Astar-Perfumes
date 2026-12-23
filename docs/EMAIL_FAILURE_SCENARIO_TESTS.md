# ASTAR PERFUME — Email Failure Scenario Test Evidence

**Test Suite:** `backend/tests/email_failure_scenarios.test.js`  
**Command:** `npx --prefix astart-fragrances/backend vitest run tests/email_failure_scenarios.test.js`  
**DNS & Live Relay Commands:** Executed via `dig` (`astarperfumes.com`) and single controlled self-probe to store Gmail (`astarperfumes01@gmail.com`).

---

## 1. Automated Failure Scenario Runs (7/7 Executed, Reproducing Bugs)

| Scenario | Test Setup | Observed Reproducible Output | Finding |
|---|---|---|---|
| **Scenario 1: Daily Limit Across Restarts & Concurrent Burst** | Seeded `4` `sent` notifications, set `EMAIL_DAILY_LIMIT=5`, reset in-memory transporter, fired `5` concurrent `sendEmail` calls | `Remaining slots=1, concurrent burst=5 -> actual emails sent: 5, 24h total: 9` | **CONFIRMED RACE:** Count persists across restart, but check-then-act overshoots limit by **+400%** under concurrency. |
| **Scenario 2: Concurrent `dedupeKey` Race** | Fired `4` concurrent `sendEmail` calls with identical `dedupeKey: 'order_status_shipped:AST-RACE-1:AWB1'` & 60ms SMTP latency | `SMTP sendMail invoked: 4 times; results: 4x { sent: true, dup: false }` | **CONFIRMED RACE:** Non-atomic `findOne({ status: 'sent' })` allows duplicate customer emails during concurrent triggers. |
| **Scenario 3: Simultaneous Razorpay Webhooks** | Fired `3` concurrent signed `POST /api/v1/webhooks/razorpay` calls (`evt_simul_*`) against 50 stock, qty 2 | `statuses: [200, 200, 200], stock remaining: 48, confirmation emails sent: 1` | **PASS:** Atomic `Order.findOneAndUpdate({ inventoryDeducted: false })` prevented double stock deduction and double confirmation email. |
| **Scenario 4: Server Crash Mid-Flight** | Simulated hanging/crashed SMTP promise (`never resolves`) during `sendEmail()` | `DB Notification record while SMTP in-flight/crashed: null` | **CONFIRMED DATA LOSS:** No `queued` state is saved before `sendMail`; process crashes lose emails silently. |
| **Scenario 5: Failed Email Persistence & Replayability** | Simulated permanent `550 5.1.1 User unknown` SMTP rejection | `{ status: 'failed', error: '550 5.1.1 User unknown', hasSavedHtmlForReplay: false }` | **CONFIRMED GAP:** Failure reason is logged, but HTML/attachments are discarded and no retry endpoint exists. |
| **Scenario 6: Invoice PDF Integrity** | Generated PDFs for 25-item multi-page order & GST-disabled order | `PDF bytes -> 25-item multi-page: 5948 | GST-off: 3530` (both `%PDF-` ... `%%EOF`) | **PASS:** Multi-page pagination and GST toggle produce valid PDF buffers. |
| **Scenario 9: Slow SMTP Blocking Webhook** | Simulated `1,200 ms` SMTP delay during `payment.captured` webhook | `Razorpay webhook HTTP duration: 1361 ms (HTTP 200)` | **CONFIRMED TIMEOUT RISK:** Webhook waits synchronously on SMTP; real production delays/retries (`10s–31.5s`) exceed Razorpay's 5s limit. |
| **Scenario 10: Shiprocket Duplicate & `"Undelivered"` Bug** | Sent 2 sequential `"In Transit"` webhooks, then 1 `"Undelivered"` webhook | `In Transit emails: 1 | On "Undelivered" -> orderStatus became: Delivered | False "Delivered" emails sent: 1` | **CONFIRMED CRITICAL BUG:** `statusLower.includes('delivered')` misclassifies `"Undelivered"` as `Delivered` and emails customer falsely. |

---

## 2. Controlled Live SMTP & DNS Probe Evidence

1. **Controlled Single-Message Relay (`smtp.gmail.com:465`, `astarperfumes01@gmail.com` -> `astarperfumes01@gmail.com`):**
   - `latencyMs`: **`1941 ms`** (~1.94s round-trip for a 100-byte plain message)
   - `accepted`: `['astarperfumes01@gmail.com']`, `rejected`: `[]`
   - `response`: `250 2.0.0 OK ... - gsmtp`
   - `messageId`: `<e3c3c21e-1211-e4c4-303f-0f6c7d2e2998@gmail.com>`
2. **Domain Authentication Probe (`dig` on `astarperfumes.com`):**
   - `MX astarperfumes.com`: *(empty)*
   - `TXT astarperfumes.com` (SPF): *(empty)*
   - `TXT _dmarc.astarperfumes.com` (DMARC): *(empty)*
3. **Unverified External Inbox / Bounce Claims (Explicitly Noted):**
   - Deliverability to external consumer inboxes (Yahoo/Outlook/third-party Gmail Spam vs Primary tabs) was **not** tested in order to avoid outbound test emails to external/unverified accounts.
   - Asynchronous SMTP bounce DSNs (e.g., delayed `550` replies returned to Gmail inbox) have **no automated webhook or IMAP ingestion** in the application.
