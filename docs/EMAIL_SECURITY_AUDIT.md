# ASTAR PERFUME — Email Security Audit

**Audit Date:** 2026-12-23  
**Classification:** Internal Engineering Security Review (No secrets or credentials printed)

---

## 1. Credential & Environment Security

| Control | Evidence & File Path | Status |
|---|---|---|
| `.env` git exclusion | `.gitignore` includes `.env`, `.env.local`, `.env.production` | **PASS** (workspace not initialized as git repo; `.env` must remain ignored if pushed) |
| Backend-only SMTP config | `SMTP_USER`, `SMTP_PASS`, `SMTP_HOST`, `SMTP_PORT` loaded solely in `backend/src/config/env.js` (`L49-59`, `L110`) | **PASS** |
| Zero frontend credential exposure | `grep` across `frontend/` shows zero `SMTP_*` or email credentials | **PASS** |
| TLS certificate validation | `emailService.js` enforces `secure: env.SMTP_SECURE` (`true` on port `465`) and `tls: { rejectUnauthorized: true }` | **PASS** |
| Dedicated Gmail App Password | Uses Google App Password (`SMTP_PASS`, length 16) instead of main Google Account password | **PASS** (rotate periodically & migrate to domain ESP before scaling) |

---

## 2. Injection, Abuse & Authorization Controls

### 2.1 HTML / XSS Injection in Email Bodies
- **Before Fix:** Customer names (`authController.js`), shipping addresses/item names (`emailService.js`), and complaint names (`adminOpsController.js`) were interpolated unescaped into HTML templates.
- **After Fix:** `escapeHtml()` in `backend/src/services/emailService.js` (`L12-19`) encodes `&`, `<`, `>`, `"`, and `'` across all customer-supplied and catalog fields in `sendOrderConfirmationEmail`, `sendOrderStatusEmail`, `sendRefundConfirmationEmail`, `register`, `submitComplaint`, and `submitContactMessage`.

### 2.2 Email Header / CRLF Injection
- **Risk:** Attackers injecting `\r\nBcc: ...` into `subject`, `to`, or `replyTo` parameters (highlighted in recent Nodemailer advisories).
- **Mitigation:**
  1. Upgraded `nodemailer` from `6.10.1` to **`11.1.0`** (`0` known npm audit advisories).
  2. Added `stripHeaderNewlines()` in `emailService.js` (`L21-23`) for `to`, `subject`, and `replyTo`, plus strict email regex validation before `sendMail()`.

### 2.3 Unauthorized Email Triggers & Rate Limiting
- `/api/v1/auth/forgot-password` & `/register`: Protected by `authLimiter` (`30` requests per 15 min per IP in `backend/src/middleware/rateLimiters.js`). Note: `forgot-password` intentionally returns `404 EMAIL_NOT_FOUND` for unregistered addresses per UX requirement #56; keep `authLimiter` active and consider tightening to `10/15m` in production.
- `/api/v1/ops/contact`, `/ops/newsletter`, `/ops/complaints`: Protected by `publicWriteLimiter` (`20` requests per 15 min per IP in `rateLimiters.js`).
- `submitComplaint` (`adminOpsController.js:139`): Requires both `orderNumber` AND matching `customerEmail` in the database before sending confirmation email.
- `sendOrderConfirmationEmail` (`checkoutController.js:226`): Only executes inside `finalizePaidOrder()` after atomic `inventoryDeducted` lock AND either Razorpay HMAC-SHA256 payment verification or HMAC-SHA256 webhook verification. Cannot be triggered by unverified frontend redirects.
- Admin order/shipment/refund triggers: Strictly protected by `authenticateAdmin` (separate `JWT_ADMIN_ACCESS_SECRET` + `AdminUser` collection).

### 2.4 Sensitive Data Exposure in Logs & Responses
- Logs in `emailService.js` only log `{ to, templateName, error }` — never `SMTP_PASS`, OTP codes, or JWT verification tokens.
- *Recommendation:* Keep `level: 'info'` in production (`backend/src/config/logger.js`) and avoid logging email `subject` lines that contain password reset OTPs in centralized log drains (`forgotPassword` subject includes the 4-digit OTP, and our updated `logger.info`/`error` calls in `emailService.js` intentionally omit `subject` from structured logs!).

---

## 3. Gmail Provider Limits & Reputation Risk

- **Provider Account:** Consumer `@gmail.com` SMTP (`smtp.gmail.com:465`).
- **Provider Cap:** Free Gmail accounts are capped at **~500 emails per 24 hours** (with stricter per-minute burst thresholds). Exceeding this results in `550 5.4.5 Daily user sending quota exceeded` or temporary 24h suspension.
- **Application Protection:** `getDailyEmailUsage()` & `EMAIL_DAILY_LIMIT` (default `450/24h`) now halt non-essential overflow cleanly in `emailService.js` before hitting Gmail's hard suspension threshold, logging an error in `Notification`.
- **Note on Deliverability:** Sending e-commerce transactional receipts (`@gmail.com` sender) lacks custom-domain SPF/DKIM alignment (`@astarperfumes.com`), so some corporate/strict inboxes may score promotional links lower than a domain-authenticated transactional ESP (Resend / AWS SES / Postmark).
