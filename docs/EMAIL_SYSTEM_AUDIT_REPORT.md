# ASTAR PERFUME — Email System Audit Report

**Audit Date:** 2026-12-23 (Asia/Kolkata)  
**Scope:** Complete end-to-end technical audit of Nodemailer configuration, Gmail SMTP transport, transactional email triggers, PDF invoice attachment, database notification logging, rate/quota governance, frontend integration, and error handling.

---

## 1. Executive Summary

- **Current Status:** **Production-Ready with Gmail Limits Monitored (Conditional on ESP Migration for Scale)**
- **Live SMTP Auth Verification:** Verified via `verifyEmailConnection()` against `smtp.gmail.com:465` (`secure: true`) — returned `{ configured: true, verified: true }`.
- **Automated Test Execution:** **36 / 36 tests passed** (`tests/email.test.js`: 8/8, `tests/api.test.js`: 28/28, 0 failed, 0 skipped).
- **Frontend Production Build (`next build`):** Passed cleanly across all App Router pages.
- **Key Risks Resolved During Audit:**
  1. Added missing SMTP socket/connection timeouts, pooling (`pool: true`), `replyTo`, and TLS verification (`rejectUnauthorized: true`) in `backend/src/services/emailService.js`.
  2. Added HTML entity escaping (`escapeHtml`) across user/product/address fields and CR/LF header stripping (`stripHeaderNewlines`) to prevent HTML injection and email header injection.
  3. Added missing customer lifecycle emails for **Order Processing / Shipped / AWB Assigned / In Transit / Out for Delivery / Delivered / Cancelled** (`sendOrderStatusEmail`) and **Refund Processed** (`sendRefundConfirmationEmail`), wired into `orderController.js`, `shipmentController.js`, and `webhookController.js`.
  4. Added `dedupeKey` duplicate-prevention guard backed by `Notification` records, transient SMTP retry with exponential backoff, and a 24-hour Gmail daily soft-cap guard (`EMAIL_DAILY_LIMIT=450`).
  5. Enhanced Admin Dispatch Logs (`/astar-portal/marketing`) with channel filtering (`All` / `Email` / `WhatsApp`), subject visibility, and error visibility.

---

## 2. Modules Inspected

| Layer | File Path | Role Audited |
|---|---|---|
| Environment Config | `backend/src/config/env.js` | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `EMAIL_DAILY_LIMIT` |
| Email Service | `backend/src/services/emailService.js` | Transporter pooling/timeouts, retry/backoff, dedupe, daily quota check, HTML escaping, templates |
| Invoice PDF Generator | `backend/src/services/invoiceService.js` | PDFKit tax/order invoice buffer generation & GST conditional rendering |
| Auth Controller | `backend/src/controllers/authController.js` | Customer registration verification link (`email_verification`) & 4-digit OTP reset (`password_reset_otp`) |
| Checkout Controller | `backend/src/controllers/checkoutController.js` | `finalizePaidOrder()` confirmation & PDF invoice dispatch after verified payment |
| Order Controller | `backend/src/controllers/orderController.js` | Admin status transition emails & refund confirmation emails |
| Shipment Controller | `backend/src/controllers/shipmentController.js` | Courier/AWB dispatch notification (`sendOrderStatusEmail`) |
| Webhooks | `backend/src/webhooks/webhookController.js` | Razorpay `refund.processed` email & Shiprocket tracking milestone emails |
| Ops Controller | `backend/src/controllers/adminOpsController.js` | Exception complaint ticket confirmation (`complaint_received`) & contact concierge inquiry (`contact_form`) |
| Models | `backend/src/models/Notification.js`, `NewsletterSubscriber.js` | Email status tracking (`queued`, `sent`, `failed`, `skipped_unconfigured`), error persistence |
| Frontend Pages | `frontend/app/verify-email/page.tsx`, `frontend/components/PasswordResetWizard.tsx`, `frontend/app/astar-portal/marketing/page.tsx` | Token verification UI, 3-step OTP password reset, admin dispatch logs |

---

## 3. Issues Found & Severity Matrix

### Critical Severity
- *None remaining after fixes.* (Confirmed before audit: order confirmation emails already waited for verified Razorpay signature/webhook in `finalizePaidOrder`, never firing on unverified frontend redirects.)

### High Severity
1. **Unbounded SMTP Hang Risk (Missing Timeouts)** — `backend/src/services/emailService.js` (before fix lines 10-22)  
   - **Root Cause:** `nodemailer.createTransport()` had no `connectionTimeout`, `greetingTimeout`, or `socketTimeout`, risking multi-minute hangs on stalled TCP sockets during registration or password reset requests.  
   - **Fix Applied:** Configured `connectionTimeout: 10000`, `greetingTimeout: 10000`, `socketTimeout: 15000`, and `pool: true`.
