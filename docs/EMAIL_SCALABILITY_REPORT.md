# ASTAR PERFUME — Email Scalability & Quota Architecture Report

---

## 1. Current Throughput & Latency Profile

- **Measured Live Gmail SMTP Relay Latency:** **`1,941 ms`** per single text email (`smtp.gmail.com:465`), excluding PDF generation (`~20–50ms`) and MongoDB queries.
- **Connection Model:** Inline `await sendEmail()` inside Express HTTP request handlers (`register`, `forgotPassword`, `finalizePaidOrder`, `shipOrderNow`, `handleShiprocketWebhook`).
- **Pooling:** Nodemailer `pool: true`, `maxConnections: 3`, `maxMessages: 50` per worker process.
- **Multi-Instance Limitation:** Pooling and retry state live in single-process memory; if deployed across multiple Node workers or Render/Railway autoscaled instances, SMTP pools and in-flight retries are isolated per instance.

---

## 2. Gmail Provider Quotas vs Business Growth

| Traffic Tier | Daily Order Volume | Est. Daily Emails (Reg + OTP + Order + Shipped + Delivered) | Consumer `@gmail.com` Suitability |
|---|---|---|---|
| **Pre-Launch / Soft Launch** | 1–50 orders/day | ~150–250 emails/day | **Marginal** (fits under 500/day cap if bursts are smooth; weak custom-domain branding & no bounce tracking) |
| **Growth / Sale Campaign** | 100–300 orders/day | ~400–1,200 emails/day | **FAILS** — exceeds Gmail 500/24h cap, risks 24h account suspension blocking all OTPs & invoices |
| **Scale / Flash Drop** | 500+ orders/day | 2,000+ emails/day | **IMPOSSIBLE on Gmail** — requires Amazon SES / Resend / Postmark + async queue |

---

## 3. Bottleneck Analysis

1. **Webhook SLA Violation Risk:** Razorpay expects webhook `2xx` responses within **5 seconds**. Because `finalizePaidOrder()` awaits `sendOrderConfirmationEmail()` (`~2s` average, up to `~31.5s` on retries/timeouts), any transient Gmail slowdown breaks webhook reliability.
2. **Per-Event DB Overhead:** `getDailyEmailUsage()` runs `Notification.countDocuments({ channel: 'email', status: 'sent', createdAt: { $gte: since } })` and `dedupeKey` runs `findOne` on `'metadata.dedupeKey'` (currently unindexed in `Notification.js`). At 50,000+ notifications, unindexed regex/nested lookups degrade query latency unless indexed.
3. **Lack of Priority Queuing:** OTP password resets share the exact same `EMAIL_DAILY_LIMIT` bucket as contact form inquiries and status updates; a burst of status/newsletter triggers can starve critical OTP resets.

---

## 4. Recommended Scalable Target Architecture

1. **Switch to Dedicated ESP (`Resend` / `Amazon SES` / `Postmark`)** with verified domain `astarperfumes.com` (**SPF + DKIM + DMARC**), supporting 10,000–50,000+ emails/day and webhook delivery/bounce events (`delivered`, `bounced`, `complained`).
2. **Persistent Mongo-Backed or Redis Email Queue (`EmailOutbox` / `BullMQ`):**
   - Request handlers insert an outbox document (`status: 'queued'`, `dedupeKey` unique index, `priority`, rendered `html`, `orderId` reference for PDF re-generation) in `<10ms` and return `200 OK` immediately.
   - Worker processes claim jobs atomically (`findOneAndUpdate`), enforce per-second rate limits, retry with exponential backoff across restarts, and expose Admin Console one-click **Resend**.
3. **Add `Notification` Indexes:** Index `{ 'metadata.dedupeKey': 1, channel: 1, status: 1 }` and `{ channel: 1, status: 1, createdAt: -1 }`.
