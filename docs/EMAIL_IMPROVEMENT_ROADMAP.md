# ASTAR PERFUME — Email Infrastructure Improvement Roadmap

---

## Phase 1: Immediate Pre-Launch Completed (Done in Current Audit)

- [x] Upgraded `nodemailer` from `6.10.1` to `11.1.0` (`0` vulnerabilities).
- [x] Added SMTP connection timeouts (`10s` connect/greeting, `15s` socket) & TLS verification.
- [x] Added HTML escaping (`escapeHtml`) & header CRLF sanitization (`stripHeaderNewlines`).
- [x] Added duplicate prevention (`dedupeKey`), exponential-backoff transient retries, and 24h soft quota guard (`450/day`).
- [x] Added customer dispatch tracking (`Shipped`, `In Transit`, `Out for Delivery`, `Delivered`, `Cancelled`) & `Refund Confirmed` emails.
- [x] Upgraded Admin Dispatch Log UI (`/astar-portal/marketing`) with channel filters and error visibility.

---

## Phase 2: Before Scaling Beyond 100 Orders/Day (High Priority)

1. **Migrate from Consumer Gmail SMTP to a Dedicated Transactional ESP (`@astarperfumes.com`)**
   - **Recommended Providers:** **Resend**, **Amazon SES (Mumbai `ap-south-1`)**, or **Postmark** via SMTP or API.
   - **Why:** Removes Gmail's 500/day ceiling, enables proper **SPF, DKIM, and DMARC** DNS authentication on `orders@astarperfumes.com`, dramatically improves inbox placement (prevents Gmail/Outlook Promotions/Spam folding), and provides real bounce/complaint webhooks.
2. **Asynchronous Persistent Email Job Queue**
   - **Implementation:** Back transactional sends with **BullMQ + Redis** (or a lightweight MongoDB `EmailJob` collection polled every 5s in `server.js`) instead of `await sendEmail()` inside request handlers.
   - **Benefit:** Zero HTTP latency on `/register`, `/forgot-password`, and `/verify-payment`; automatic recovery of pending emails across server restarts; clean dead-letter retry UI in Admin Console.
3. **ESP Bounce & Complaint Webhook Sync**
   - Record hard bounces (`550 5.1.1`) and spam complaints against `Customer` / `NewsletterSubscriber` so invalid addresses are automatically suppressed to protect sender reputation.

---

## Phase 3: Post-Launch Enhancements (Medium / Low Priority)

4. **Complaint Review Outcome Email:** Send automatic customer update email inside `reviewComplaintAdmin()` (`adminOpsController.js`) when an exception claim is approved (`approved_replacement` / `approved_refund`) or rejected.
5. **Admin Order Alert Email (Optional Digest):** Avoid burning Gmail's 500/day limit with per-order admin emails now; once on SES/Resend, send instant admin emails for high-value orders and daily P&L digests.
6. **Optional Payment Failure Recovery Email:** Send a single deduplicated recovery email 10 minutes after a failed Razorpay attempt if the order remains unpaid (within the 15-minute stock/retry window) using a background job.
7. **Admin "Retry Failed Email" Button:** Add a `POST /api/v1/ops/notifications/:id/retry` endpoint and button in `/astar-portal/marketing` for failed dispatches.