2. **Missing Order Lifecycle Customer Emails (Shipped, AWB, Out for Delivery, Delivered, Cancelled, Refund)** — `backend/src/controllers/orderController.js`, `shipmentController.js`, `webhookController.js`  
   - **Root Cause:** Shipping & refund events only sent WhatsApp (which was unconfigured) or admin in-app alerts, leaving customers without email updates after payment.  
   - **Fix Applied:** Implemented `sendOrderStatusEmail` & `sendRefundConfirmationEmail` with `dedupeKey` protection and wired them across all order/shipment/refund transitions.
3. **Unescaped User Content in HTML Emails** — `backend/src/services/emailService.js`, `authController.js`, `adminOpsController.js`  
   - **Root Cause:** Customer names, street addresses, and complaint names were interpolated directly into HTML email strings.  
   - **Fix Applied:** Added and applied `escapeHtml()` across all templates + `stripHeaderNewlines()` on recipients, subjects, and reply-to headers.
4. **No Gmail Daily Quota Guard (500/day Free `@gmail.com` Limit)** — `backend/src/services/emailService.js`  
   - **Root Cause:** Using a consumer `@gmail.com` account without tracking 24-hour send volume could trigger a 24-hour Google account lockout affecting OTP resets and invoices.  
   - **Fix Applied:** Added `getDailyEmailUsage()` + `EMAIL_DAILY_LIMIT` (default `450`) enforcement and warning logs at 85% utilization.

### Medium Severity
5. **No Retry Mechanism on Transient SMTP Errors** — `backend/src/services/emailService.js`  
   - **Root Cause:** Temporary Gmail 4xx errors (`421`, `450`, `451`, `ETIMEDOUT`) permanently marked emails failed on the first try.  
   - **Fix Applied:** Added bounded exponential-backoff retry (`maxRetries = 2`) for transient network/4xx codes while skipping retries on permanent 5xx errors.
6. **No Duplicate Email Prevention (`dedupeKey`)** — `backend/src/services/emailService.js`  
   - **Root Cause:** Duplicate webhook deliveries or repeated admin triggers could re-send identical confirmation/tracking emails.  
   - **Fix Applied:** Added `Notification.metadata.dedupeKey` lookup before sending.
7. **Missing Plain-Text Fallback in Complaint & Contact Emails** — `backend/src/controllers/adminOpsController.js`  
   - **Root Cause:** `submitComplaint` and `submitContactMessage` omitted `text`, causing `sendEmail` to fall back only to the subject line.  
   - **Fix Applied:** Added explicit descriptive `text` bodies and `replyTo` on contact inquiries.

### Low Severity
8. **Admin Dispatch Log Channel Filtering & Error Display** — `frontend/app/astar-portal/marketing/page.tsx`  
   - **Root Cause:** Dispatch log mixed `in_app`, `email`, and `whatsapp` notifications without showing subjects or SMTP failure error messages.  
   - **Fix Applied:** Added `All / Email / WhatsApp` filter pills and rendered subject + error details cleanly.
9. **Missing Customer Email on Payment Failure** — `backend/src/controllers/checkoutController.js:492`  
   - **Observation:** Failed Razorpay attempts create an in-app admin alert (`Payment Failed: AST-...`) and show a 15-minute checkout retry screen on the frontend, without emailing customers on transient UPI/bank cancellations (intentional UX choice to avoid spam when customers immediately retry; can be added later if desired).

---

## 4. Before-and-After Verification Summary

| Check | Before Audit | After Audit & Fixes |
|---|---|---|
| Live Gmail SMTP Auth (`smtp.gmail.com:465`) | Unverified by code/API | **Verified (`true`)** via `verifyEmailConnection()` |
| Customer Lifecycle Email Coverage | Registration, OTP, Confirmation, Complaint only | **Full lifecycle** (+ Processing, AWB/Shipped, In Transit, Out for Delivery, Delivered, Cancelled, Refund) |
| Duplicate Email Protection | None | **`dedupeKey` atomic lookup verified by tests** |
| Transient SMTP Retry | None | **Up to 3 total attempts (exponential backoff)** |
| Gmail 24h Quota Guard | None | **450/24h soft cap verified (`EMAIL_DAILY_LIMIT`)** |
| HTML & CRLF Header Escaping | Partial (contact form only) | **All templates & headers sanitized** |
| Automated Tests Passing | 28/28 (`api.test.js` only) | **36/36 (`api.test.js` + `email.test.js`)** |
