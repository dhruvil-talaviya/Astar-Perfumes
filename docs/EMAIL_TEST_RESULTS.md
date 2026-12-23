# ASTAR PERFUME — Email System Test Results

**Test Run Date:** 2026-12-23 (Asia/Kolkata)  
**Test Environment:** Node.js `v22.22.2` / `v25.9.0`, Vitest `v5.1.2`, MongoMemoryServer `v12.1.0`  
**Important Safeguard:** Automated unit/integration email tests use mocked Nodemailer transport (`setTransporterForTesting`), and live Gmail verification used `transporter.verify()` (SMTP handshake & auth only). Zero emails were sent to real customers, and zero real Razorpay charges or orders were created.

---

## 1. Execution Totals

| Suite / Command | Total Tests | Passed | Failed | Skipped | Exit Code |
|---|---|---|---|---|---|
| `backend/tests/email.test.js` (Mocked SMTP unit/integration) | 8 | 8 | 0 | 0 | `0` |
| `backend/tests/api.test.js` (End-to-end API & checkout/OTP email logs) | 28 | 28 | 0 | 0 | `0` |
| Live Gmail SMTP Auth Check (`verifyEmailConnection()`) | 1 | 1 | 0 | 0 | `0` |
| Backend Syntax Check (`npm run build`) | 1 | 1 | 0 | 0 | `0` |
| Frontend Production Build (`npm run build`) | 1 | 1 | 0 | 0 | `0` |
| **Combined Automated Test Suites** | **36** | **36** | **0** | **0** | **`0`** |

---

## 2. Detailed Email Test Cases (`backend/tests/email.test.js`)

| # | Test Case | Expected Behavior | Observed Result |
|---|---|---|---|
| 1 | `verifyEmailConnection()` with active transport | Returns `{ configured: true, verified: true }` | **PASS** (also verified live against `smtp.gmail.com:465`) |
| 2 | HTML escaping, CRLF header stripping & plain-text fallback | Escapes `<img src=x>`, strips `\r\nBcc:`, preserves `text` fallback | **PASS** |
| 3 | Invalid recipient email validation | Rejects `not-an-email\r\nBcc:bad@evil.com` without calling `sendMail` | **PASS** |
| 4 | Order Confirmation + PDF Invoice + `dedupeKey` guard | Generates valid `%PDF` `ASTAR-Invoice-AST-901234.pdf`, escapes XSS in customer name, blocks second duplicate send (`duplicatePrevented: true`) | **PASS** |
| 5 | Transient SMTP failure (`421 ETIMEDOUT`) retry recovery | Retries automatically and succeeds on attempt 2 (`attempts: 2`, `Notification.status = 'sent'`) | **PASS** |
| 6 | Permanent SMTP failure (`550 5.1.1`) logging | Stops after 1 attempt without retry loop; logs `status = 'failed'` and error string in `Notification` | **PASS** |
| 7 | 24-hour Gmail daily soft limit enforcement | Allows 5 sends under `EMAIL_DAILY_LIMIT=5`, blocks 6th with `quotaExceeded: true` | **PASS** |
| 8 | Shipment AWB & Refund confirmation emails | Renders AWB (`AWB123456789`) & refund reference (`rfnd_test_1`) and deduplicates repeat shipment triggers | **PASS** |

---

## 3. Related API Integration Tests (`backend/tests/api.test.js`)

- **`sends 4-digit OTP for password reset, attaches PDF invoice on order confirmation, and resets password securely`:** Verified `forgot-password` generates and logs `password_reset_otp` containing a 4-digit OTP, validates via `verify-reset-otp`, rejects mismatched passwords/OTPs, and verified `finalizePaidOrder()` logs `order_confirmation` with `hasInvoicePdf: true` and `ASTAR-Invoice-*.pdf`.
- **`allows customer to submit a No-Return exception complaint and admin to review it`:** Verified `complaint_received` email notification is logged on complaint submission.
- **`enforces pre-launch security...`:** Verified security invariants across orders, webhooks, uploads, and admin profile updates.

---

## 4. Known Testing Limitations & Assumptions

- In automated `Vitest` runs, `SMTP_PASS` is unset/mocked (`mock_test_app_password`) so external network traffic is not generated during CI/regression runs.
- Live Gmail SMTP authentication (`smtp.gmail.com:465`, `ASTAR PERFUMES`) was tested directly via `verifyEmailConnection()` with zero messages transmitted to avoid touching external inboxes.
