# ASTAR PERFUME — Persistent Email Outbox Architecture

---

## 1. Data Model Design

### `EmailJob` Collection (`backend/src/models/EmailJob.js`)
- **Identity & Deduplication:** `dedupeKey` indexed with `unique: true` + `partialFilterExpression: { dedupeKey: { $type: 'string', $gt: '' } }`.
- **State Machine:** `pending` → `processing` (with `lockedBy` & `leaseExpiresAt`) → `sent` | `failed` (permanent 5xx / exhausted retries). Transient 4xx/network failures reschedule `status: 'pending'` with exponential `nextRunAt` backoff while keeping the job's reserved quota slot intact.
- **Lease-Based Crash Recovery:** Claims jobs matching:
  - `{ status: 'pending', nextRunAt: { $lte: now } }`, **OR**
  - `{ status: 'processing', leaseExpiresAt: { $lte: now } }` (reclaims abandoned jobs if a Node worker crashed mid-flight).
- **Attachment Regeneration:** Stores `attachmentSpec: { kind: 'order_invoice', orderId, orderNumber }`. When sending or retrying, `resolveAttachmentsForJob()` queries `Order` + `OrderItem` and regenerates a fresh PDF invoice via `buildOrderInvoicePdfBuffer()`.
- **Audit Trail:** Appends structured `{ status, message, attempt, at }` entries into `auditEvents` and mirrors summary status (`queued`, `sent`, `failed`, `bounced`, `complained`) to `Notification`.

### `EmailQuota` Collection (`backend/src/models/EmailQuota.js`)
- Keyed by IST `dateKey` (`YYYY-MM-DD`).
- **Atomic Reservation:** Ensures doc exists idempotently, then runs `findOneAndUpdate({ dateKey, reservedCount: { $lt: limit } }, { $inc: { reservedCount: 1 } })`.
- **Rollback:** Decrements `reservedCount` and increments `rolledBackCount` if `dedupeKey` collides (`E11000`) or SMTP fails permanently before provider acceptance.

---

## 2. Asynchronous Lifecycle Flow

```
Razorpay / Shiprocket Webhook OR Admin Action
   └─► enqueueEmail() (<15ms DB write)
         ├─► Atomic EmailQuota reservation (dateKey, reservedCount < 450)
         ├─► Atomic EmailJob insert (unique partial index on dedupeKey)
         └─► Notification insert (status: 'queued')
   └─► HTTP 200 Returned Immediately (Never waits for SMTP I/O!)

Background Worker (shipmentRetryJob.js -> processDueEmailJobs every 5s)
   └─► Atomic findOneAndUpdate claim (pending due OR expired processing lease)
         ├─► Regenerates PDF invoice if attachmentSpec.kind === 'order_invoice'
         ├─► Relays via pooled Nodemailer TLS transport (10s connect, 15s socket)
         ├─► Success: EmailJob -> 'sent', Notification -> 'sent' + providerMessageId
         ├─► Transient 4xx/Timeout (< maxAttempts): EmailJob -> 'pending' w/ backoff
         └─► Permanent 5xx / Exhausted: Rollback EmailQuota, EmailJob -> 'failed'
```
