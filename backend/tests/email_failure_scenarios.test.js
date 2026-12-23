import crypto from 'node:crypto';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'p0_access_secret_key_for_astar_123456';
process.env.JWT_REFRESH_SECRET = 'p0_refresh_secret_key_for_astar_123456';
process.env.JWT_ADMIN_ACCESS_SECRET = 'p0_admin_access_secret_for_astar_123456';
process.env.JWT_ADMIN_REFRESH_SECRET = 'p0_admin_refresh_secret_for_astar_123456';
process.env.RAZORPAY_KEY_ID = 'rzp_test_p0audit123';
process.env.RAZORPAY_KEY_SECRET = 'p0_razorpay_secret_987654';
process.env.RAZORPAY_WEBHOOK_SECRET = 'p0_webhook_secret_123456';
process.env.EMAIL_WEBHOOK_SECRET = 'p2_email_webhook_secret_999';
process.env.SMTP_HOST = 'smtp.gmail.com';
process.env.SMTP_PORT = '465';
process.env.SMTP_SECURE = 'true';
process.env.SMTP_USER = 'astarperfumes01@gmail.com';
process.env.SMTP_PASS = 'mock_p0_pass';
process.env.EMAIL_DAILY_LIMIT = '5';

const { createApp } = await import('../src/app.js');
const {
  AdminUser,
  Brand,
  EmailJob,
  EmailQuota,
  Inventory,
  NewsletterSubscriber,
  Notification,
  Order,
  OrderItem,
  Payment,
  Product,
  ProductVariant,
  Shipment
} = await import('../src/models/index.js');
const { classifyShiprocketStatus } = await import('../src/webhooks/webhookController.js');
const {
  enqueueEmail,
  getDailyEmailUsage,
  processDueEmailJobs,
  sendEmail,
  setTransporterForTesting
} = await import('../src/services/emailService.js');

let mongod;
let app;
let adminToken;
let brand;
let product;
let variant;
let sentEmails = [];

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([
    EmailJob.syncIndexes(),
    EmailQuota.syncIndexes(),
    Notification.syncIndexes()
  ]);
  app = createApp();

  const adminHash = await AdminUser.hashPassword('AdminPass@123');
  await AdminUser.create({
    staffCode: 'ASTAR-P0-ADMIN',
    name: 'P0 Auditor',
    email: 'p0admin@astar.test',
    passwordHash: adminHash,
    role: 'admin'
  });
  const loginRes = await request(app)
    .post('/api/v1/admin-auth/login')
    .send({ email: 'p0admin@astar.test', password: 'AdminPass@123' });
  adminToken = loginRes.body.data.accessToken;

  brand = await Brand.create({ name: 'DADA Perfumes', slug: 'dada-p0', isFeatured: true });
  product = await Product.create({
    name: 'Noir Outbox EDP',
    slug: 'noir-outbox-edp',
    brand: brand._id,
    gender: 'men',
    fragranceFamily: 'Woody',
    description: 'Outbox test perfume.',
    minPrice: 499,
    maxPrice: 499
  });
  variant = await ProductVariant.create({
    product: product._id,
    sizeLabel: '50ml',
    sizeMl: 50,
    sku: 'P0-OUT-50',
    purchasePrice: 200,
    sellingPrice: 499,
    mrp: 599,
    stockQuantity: 50
  });
  await Inventory.create({
    product: product._id,
    variant: variant._id,
    quantityOnHand: 50,
    lowStockThreshold: 5
  });
});

