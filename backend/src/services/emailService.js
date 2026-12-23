import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { EmailJob, EmailQuota, Notification, Order, OrderItem } from '../models/index.js';
import { buildOrderInvoicePdfBuffer } from './invoiceService.js';
import { formatISTDate, formatISTDateTime } from '../utils/dateIST.js';

let transporter = null;
let testTransporterOverride = null;

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function stripHeaderNewlines(value) {
  return String(value ?? '').replace(/[\r\n]+/g, ' ').trim();
}

export function setTransporterForTesting(customTransporter = null) {
  testTransporterOverride = customTransporter;
  if (!customTransporter) transporter = null;
}

function getTransporter() {
  if (testTransporterOverride) return testTransporterOverride;
  if (!env.isSmtpConfigured) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      pool: true,
      maxConnections: 3,
      maxMessages: 50,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      tls: { rejectUnauthorized: true },
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS
      }
    });
  }
  return transporter;
}

export function isTransientSmtpError(err) {
  const code = String(err?.code || '').toUpperCase();
  const respCode = Number(err?.responseCode || 0);
  if (['ETIMEDOUT', 'ECONNRESET', 'ECONNECTION', 'ESOCKET', 'EAI_AGAIN'].includes(code)) return true;
  if ([421, 450, 451, 452, 429].includes(respCode)) return true;
  return /\b(421|450|451|429)\b|timeout|try again later|temporarily/i.test(String(err?.message || ''));
}

export async function verifyEmailConnection() {
  const transport = getTransporter();
  if (!transport) {
    return { configured: false, verified: false, message: 'SMTP credentials are not configured' };
  }
  try {
    await transport.verify();
    return { configured: true, verified: true, host: env.SMTP_HOST, port: env.SMTP_PORT };
  } catch (err) {
    return { configured: true, verified: false, error: err.message };
  }
}

async function ensureQuotaDoc(dateKey) {
  const existing = await EmailQuota.findOne({ dateKey }).lean();
  if (existing) return existing;

  const dayStart = new Date(`${dateKey}T00:00:00.000+05:30`);
  const alreadySentCount = await Notification.countDocuments({
    channel: 'email',
    status: 'sent',
    createdAt: { $gte: dayStart }
  });

  await EmailQuota.updateOne(
    { dateKey },
    { $setOnInsert: { dateKey, reservedCount: alreadySentCount, sentCount: alreadySentCount, rolledBackCount: 0 } },
    { upsert: true }
  );
  return EmailQuota.findOne({ dateKey }).lean();
}

export async function reserveDailyQuotaSlot(dateKey = formatISTDate()) {
  const limit = Number(env.EMAIL_DAILY_LIMIT || 450);
  await ensureQuotaDoc(dateKey);
  const updated = await EmailQuota.findOneAndUpdate(
    { dateKey, reservedCount: { $lt: limit } },
    { $inc: { reservedCount: 1 } },
    { returnDocument: 'after' }
  ).lean();

  return {
    reserved: Boolean(updated),
    dateKey,
    limit,
    reservedCount: updated ? updated.reservedCount : limit
  };
}

export async function rollbackDailyQuotaSlot(dateKey = formatISTDate()) {
  if (!dateKey) return null;
  return EmailQuota.findOneAndUpdate(
    { dateKey, reservedCount: { $gt: 0 } },
    { $inc: { reservedCount: -1, rolledBackCount: 1 } },
    { returnDocument: 'after' }
  ).lean();
}

export async function getDailyEmailUsage(dateKey = formatISTDate()) {
  const doc = await ensureQuotaDoc(dateKey);
  const limit = Number(env.EMAIL_DAILY_LIMIT || 450);
  const reservedCount = Number(doc?.reservedCount || 0);
  return {
    dateKey,
    sentLast24h: reservedCount,
    reservedCount,
    sentCount: Number(doc?.sentCount || 0),
    rolledBackCount: Number(doc?.rolledBackCount || 0),
    configuredSoftLimit: limit,
    remaining: Math.max(0, limit - reservedCount),
    nearLimit: reservedCount >= Math.floor(limit * 0.85),
    limitReached: reservedCount >= limit
  };
}

