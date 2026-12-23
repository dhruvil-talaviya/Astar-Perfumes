# ASTAR PERFUME — Email Delivery Flow & Trigger Matrix

This document maps every transactional email flow from trigger event to database persistence and retry/error handling.

---

## 1. End-to-End Flow Architecture

```
Trigger Event (Controller / Webhook)
   │
   ├─► 1. Input Sanitization (escapeHtml + stripHeaderNewlines + email format check)
   ├─► 2. Deduplication Guard (Notification lookup by metadata.dedupeKey)
   ├─► 3. Gmail 24h Quota Check (getDailyEmailUsage() vs EMAIL_DAILY_LIMIT=450)
   ├─► 4. SMTP Transport (Nodemailer 11 pooled TLS, 10s connect / 15s socket timeout)
   │        │
   │        ├─► Success ──► Notification.create({ status: 'sent', providerMessageId })
   │        ├─► Transient Error (421/450/451/ETIMEDOUT) ──► Retry up to 2x w/ backoff
   │        └─► Permanent Failure / Exhausted Retries ──► Notification.create({ status: 'failed', error })
   │
   └─► Admin Visibility (/astar-portal/marketing Dispatch Log UI)
```

---

## 2. Complete Lifecycle Trigger Matrix

| Event | Trigger Location | Template Name | Dedupe Key | PDF / Link | Status |
|---|---|---|---|---|---|
| Customer Registration | `authController.js:133` (`register`) | `email_verification` | `verify:<userId>:<hash12>` | `/verify-email?token=...` link | **Active** |
| Password Reset OTP | `authController.js:378` (`forgotPassword`) | `password_reset_otp` | Per OTP request (rate-limited) | 4-digit OTP + `/reset-password` link | **Active** |
| Verified Order & Payment Confirmation | `checkoutController.js:226` (`finalizePaidOrder`) | `order_confirmation` | `order_confirmation:<orderNumber>` | Attached `ASTAR-Invoice-<order>.pdf` + Track link | **Active** |
| Admin Order Status Update | `orderController.js:368` (`updateOrderStatusAdmin`) | `order_status_<status>` | `order_status_<status>:<orderNumber>:<awb>` | Tracking link (when applicable) | **Active** |
| Shipment Created & AWB Assigned | `shipmentController.js:215` (`shipOrderNow`) | `order_status_ready_to_ship` | `order_status_ready_to_ship:<orderNumber>:<awb>` | Courier + AWB + tracking URL | **Active** |
| Shiprocket Tracking Webhook (Shipped / In Transit / Out for Delivery / Delivered) | `webhookController.js:205` (`handleShiprocketWebhook`) | `order_status_<mapped>` | `order_status_<mapped>:<orderNumber>:<awb>` | Courier + AWB + live tracking URL | **Active** |
| Order Cancellation | `orderController.js:368` (`updateOrderStatusAdmin`) | `order_status_cancelled` | `order_status_cancelled:<orderNumber>:none` | Cancellation note & order reference | **Active** |
| Refund Processed (Admin or Razorpay Webhook) | `orderController.js:322`, `webhookController.js:103` | `refund_confirmation` | `refund:<orderNumber>:<refundId>` | Refund amount + reference ID | **Active** |
| No-Return Exception Claim | `adminOpsController.js:154` (`submitComplaint`) | `complaint_received` | `complaint:<ticketNumber>` | Ticket number & claim summary | **Active** |
| Contact Concierge Form | `adminOpsController.js:551` (`submitContactMessage`) | `contact_form` | None (per customer inquiry) | Routes to configured `supportEmail`, `replyTo: customer` | **Active** |
| Payment Failed | `checkoutController.js:510` | *(Admin In-App Notification only)* | — | Customer sees 15m retry UI on `/checkout` & `/account/orders` | **Intentional In-App/UI** |
| Abandoned Cart | *Not implemented* | — | — | Requires explicit marketing consent & queue before enabling | **Roadmap** |
| Newsletter Welcome / Campaigns | `adminOpsController.js:535` | *(Saves to `NewsletterSubscriber`)* | — | Ready for ESP bulk campaign integration | **DB Stored Only** |

---

## 3. Payment-to-Email Safety Guarantee

Order confirmation + PDF invoice emails are triggered **strictly inside `finalizePaidOrder()`** (`backend/src/controllers/checkoutController.js:169`), which only executes when:
1. `POST /api/v1/checkout/verify-payment` passes `verifyRazorpayPaymentSignature()` (HMAC-SHA256) and amount/currency/order verification, **OR**
2. `POST /api/v1/webhooks/razorpay` passes `verifyRazorpayWebhookSignature()` with `event === 'payment.captured'` / `'order.paid'` and matching `amountPaise`, **OR**
3. Admin runs `POST /api/v1/checkout/reconcile/:paymentId` and Razorpay API confirms `status === 'captured'`.

Even if both (1) and (2) fire concurrently, `Order.findOneAndUpdate({ _id: orderId, inventoryDeducted: false })` plus `dedupeKey: order_confirmation:<orderNumber>` guarantees the customer receives **at most one** confirmation email with PDF invoice.