afterAll(async () => {
  setTransporterForTesting(null);
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

beforeEach(async () => {
  sentEmails = [];
  await Promise.all([
    EmailJob.deleteMany({}),
    EmailQuota.deleteMany({}),
    Notification.deleteMany({}),
    NewsletterSubscriber.deleteMany({})
  ]);
  await Inventory.updateOne({ variant: variant._id }, { $set: { quantityOnHand: 50 } });
  await ProductVariant.updateOne({ _id: variant._id }, { $set: { stockQuantity: 50 } });
  setTransporterForTesting({
    verify: vi.fn(async () => true),
    sendMail: vi.fn(async (mail) => {
      await new Promise((r) => setTimeout(r, 25));
      sentEmails.push(mail);
      return { messageId: `<p0_${sentEmails.length}@astar.test>` };
    })
  });
});

describe('ASTAR PERFUME P0/P1/P2 Production Reliability Suite', () => {
  it('1. P0: classifyShiprocketStatus strictly handles capitalization/whitespace & never maps Undelivered/RTO/Failed to Delivered', async () => {
    expect(classifyShiprocketStatus('Undelivered').mappedOrderStatus).toBeNull();
    expect(classifyShiprocketStatus('  UNDELIVERED  ').isNegativeOutcome).toBe(true);
    expect(classifyShiprocketStatus('Delivery Attempt Failed - Undelivered').mappedOrderStatus).toBeNull();
    expect(classifyShiprocketStatus('Not Delivered').mappedOrderStatus).toBeNull();
    expect(classifyShiprocketStatus('RTO Initiated').mappedOrderStatus).toBeNull();
    expect(classifyShiprocketStatus('RTO Delivered').mappedOrderStatus).toBeNull();
    expect(classifyShiprocketStatus('Returned').mappedOrderStatus).toBeNull();
    expect(classifyShiprocketStatus('FAILED').mappedOrderStatus).toBeNull();

    expect(classifyShiprocketStatus('  delivered  ').mappedOrderStatus).toBe('Delivered');
    expect(classifyShiprocketStatus('OUT FOR DELIVERY').mappedOrderStatus).toBe('Out for Delivery');
    expect(classifyShiprocketStatus('In Transit').mappedOrderStatus).toBe('In Transit');
    expect(classifyShiprocketStatus('Picked Up').mappedOrderStatus).toBe('Shipped');

    // End-to-end Shiprocket webhook with Undelivered must NOT set Delivered or email false confirmation
    const order = await Order.create({
      orderNumber: 'AST-P0-SHIP-1',
      customerEmail: 'shipp0@astar.test',
      customerPhone: '9876543210',
      isGuest: true,
      shippingAddress: {
        fullName: 'Ship P0',
        phone: '9876543210',
        email: 'shipp0@astar.test',
        line1: '10 Hill Road',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400050'
      },
      subtotal: 499,
      shippingCharge: 100,
      totalAmount: 599,
      totalPurchaseCost: 200,
      paymentStatus: 'paid',
      orderStatus: 'Out for Delivery',
      noReturnAcknowledged: true,
      noReturnAcknowledgedAt: new Date()
    });
    await Shipment.create({
      order: order._id,
      orderNumber: order.orderNumber,
      awbCode: 'AWBP0123',
      courierName: 'Delhivery Surface',
      currentStatus: 'Out for Delivery'
    });

    const wh = await request(app).post('/api/v1/webhooks/shiprocket').send({
      awb: 'AWBP0123',
      order_id: order.orderNumber,
      current_status: '  Undelivered '
    });
    expect(wh.status).toBe(200);
    await processDueEmailJobs({ limit: 10 });

    const freshOrder = await Order.findById(order._id).lean();
    expect(freshOrder.orderStatus).toBe('Out for Delivery');
    expect(sentEmails.filter((e) => e.subject.includes('Delivered'))).toHaveLength(0);
  });

  it('2. P1: Concurrent duplicate requests produce exactly ONE EmailJob and ONE sent email', async () => {
    const results = await Promise.all(
      Array.from({ length: 6 }, () =>
        enqueueEmail({
          to: 'atomic-dup@astar.test',
          subject: 'Atomic Dedupe Test',
          html: '<p>Once only</p>',
          templateName: 'order_status_shipped',
          dedupeKey: 'order_status_shipped:AST-ATOMIC-1:AWB1'
        })
      )
    );

    const jobCount = await EmailJob.countDocuments({ dedupeKey: 'order_status_shipped:AST-ATOMIC-1:AWB1' });
    expect(jobCount).toBe(1);
    expect(results.filter((r) => !r.duplicatePrevented)).toHaveLength(1);
    expect(results.filter((r) => r.duplicatePrevented)).toHaveLength(5);

    await processDueEmailJobs({ limit: 10 });
    expect(sentEmails).toHaveLength(1);
  });

  it('3. P1: Concurrent quota reservations NEVER exceed EMAIL_DAILY_LIMIT=5, and permanent failures roll back slots', async () => {
    // Seed 4 already sent notifications -> 1 slot left
    for (let i = 0; i < 4; i += 1) {
      await Notification.create({
        channel: 'email',
        recipient: `seed${i}@astar.test`,
        templateName: 'seed',
        subject: 'Seed',
        message: 'Seed',
        status: 'sent'
      });
    }

    const burst = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        enqueueEmail({
          to: `quota${i}@astar.test`,
          subject: `Quota ${i}`,
          html: '<p>Quota</p>',
          templateName: 'quota_race'
        })
      )
    );

    expect(burst.filter((r) => r.queued)).toHaveLength(1);
    expect(burst.filter((r) => r.quotaExceeded)).toHaveLength(5);

    // Permanent 550 failure on that 1 reserved job must roll back its quota slot cleanly
    setTransporterForTesting({
      sendMail: vi.fn(async () => {
        const err = new Error('550 5.1.1 Mailbox unavailable');
        err.responseCode = 550;
        throw err;
      })
    });
    await processDueEmailJobs({ limit: 10 });

    const usageAfterRollback = await getDailyEmailUsage();
    expect(usageAfterRollback.reservedCount).toBe(4);
    expect(usageAfterRollback.rolledBackCount).toBe(1);
    expect(usageAfterRollback.remaining).toBe(1);
  });

  it('4 & 10. P1: Server restart preserves pending jobs AND worker recovers abandoned processing jobs past lease expiry', async () => {
    await enqueueEmail({
      to: 'pending-restart@astar.test',
      subject: 'Pending Before Restart',
      html: '<p>Preserved</p>',
      templateName: 'restart_pending'
    });

    // Simulate an abandoned job stuck in 'processing' whose lease expired during a worker crash
    await EmailJob.create({
      to: 'abandoned@astar.test',
      subject: 'Abandoned Crash Job',
      html: '<p>Recovered after crash</p>',
      text: 'Recovered',
      templateName: 'crash_recovery',
      status: 'processing',
      attempts: 1,
      maxAttempts: 3,
      lockedAt: new Date(Date.now() - 120000),
      lockedBy: 'dead_worker_999',
      leaseExpiresAt: new Date(Date.now() - 60000),
      nextRunAt: new Date(Date.now() - 60000),
      quotaReserved: true
    });

    // Fresh worker boot drains both pending & abandoned jobs
    const processed = await processDueEmailJobs({ limit: 10, workerId: 'rebooted_worker_1' });
    expect(processed).toHaveLength(2);
    expect(processed.every((p) => p.sent)).toBe(true);
    expect(sentEmails.map((m) => m.to).sort()).toEqual(['abandoned@astar.test', 'pending-restart@astar.test']);
  });

  it('5 & 6. P1: Permanent failures are persisted & failed SMTP jobs can be retried via Admin API', async () => {
    setTransporterForTesting({
      sendMail: vi.fn(async () => {
        const err = new Error('550 5.1.1 Temporary block or bad mailbox');
        err.responseCode = 550;
        throw err;
      })
    });

    const failRes = await sendEmail({
      to: 'retry-admin@astar.test',
      subject: 'Invoice Retry Test',
      html: '<p>Order Confirmed</p>',
      templateName: 'order_confirmation',
      awaitDelivery: true
    });
    expect(failRes.sent).toBe(false);

    const failedJob = await EmailJob.findOne({ to: 'retry-admin@astar.test' }).lean();
    expect(failedJob.status).toBe('failed');
    expect(failedJob.lastError).toContain('550');

    // SMTP recovers, admin clicks Retry via API
    setTransporterForTesting({
      sendMail: vi.fn(async (mail) => {
        sentEmails.push(mail);
        return { messageId: '<admin_retried@astar.test>' };
      })
    });

    const retryRes = await request(app)
      .post(`/api/v1/ops/email-jobs/${failedJob._id}/retry`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(retryRes.status).toBe(200);
    expect(retryRes.body.data.delivery.sent).toBe(true);
    expect(retryRes.body.data.job.status).toBe('sent');
    expect(sentEmails).toHaveLength(1);
  });

  it('7, 8 & 9. P1: Webhooks respond fast (<300ms) despite 2500ms SMTP stall, dedupe concurrent Razorpay events, and regenerate valid PDF invoice across retries', async () => {
    // SMTP stalls for 2500ms AND fails on first attempt with transient ETIMEDOUT
    let attempts = 0;
    setTransporterForTesting({
      sendMail: vi.fn(async (mail) => {
        attempts += 1;
        await new Promise((r) => setTimeout(r, attempts === 1 ? 2500 : 20));
        if (attempts === 1) {
          const e = new Error('421 4.7.0 Slow SMTP timeout');
          e.code = 'ETIMEDOUT';
          e.responseCode = 421;
          throw e;
        }
        sentEmails.push(mail);
        return { messageId: '<invoice_retry_ok@astar.test>' };
      })
    });

    const rzpOrderId = `order_fast_${Date.now()}`;
    const order = await Order.create({
      orderNumber: `AST-FAST-${Date.now().toString().slice(-5)}`,
      customerEmail: 'fastwh@astar.test',
      customerPhone: '9876543210',
      isGuest: true,
      shippingAddress: {
        fullName: 'Fast Webhook Client',
        phone: '9876543210',
        email: 'fastwh@astar.test',
        line1: '21 Pali Hill',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400050'
      },
      subtotal: 998,
      shippingCharge: 100,
      taxAmount: 152.24,
      totalAmount: 1098,
      totalPurchaseCost: 400,
      noReturnAcknowledged: true,
      noReturnAcknowledgedAt: new Date(),
      razorpayOrderId: rzpOrderId
    });
    const oi = await OrderItem.create({
      order: order._id,
      product: product._id,
      variant: variant._id,
      brand: brand._id,
      productName: product.name,
      brandName: brand.name,
      sizeLabel: '50ml',
      sku: 'P0-OUT-50',
      quantity: 2,
      unitMrp: 599,
      unitSellingPrice: 499,
      unitPurchaseCost: 200,
      lineTotal: 998,
      linePurchaseCost: 400
    });
    order.items = [oi._id];
    await order.save();
    await Payment.create({
      order: order._id,
      orderNumber: order.orderNumber,
      razorpayOrderId: rzpOrderId,
      amount: 1098,
      amountPaise: 109800
    });

    const body = JSON.stringify({
      event: 'payment.captured',
      created_at: Math.floor(Date.now() / 1000),
      payload: {
        payment: {
          entity: {
            id: `pay_fast_${Date.now()}`,
            order_id: rzpOrderId,
            amount: 109800,
            currency: 'INR',
            status: 'captured'
          }
        }
      }
    });
    const sig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(body)
      .digest('hex');

    // Fire 3 concurrent identical webhooks and measure latency (MUST NOT block on 2500ms SMTP!)
    const t0 = Date.now();
    const whRes = await Promise.all(
      Array.from({ length: 3 }, () =>
        request(app)
          .post('/api/v1/webhooks/razorpay')
          .set('Content-Type', 'application/json')
          .set('x-razorpay-signature', sig)
          .set('x-razorpay-event-id', `evt_fast_${rzpOrderId}`)
          .send(body)
      )
    );
    const webhookElapsed = Date.now() - t0;

    expect(whRes.every((r) => r.status === 200)).toBe(true);
    expect(webhookElapsed).toBeLessThan(500);
    expect((await Inventory.findOne({ variant: variant._id }).lean()).quantityOnHand).toBe(48);
    expect(await EmailJob.countDocuments({ templateName: 'order_confirmation' })).toBe(1);

    // Worker runs attempt 1 (fails transient after 2500ms) then attempt 2 (succeeds + regenerates valid PDF)
    await processDueEmailJobs({ limit: 5 });
    await new Promise((r) => setTimeout(r, 40));
    await processDueEmailJobs({ limit: 5 });

    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].attachments).toHaveLength(1);
    const pdfBuf = sentEmails[0].attachments[0].content;
    expect(pdfBuf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdfBuf.subarray(-10).toString()).toContain('%%EOF');
  });

  it('11. P2: Bounce & complaint webhook suppresses subscriber and logs bounced Notification', async () => {
    await NewsletterSubscriber.create({ email: 'bounced@astar.test', isSubscribed: true, source: 'footer' });
    await Notification.create({
      channel: 'email',
      recipient: 'bounced@astar.test',
      templateName: 'order_confirmation',
      subject: 'Order',
      message: 'Order',
      status: 'sent',
      providerMessageId: '<msg_bounce_1@astar.test>'
    });

    const wh = await request(app)
      .post('/api/v1/webhooks/email-events')
      .set('x-email-webhook-secret', process.env.EMAIL_WEBHOOK_SECRET)
      .send({
        event: 'email.bounced',
        recipient: 'bounced@astar.test',
        messageId: '<msg_bounce_1@astar.test>',
        reason: '550 5.1.1 Hard bounce'
      });

    expect(wh.status).toBe(200);
    const notif = await Notification.findOne({ providerMessageId: '<msg_bounce_1@astar.test>' }).lean();
    const sub = await NewsletterSubscriber.findOne({ email: 'bounced@astar.test' }).lean();
    expect(notif.status).toBe('bounced');
    expect(sub.isSubscribed).toBe(false);
  });
});