async function resolveAttachmentsForJob(job, ephemeralAttachments = []) {
  if (Array.isArray(ephemeralAttachments) && ephemeralAttachments.length) {
    return ephemeralAttachments;
  }
  if (job?.attachmentSpec?.kind === 'order_invoice' && job.attachmentSpec.orderId) {
    const order = await Order.findById(job.attachmentSpec.orderId).lean();
    if (order) {
      const items = await OrderItem.find({ order: order._id }).lean();
      const pdfBuffer = await buildOrderInvoicePdfBuffer(order, items);
      return [
        {
          filename: `ASTAR-Invoice-${order.orderNumber}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf'
        }
      ];
    }
  }
  if (job?.metadata?.inlinePdfBase64 && job?.metadata?.invoiceFilename) {
    return [
      {
        filename: job.metadata.invoiceFilename,
        content: Buffer.from(job.metadata.inlinePdfBase64, 'base64'),
        contentType: 'application/pdf'
      }
    ];
  }
  return [];
}

/**
 * Enqueues an email into MongoDB EmailJob outbox with atomic dedupeKey and atomic daily quota reservation.
 * Never executes SMTP I/O inline inside HTTP/webhook request lifecycle unless processed explicitly.
 */
export async function enqueueEmail({
  to,
  subject,
  html,
  text = '',
  replyTo = '',
  templateName = 'transactional',
  dedupeKey = '',
  attachmentSpec = { kind: 'none' },
  metadata = {},
  maxAttempts = 3
}) {
  const cleanRecipient = stripHeaderNewlines(to).toLowerCase();
  const cleanSubject = stripHeaderNewlines(subject);
  const cleanReplyTo = stripHeaderNewlines(replyTo || env.EMAIL_REPLY_TO || env.SMTP_USER || '');
  const cleanDedupeKey = String(dedupeKey || '').trim();

  if (!cleanRecipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanRecipient)) {
    logger.warn('Email enqueue skipped due to invalid recipient format', { templateName });
    return { queued: false, sent: false, configured: env.isSmtpConfigured, error: 'Invalid recipient email address' };
  }

  const transportAvailable = Boolean(testTransporterOverride || env.isSmtpConfigured);
  const metaClean = { ...metadata, ...(cleanDedupeKey ? { dedupeKey: cleanDedupeKey } : {}) };

  if (!transportAvailable) {
    try {
      const job = await EmailJob.create({
        to: cleanRecipient,
        replyTo: cleanReplyTo,
        subject: cleanSubject,
        html,
        text: text || cleanSubject,
        templateName,
        ...(cleanDedupeKey ? { dedupeKey: cleanDedupeKey } : {}),
        attachmentSpec,
        metadata: metaClean,
        status: 'failed',
        lastError: 'SMTP not configured',
        maxAttempts,
        auditEvents: [{ status: 'skipped_unconfigured', message: 'SMTP not configured', attempt: 0 }]
      });
      await Notification.create({
        channel: 'email',
        recipient: cleanRecipient,
        templateName,
        subject: cleanSubject,
        message: text || cleanSubject,
        status: 'skipped_unconfigured',
        metadata: { ...metaClean, emailJobId: String(job._id) }
      });
      return { queued: false, sent: false, configured: false, jobId: String(job._id) };
    } catch (err) {
      if (err?.code === 11000 && cleanDedupeKey) {
        const existing = await EmailJob.findOne({ dedupeKey: cleanDedupeKey }).select('_id status').lean();
        return { queued: false, sent: false, duplicatePrevented: true, configured: false, jobId: existing ? String(existing._id) : '' };
      }
      throw err;
    }
  }

  // Reserve daily quota slot atomically BEFORE persisting active pending job
  const dateKey = formatISTDate();
  const reservation = await reserveDailyQuotaSlot(dateKey);
  if (!reservation.reserved) {
    const limitMsg = `Daily email soft cap (${reservation.limit}/24h) reached to protect Gmail SMTP reputation`;
    try {
      const job = await EmailJob.create({
        to: cleanRecipient,
        replyTo: cleanReplyTo,
        subject: cleanSubject,
        html,
        text: text || cleanSubject,
        templateName,
        ...(cleanDedupeKey ? { dedupeKey: cleanDedupeKey } : {}),
        attachmentSpec,
        metadata: { ...metaClean, quotaBlocked: true },
        status: 'failed',
        lastError: limitMsg,
        quotaDateKey: dateKey,
        quotaReserved: false,
        maxAttempts,
        auditEvents: [{ status: 'failed', message: limitMsg, attempt: 0 }]
      });
      await Notification.create({
        channel: 'email',
        recipient: cleanRecipient,
        templateName,
        subject: cleanSubject,
        message: text || cleanSubject,
        status: 'failed',
        error: limitMsg,
        metadata: { ...metaClean, quotaBlocked: true, emailJobId: String(job._id) }
      });
      logger.error(limitMsg, { to: cleanRecipient, templateName });
      return { queued: false, sent: false, configured: true, quotaExceeded: true, error: limitMsg, jobId: String(job._id) };
    } catch (err) {
      if (err?.code === 11000 && cleanDedupeKey) {
        const existing = await EmailJob.findOne({ dedupeKey: cleanDedupeKey }).select('_id').lean();
        return { queued: true, duplicatePrevented: true, configured: true, jobId: existing ? String(existing._id) : '' };
      }
      throw err;
    }
  }

  // Persist EmailJob atomically; unique partial index on dedupeKey blocks concurrent duplicates
  try {
    const job = await EmailJob.create({
      to: cleanRecipient,
      replyTo: cleanReplyTo,
      subject: cleanSubject,
      html,
      text: text || cleanSubject,
      templateName,
      ...(cleanDedupeKey ? { dedupeKey: cleanDedupeKey } : {}),
      attachmentSpec,
      metadata: metaClean,
      status: 'pending',
      nextRunAt: new Date(),
      maxAttempts,
      quotaDateKey: dateKey,
      quotaReserved: true,
      auditEvents: [{ status: 'pending', message: 'Enqueued in persistent outbox', attempt: 0 }]
    });

    await Notification.create({
      channel: 'email',
      recipient: cleanRecipient,
      templateName,
      subject: cleanSubject,
      message: text || cleanSubject,
      status: 'queued',
      metadata: { ...metaClean, emailJobId: String(job._id) }
    });

    return { queued: true, sent: false, configured: true, jobId: String(job._id), quotaDateKey: dateKey };
  } catch (err) {
    // Roll back quota slot immediately if dedupeKey collided or insert failed
    await rollbackDailyQuotaSlot(dateKey);
    if (err?.code === 11000 && cleanDedupeKey) {
      const existing = await EmailJob.findOne({ dedupeKey: cleanDedupeKey }).select('_id status providerMessageId').lean();
      return {
        queued: true,
        sent: existing?.status === 'sent',
        duplicatePrevented: true,
        configured: true,
        jobId: existing ? String(existing._id) : '',
        messageId: existing?.providerMessageId || ''
      };
    }
    throw err;
  }
}

async function syncNotificationForJob(job, updateFields) {
  await Notification.updateOne(
    { channel: 'email', 'metadata.emailJobId': String(job._id) },
    { $set: updateFields }
  );
}

/**
 * Executes delivery for a single claimed EmailJob with attachment regeneration, retry/backoff, and quota rollback.
 */
async function executeClaimedJob(job, ephemeralAttachments = []) {
  const transport = getTransporter();
  if (!transport) {
    const errMsg = 'SMTP credentials are not configured';
    if (job.quotaReserved && job.quotaDateKey) {
      await rollbackDailyQuotaSlot(job.quotaDateKey);
    }
    await EmailJob.updateOne(
      { _id: job._id },
      {
        $set: { status: 'failed', lastError: errMsg, leaseExpiresAt: null, quotaReserved: false },
        $push: { auditEvents: { status: 'failed', message: errMsg, attempt: job.attempts } }
      }
    );
    await syncNotificationForJob(job, { status: 'skipped_unconfigured', error: errMsg });
    return { sent: false, configured: false, error: errMsg, attempts: job.attempts };
  }

  try {
    // Ensure a quota slot is reserved if job was recovered or re-queued via admin retry
    if (!job.quotaReserved) {
      const dateKey = formatISTDate();
      const resv = await reserveDailyQuotaSlot(dateKey);
      if (!resv.reserved) {
        const limitMsg = `Daily email soft cap (${resv.limit}/24h) reached`;
        await EmailJob.updateOne(
          { _id: job._id },
          {
            $set: { status: 'failed', lastError: limitMsg, leaseExpiresAt: null },
            $push: { auditEvents: { status: 'failed', message: limitMsg, attempt: job.attempts } }
          }
        );
        await syncNotificationForJob(job, { status: 'failed', error: limitMsg });
        return { sent: false, configured: true, quotaExceeded: true, error: limitMsg, attempts: job.attempts };
      }
      job.quotaReserved = true;
      job.quotaDateKey = dateKey;
      await EmailJob.updateOne({ _id: job._id }, { $set: { quotaReserved: true, quotaDateKey: dateKey } });
    }

    const attachments = await resolveAttachmentsForJob(job, ephemeralAttachments);
    const info = await transport.sendMail({
      from: env.EMAIL_FROM,
      to: job.to,
      ...(job.replyTo ? { replyTo: job.replyTo } : {}),
      subject: job.subject,
      text: job.text || job.subject,
      html: job.html,
      ...(attachments.length ? { attachments } : {})
    });

    const msgId = info?.messageId || '';
    await EmailJob.updateOne(
      { _id: job._id },
      {
        $set: {
          status: 'sent',
          sentAt: new Date(),
          providerMessageId: msgId,
          lastError: '',
          leaseExpiresAt: null
        },
        $push: { auditEvents: { status: 'sent', message: `Relayed (${msgId || 'ok'})`, attempt: job.attempts } }
      }
    );
    await syncNotificationForJob(job, {
      status: 'sent',
      providerMessageId: msgId,
      error: '',
      'metadata.attempts': job.attempts
    });
    return { sent: true, configured: true, messageId: msgId, attempts: job.attempts, jobId: String(job._id) };
  } catch (err) {
    const transient = isTransientSmtpError(err);
    const canRetryLater = transient && job.attempts < job.maxAttempts;

    if (canRetryLater) {
      const backoffMs = env.NODE_ENV === 'test' ? 20 * job.attempts : 30000 * Math.pow(2, job.attempts - 1);
      const nextRun = new Date(Date.now() + backoffMs);
      await EmailJob.updateOne(
        { _id: job._id },
        {
          $set: {
            status: 'pending',
            nextRunAt: nextRun,
            lastError: err.message,
            leaseExpiresAt: null
          },
          $push: {
            auditEvents: {
              status: 'retry_scheduled',
              message: `Transient error (attempt ${job.attempts}/${job.maxAttempts}): ${err.message}`,
              attempt: job.attempts
            }
          }
        }
      );
      await syncNotificationForJob(job, {
        status: 'queued',
        error: err.message,
        'metadata.attempts': job.attempts
      });
      return { sent: false, retryScheduled: true, configured: true, error: err.message, attempts: job.attempts };
    }

    // Permanent failure or retries exhausted -> roll back reserved quota slot cleanly
    if (job.quotaReserved && job.quotaDateKey) {
      await rollbackDailyQuotaSlot(job.quotaDateKey);
    }

    await EmailJob.updateOne(
      { _id: job._id },
      {
        $set: {
          status: 'failed',
          lastError: err.message || 'SMTP send failure',
          leaseExpiresAt: null,
          quotaReserved: false
        },
        $push: {
          auditEvents: {
            status: 'failed',
            message: err.message || 'Permanent failure',
            attempt: job.attempts
          }
        }
      }
    );
    await syncNotificationForJob(job, {
      status: 'failed',
      error: err.message || 'SMTP send failure',
      'metadata.attempts': job.attempts
    });
    logger.error('Failed to send email job', { to: job.to, templateName: job.templateName, error: err.message });
    return { sent: false, configured: true, error: err.message, attempts: job.attempts };
  }
}

/**
 * Claims pending due jobs OR abandoned processing jobs whose lease expired after a server crash.
 */
export async function processDueEmailJobs({ limit = 10, workerId = `worker_${process.pid}` } = {}) {
  const results = [];
  const leaseMs = Number(env.EMAIL_JOB_LEASE_MS || 60000);

  for (let i = 0; i < limit; i += 1) {
    const now = new Date();
    const claimed = await EmailJob.findOneAndUpdate(
      {
        $or: [
          { status: 'pending', nextRunAt: { $lte: now } },
          { status: 'processing', leaseExpiresAt: { $lte: now } }
        ]
      },
      {
        $set: {
          status: 'processing',
          lockedAt: now,
          lockedBy: workerId,
          leaseExpiresAt: new Date(now.getTime() + leaseMs)
        },
        $inc: { attempts: 1 }
      },
      { sort: { nextRunAt: 1, createdAt: 1 }, returnDocument: 'after' }
    );

    if (!claimed) break;
    const outcome = await executeClaimedJob(claimed);
    results.push({ jobId: String(claimed._id), ...outcome });
  }

  return results;
}

/**
 * Processes a specific EmailJob immediately (supports synchronous retry testing / admin manual retry).
 */
export async function processEmailJobById(jobId, { workerId = `direct_${process.pid}`, ephemeralAttachments = [] } = {}) {
  const leaseMs = Number(env.EMAIL_JOB_LEASE_MS || 60000);
  const now = new Date();
  let lastResult = null;

  while (true) {
    const claimed = await EmailJob.findOneAndUpdate(
      {
        _id: jobId,
        $or: [
          { status: 'pending' },
          { status: 'processing', leaseExpiresAt: { $lte: now } }
        ]
      },
      {
        $set: {
          status: 'processing',
          lockedAt: new Date(),
          lockedBy: workerId,
          leaseExpiresAt: new Date(Date.now() + leaseMs)
        },
        $inc: { attempts: 1 }
      },
      { returnDocument: 'after' }
    );

    if (!claimed) {
      const existing = await EmailJob.findById(jobId).lean();
      if (!existing) return { sent: false, error: 'Email job not found' };
      if (existing.status === 'sent') {
        return { sent: true, configured: true, messageId: existing.providerMessageId, attempts: existing.attempts };
      }
      return lastResult || { sent: false, configured: true, error: existing.lastError || 'Job locked' };
    }

    lastResult = await executeClaimedJob(claimed, ephemeralAttachments);
    if (!lastResult.retryScheduled) {
      return lastResult;
    }
    // Wait short backoff only during direct synchronous flush (not webhook paths)
    const waitMs = env.NODE_ENV === 'test' ? 20 : 400 * claimed.attempts;
    await new Promise((r) => setTimeout(r, waitMs));
  }
}

export async function retryFailedEmailJob(jobId) {
  const job = await EmailJob.findById(jobId);
  if (!job) return null;
  if (job.status === 'sent') {
    return { alreadySent: true, job };
  }

  job.status = 'pending';
  job.attempts = 0;
  job.nextRunAt = new Date();
  job.leaseExpiresAt = null;
  job.lastError = '';
  job.auditEvents.push({ status: 'manual_retry', message: 'Re-queued manually by admin', attempt: 0 });
  await job.save();

  await syncNotificationForJob(job, { status: 'queued', error: '' });
  const delivery = await processEmailJobById(job._id);
  const refreshed = await EmailJob.findById(job._id).lean();
  return { job: refreshed, delivery };
}

/**
 * Primary API for services & controllers.
 * - Default (`awaitDelivery: false` for webhooks/background events): enqueues atomically (<15ms) and returns without blocking on SMTP.
 * - `awaitDelivery: true` (for interactive verification/direct sends/unit assertions): enqueues atomically AND flushes immediately.
 */
export async function sendEmail({
  to,
  subject,
  html,
  text = '',
  replyTo = '',
  templateName = 'transactional',
  dedupeKey = '',
  attachmentSpec = { kind: 'none' },
  metadata = {},
  attachments = [],
  maxRetries = 2,
  awaitDelivery = true
}) {
  const enqueued = await enqueueEmail({
    to,
    subject,
    html,
    text,
    replyTo,
    templateName,
    dedupeKey,
    attachmentSpec,
    metadata,
    maxAttempts: Math.max(1, Number(maxRetries || 0) + 1)
  });

  if (!enqueued.queued || enqueued.duplicatePrevented || !enqueued.jobId || !awaitDelivery) {
    return enqueued;
  }

  return processEmailJobById(enqueued.jobId, { ephemeralAttachments: attachments });
}

function buildBrandedLayout({ eyebrow, heading, bodyHtml }) {
  const supportEmail = escapeHtml(env.SMTP_USER || 'astarperfumes01@gmail.com');
  return `
    <div style="margin:0;padding:24px 12px;background-color:#F8F6F1;font-family:'Helvetica Neue',Arial,sans-serif;color:#111111;">
      <div style="max-width:620px;margin:0 auto;background:#FFFFFF;border:1px solid #E8E3DA;border-radius:16px;overflow:hidden;">
        <div style="background:#111111;padding:26px 32px;text-align:center;border-bottom:3px solid #C6A46A;">
          <div style="font-family:Georgia,serif;letter-spacing:5px;font-size:22px;color:#FFFFFF;font-weight:600;">ASTAR PERFUME</div>
          <div style="font-size:10px;letter-spacing:3px;color:#C6A46A;margin-top:6px;text-transform:uppercase;">Discover Your Signature Scent</div>
        </div>
        <div style="padding:28px 32px;">
          <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#9E7E49;margin:0 0 6px;font-weight:600;">${escapeHtml(eyebrow)}</p>
          <h1 style="font-family:Georgia,serif;font-weight:400;font-size:26px;margin:0 0 14px;color:#111111;">${heading}</h1>
          ${bodyHtml}
        </div>
        <div style="background:#111111;color:#A6A096;padding:16px 32px;text-align:center;font-size:11px;">
          ASTAR PERFUME • Customer Care: <a href="mailto:${supportEmail}" style="color:#C6A46A;text-decoration:none;">${supportEmail}</a>
        </div>
      </div>
    </div>
  `;
}

export async function sendOrderConfirmationEmail(order, items = [], { awaitDelivery = true } = {}) {
  const fmt = (val) =>
    `₹${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const itemRows = items
    .map(
      (i) =>
        `<tr>
          <td style="padding:12px 10px;border-bottom:1px solid #EFECE6;color:#111111;">
            <div style="font-weight:600;font-size:13px;">${escapeHtml(i.brandName)} — ${escapeHtml(i.productName)}</div>
            <div style="font-size:11px;color:#777777;margin-top:2px;">Size: ${escapeHtml(i.sizeLabel)}</div>
          </td>
          <td style="padding:12px 10px;border-bottom:1px solid #EFECE6;text-align:center;font-size:13px;color:#111111;">${Number(i.quantity || 1)}</td>
          <td style="padding:12px 10px;border-bottom:1px solid #EFECE6;text-align:right;font-size:13px;font-weight:600;color:#111111;">${fmt(i.lineTotal)}</td>
        </tr>`
    )
    .join('');

  const showGst = Boolean(order.gstEnabled && order.taxAmount > 0);
  const addr = order.shippingAddress || {};
  const invoiceFilename = `ASTAR-Invoice-${order.orderNumber}.pdf`;

  let attachments = [];
  let hasInvoicePdf = Boolean(order._id);
  if (!order._id) {
    // Plain-object unit test fallback: pre-render buffer if order is not persisted in DB
    try {
      const pdfBuffer = await buildOrderInvoicePdfBuffer(order, items);
      attachments = [{ filename: invoiceFilename, content: pdfBuffer, contentType: 'application/pdf' }];
      hasInvoicePdf = true;
    } catch (pdfErr) {
      logger.error('Could not build PDF invoice buffer', { orderNumber: order.orderNumber, error: pdfErr.message });
    }
  }

  const bodyHtml = `
    <p style="font-size:14px;line-height:1.6;color:#4A443B;margin:0 0 22px;">
      Your payment has been verified and our Mumbai studio is preparing your factory-sealed fragrances for insured express dispatch.
      ${hasInvoicePdf ? 'Your official <strong>PDF Tax Invoice</strong> is attached to this email.' : ''}
    </p>
    <table style="width:100%;background:#F8F6F1;border:1px solid #E8E3DA;border-radius:10px;padding:12px 16px;margin-bottom:22px;font-size:12px;">
      <tr>
        <td style="padding:4px 0;color:#777777;">Order Number</td>
        <td style="padding:4px 0;text-align:right;font-weight:700;color:#111111;">${escapeHtml(order.orderNumber)}</td>
      </tr>
      <tr>
        <td style="padding:4px 0;color:#777777;">Order Date (IST)</td>
        <td style="padding:4px 0;text-align:right;color:#111111;">${escapeHtml(formatISTDateTime(order.placedAt || new Date()))}</td>
      </tr>
      <tr>
        <td style="padding:4px 0;color:#777777;">Payment Reference</td>
        <td style="padding:4px 0;text-align:right;font-family:monospace;color:#111111;">${escapeHtml(order.razorpayPaymentId || 'Verified')}</td>
      </tr>
    </table>
    <table style="width:100%;border-collapse:collapse;margin-bottom:18px;">
      <thead>
        <tr style="border-bottom:2px solid #111111;font-size:11px;text-transform:uppercase;letter-spacing:1.2px;color:#777777;">
          <th style="padding:10px;text-align:left;">Fragrance</th>
          <th style="padding:10px;text-align:center;">Qty</th>
          <th style="padding:10px;text-align:right;">Total</th>
        </tr>
      </thead>
      <tbody>${itemRows}</tbody>
    </table>
    <table style="width:100%;font-size:13px;color:#4A443B;margin-bottom:22px;">
      <tr><td style="padding:4px 0;">Subtotal</td><td style="padding:4px 0;text-align:right;">${fmt(order.subtotal)}</td></tr>
      ${order.discountAmount > 0 ? `<tr><td style="padding:4px 0;color:#047857;">Discount (${escapeHtml(order.couponCode || 'Promo')})</td><td style="padding:4px 0;text-align:right;color:#047857;">-${fmt(order.discountAmount)}</td></tr>` : ''}
      <tr><td style="padding:4px 0;">Shipping</td><td style="padding:4px 0;text-align:right;">${order.shippingCharge === 0 ? 'Complimentary' : fmt(order.shippingCharge)}</td></tr>
      ${showGst ? `<tr><td style="padding:4px 0;">${order.taxInclusive === false ? 'GST' : 'Included GST'} (${Number(order.taxRate || 18)}%)</td><td style="padding:4px 0;text-align:right;">${fmt(order.taxAmount)}</td></tr>` : ''}
      <tr><td style="padding:10px 0 0;border-top:2px solid #111111;font-size:16px;font-weight:700;color:#111111;">Total Paid</td><td style="padding:10px 0 0;border-top:2px solid #111111;text-align:right;font-size:16px;font-weight:700;color:#111111;">${fmt(order.totalAmount)}</td></tr>
    </table>
    <div style="background:#F8F6F1;border:1px solid #E8E3DA;border-radius:10px;padding:14px 16px;font-size:12px;color:#4A443B;margin-bottom:22px;">
      <div style="font-weight:700;color:#111111;margin-bottom:4px;">Delivery Address</div>
      <div>${escapeHtml(addr.fullName || '')}</div>
      <div>${escapeHtml(addr.line1 || '')}${addr.line2 ? `, ${escapeHtml(addr.line2)}` : ''}</div>
      <div>${escapeHtml(addr.city || '')}, ${escapeHtml(addr.state || '')} — ${escapeHtml(addr.pincode || '')}</div>
      <div>Phone: ${escapeHtml(addr.phone || order.customerPhone || '')}</div>
    </div>
    <div style="text-align:center;margin:24px 0;">
      <a href="${escapeHtml(env.FRONTEND_URL)}/track-order?orderNumber=${encodeURIComponent(order.orderNumber)}&contact=${encodeURIComponent(order.customerEmail || '')}" style="display:inline-block;background:#111111;color:#FFFFFF;text-decoration:none;padding:12px 28px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;">
        Track Your Order
      </a>
    </div>
    <div style="border-top:1px solid #EFECE6;padding-top:16px;font-size:11px;line-height:1.55;color:#777777;">
      <strong style="color:#111111;">No-Return Policy:</strong> Due to hygiene and fragrance seal integrity, opened or unsealed bottles cannot be returned. For damaged, wrong, missing, or defective deliveries, raise a claim within 48 hours of delivery with unboxing photos.
    </div>
  `;

  const html = buildBrandedLayout({
    eyebrow: 'Order Confirmed',
    heading: `Thank you, ${escapeHtml(addr.fullName || 'Valued Client')}.`,
    bodyHtml
  });

  return sendEmail({
    to: order.customerEmail,
    subject: `Order Confirmed — ${order.orderNumber} | Astar Perfume`,
    html,
    text: `Thank you for your Astar Perfume order ${order.orderNumber}. Total paid: ${fmt(order.totalAmount)}. Your PDF invoice is attached.`,
    templateName: 'order_confirmation',
    dedupeKey: `order_confirmation:${order.orderNumber}`,
    attachmentSpec: order._id
      ? { kind: 'order_invoice', orderId: order._id, orderNumber: order.orderNumber }
      : { kind: 'none' },
    metadata: {
      orderNumber: order.orderNumber,
      hasInvoicePdf,
      invoiceFilename
    },
    attachments,
    awaitDelivery
  });
}

export async function sendOrderStatusEmail(order, { status, note = '', shipment = null, awaitDelivery = true } = {}) {
  if (!order?.customerEmail || !status) return { sent: false, skipped: true };
  const addr = order.shippingAddress || {};
  const awb = shipment?.awbCode || '';
  const courier = shipment?.courierName || '';
  const trackUrl =
    shipment?.trackingUrl ||
    `${env.FRONTEND_URL}/track-order?orderNumber=${encodeURIComponent(order.orderNumber)}&contact=${encodeURIComponent(order.customerEmail)}`;

  const statusKey = String(status).toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const templateName = `order_status_${statusKey}`;
  const dedupeKey = `${templateName}:${order.orderNumber}:${awb || 'none'}`;

  const bodyHtml = `
    <p style="font-size:14px;line-height:1.6;color:#4A443B;margin:0 0 18px;">
      Hello ${escapeHtml(addr.fullName || 'Valued Client')}, the status of your ASTAR PERFUME order <strong>${escapeHtml(order.orderNumber)}</strong> has been updated to <strong>${escapeHtml(status)}</strong>.
    </p>
    ${note ? `<p style="font-size:13px;color:#4A443B;background:#F8F6F1;border:1px solid #E8E3DA;border-radius:10px;padding:12px 16px;margin:0 0 18px;">${escapeHtml(note)}</p>` : ''}
    ${
      awb
        ? `<table style="width:100%;background:#F8F6F1;border:1px solid #E8E3DA;border-radius:10px;padding:12px 16px;margin-bottom:20px;font-size:12px;">
            <tr><td style="padding:4px 0;color:#777777;">Courier Partner</td><td style="padding:4px 0;text-align:right;font-weight:700;">${escapeHtml(courier || 'Express Courier')}</td></tr>
            <tr><td style="padding:4px 0;color:#777777;">AWB Tracking Number</td><td style="padding:4px 0;text-align:right;font-family:monospace;font-weight:700;">${escapeHtml(awb)}</td></tr>
          </table>`
        : ''
    }
    <div style="text-align:center;margin:22px 0;">
      <a href="${escapeHtml(trackUrl)}" style="display:inline-block;background:#111111;color:#FFFFFF;text-decoration:none;padding:12px 28px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;">
        Track Shipment
      </a>
    </div>
  `;

  const html = buildBrandedLayout({
    eyebrow: 'Order Dispatch Update',
    heading: `Order ${escapeHtml(order.orderNumber)}: ${escapeHtml(status)}`,
    bodyHtml
  });

  return sendEmail({
    to: order.customerEmail,
    subject: `Order ${order.orderNumber} is ${status} | Astar Perfume`,
    html,
    text: `Your Astar Perfume order ${order.orderNumber} status is now ${status}.${awb ? ` Courier: ${courier}. AWB: ${awb}.` : ''} Track: ${trackUrl}`,
    templateName,
    dedupeKey,
    metadata: { orderNumber: order.orderNumber, status, awbCode: awb },
    awaitDelivery
  });
}

export async function sendRefundConfirmationEmail(
  order,
  { refundAmount, refundId = '', reason = '', awaitDelivery = true } = {}
) {
  if (!order?.customerEmail) return { sent: false, skipped: true };
  const addr = order.shippingAddress || {};
  const amountStr = `₹${Number(refundAmount || order.totalAmount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;

  const bodyHtml = `
    <p style="font-size:14px;line-height:1.6;color:#4A443B;margin:0 0 18px;">
      Hello ${escapeHtml(addr.fullName || 'Valued Client')}, a refund of <strong>${amountStr}</strong> has been processed for your order <strong>${escapeHtml(order.orderNumber)}</strong>.
    </p>
    <table style="width:100%;background:#F8F6F1;border:1px solid #E8E3DA;border-radius:10px;padding:12px 16px;margin-bottom:20px;font-size:12px;">
      <tr><td style="padding:4px 0;color:#777777;">Order Number</td><td style="padding:4px 0;text-align:right;font-weight:700;">${escapeHtml(order.orderNumber)}</td></tr>
      <tr><td style="padding:4px 0;color:#777777;">Refunded Amount</td><td style="padding:4px 0;text-align:right;font-weight:700;color:#047857;">${amountStr}</td></tr>
      ${refundId ? `<tr><td style="padding:4px 0;color:#777777;">Refund Reference</td><td style="padding:4px 0;text-align:right;font-family:monospace;">${escapeHtml(refundId)}</td></tr>` : ''}
      ${reason ? `<tr><td style="padding:4px 0;color:#777777;">Note</td><td style="padding:4px 0;text-align:right;">${escapeHtml(reason)}</td></tr>` : ''}
    </table>
    <p style="font-size:12px;color:#777777;line-height:1.6;">Depending on your bank or UPI provider, refunds reflect in 3–7 business days.</p>
  `;

  const html = buildBrandedLayout({
    eyebrow: 'Refund Processed',
    heading: `Refund Confirmed — ${escapeHtml(order.orderNumber)}`,
    bodyHtml
  });

  return sendEmail({
    to: order.customerEmail,
    subject: `Refund Processed (${amountStr}) — ${order.orderNumber} | Astar Perfume`,
    html,
    text: `Your refund of ${amountStr} for Astar Perfume order ${order.orderNumber} (${refundId || 'Processed'}) has been initiated. Funds credit within 3-7 business days.`,
    templateName: 'refund_confirmation',
    dedupeKey: `refund:${order.orderNumber}:${refundId || refundAmount}`,
    metadata: { orderNumber: order.orderNumber, refundAmount, refundId },
    awaitDelivery
  });
}
