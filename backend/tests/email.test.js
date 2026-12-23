import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.SMTP_HOST = 'smtp.gmail.com';
process.env.SMTP_PORT = '465';
process.env.SMTP_SECURE = 'true';
process.env.SMTP_USER = 'astarperfumes01@gmail.com';
process.env.SMTP_PASS = 'mock_test_app_password';
process.env.EMAIL_DAILY_LIMIT = '5';

const { EmailJob, EmailQuota, Notification } = await import('../src/models/index.js');
const {
  escapeHtml,
  getDailyEmailUsage,
  sendEmail,
  sendOrderConfirmationEmail,
  sendOrderStatusEmail,
  sendRefundConfirmationEmail,
  setTransporterForTesting,
  stripHeaderNewlines,
  verifyEmailConnection
} = await import('../src/services/emailService.js');

let mongod;
let sentPayloads = [];

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([EmailJob.syncIndexes(), EmailQuota.syncIndexes(), Notification.syncIndexes()]);
});

afterAll(async () => {
  setTransporterForTesting(null);
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

beforeEach(async () => {
  sentPayloads = [];
  await Promise.all([EmailJob.deleteMany({}), EmailQuota.deleteMany({}), Notification.deleteMany({})]);
  setTransporterForTesting({
    verify: vi.fn(async () => true),
    sendMail: vi.fn(async (mail) => {
      sentPayloads.push(mail);
      return { messageId: `<msg_${sentPayloads.length}@astarperfumes.test>` };
    })
  });
});

describe('ASTAR PERFUME Email System Security, Delivery & Reliability', () => {
  it('verifies SMTP connection cleanly via mocked transporter', async () => {
    const res = await verifyEmailConnection();
    expect(res.configured).toBe(true);
    expect(res.verified).toBe(true);
  });

  it('escapes HTML payloads, strips CRLF header injection, and includes plain-text fallback', async () => {
    expect(escapeHtml('<script>alert("xss")</script>')).toBe('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    expect(stripHeaderNewlines('Order\r\nBcc: evil@attacker.com')).toBe('Order Bcc: evil@attacker.com');

    const res = await sendEmail({
      to: 'buyer@astar.test',
      subject: 'Hello\r\nBcc: hijack@evil.com',
      html: `<p>${escapeHtml('<img src=x onerror=alert(1)>')}</p>`,
      text: 'Plain text fallback message',
      templateName: 'security_check'
    });

    expect(res.sent).toBe(true);
    expect(sentPayloads).toHaveLength(1);
    expect(sentPayloads[0].subject).not.toMatch(/[\r\n]/);
    expect(sentPayloads[0].text).toBe('Plain text fallback message');
    expect(sentPayloads[0].html).not.toContain('<img src=x');
  });

  it('rejects invalid recipient addresses safely without invoking SMTP', async () => {
    const res = await sendEmail({
      to: 'not-an-email\r\nBcc:bad@evil.com',
      subject: 'Test',
      html: '<p>Test</p>',
      templateName: 'invalid_to'
    });
    expect(res.sent).toBe(false);
    expect(sentPayloads).toHaveLength(0);
  });

  it('renders Order Confirmation HTML + PDF invoice attachment and blocks duplicate emails via dedupeKey', async () => {
    const mockOrder = {
      orderNumber: 'AST-901234',
      customerEmail: 'patron@astar.test',
      customerPhone: '9876543210',
      orderStatus: 'Confirmed',
      paymentStatus: 'paid',
      razorpayPaymentId: 'pay_mock_123',
      subtotal: 998,
      discountAmount: 100,
      couponCode: 'ASTAR10',
      shippingCharge: 100,
      gstEnabled: true,
      taxInclusive: true,
      taxRate: 18,
      taxAmount: 152.24,
      totalAmount: 998,
      placedAt: new Date(),
      shippingAddress: {
        fullName: 'Aarav <script>alert(1)</script>',
        line1: '14 Pali Hill',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400050',
        phone: '9876543210'
      }
    };
    const mockItems = [
      {
        brandName: 'DADA Perfumes',
        productName: 'DADA Saffron Oud',
        sizeLabel: '50ml',
        quantity: 2,
        unitSellingPrice: 499,
        lineTotal: 998
      }
    ];

    const first = await sendOrderConfirmationEmail(mockOrder, mockItems);
    expect(first.sent).toBe(true);
    expect(sentPayloads).toHaveLength(1);
    expect(sentPayloads[0].attachments).toHaveLength(1);
    expect(sentPayloads[0].attachments[0].filename).toBe('ASTAR-Invoice-AST-901234.pdf');
    expect(Buffer.isBuffer(sentPayloads[0].attachments[0].content)).toBe(true);
    expect(sentPayloads[0].attachments[0].content.subarray(0, 4).toString()).toBe('%PDF');
    expect(sentPayloads[0].html).not.toContain('<script>');
    expect(sentPayloads[0].text).toContain('AST-901234');

    // Second invocation for same order must be deduplicated (zero duplicate emails)
    const duplicate = await sendOrderConfirmationEmail(mockOrder, mockItems);
    expect(duplicate.sent).toBe(true);
    expect(duplicate.duplicatePrevented).toBe(true);
    expect(sentPayloads).toHaveLength(1);
  });

  it('retries transient SMTP errors (ETIMEDOUT/421) and recovers cleanly', async () => {
    let calls = 0;
    setTransporterForTesting({
      sendMail: vi.fn(async (mail) => {
        calls += 1;
        if (calls === 1) {
          const err = new Error('421 4.7.0 Temporary connection timeout');
          err.code = 'ETIMEDOUT';
          err.responseCode = 421;
          throw err;
        }
        sentPayloads.push(mail);
        return { messageId: '<recovered@astar.test>' };
      })
    });

    const res = await sendEmail({
      to: 'retry@astar.test',
      subject: 'Retry Test',
      html: '<p>Hello</p>',
      templateName: 'retry_test',
      maxRetries: 2
    });

    expect(res.sent).toBe(true);
    expect(res.attempts).toBe(2);
    expect(calls).toBe(2);
    const log = await Notification.findOne({ recipient: 'retry@astar.test' }).lean();
    expect(log.status).toBe('sent');
    expect(log.metadata.attempts).toBe(2);
  });

  it('logs permanent SMTP failures cleanly without infinite loops', async () => {
    let calls = 0;
    setTransporterForTesting({
      sendMail: vi.fn(async () => {
        calls += 1;
        const err = new Error('550 5.1.1 The email account does not exist');
        err.responseCode = 550;
        throw err;
      })
    });

    const res = await sendEmail({
      to: 'missing@astar.test',
      subject: 'Permanent Failure Test',
      html: '<p>Test</p>',
      templateName: 'perm_fail',
      maxRetries: 2
    });

    expect(res.sent).toBe(false);
    expect(calls).toBe(1); // Permanent 550 is not retried unnecessarily
    const log = await Notification.findOne({ recipient: 'missing@astar.test' }).lean();
    expect(log.status).toBe('failed');
    expect(log.error).toContain('550');
  });

  it('enforces daily sending soft quota to protect Gmail SMTP reputation', async () => {
    for (let i = 0; i < 5; i += 1) {
      const r = await sendEmail({
        to: `user${i}@astar.test`,
        subject: `Msg ${i}`,
        html: '<p>Hi</p>',
        templateName: 'quota_test'
      });
      expect(r.sent).toBe(true);
    }

    const usage = await getDailyEmailUsage();
    expect(usage.sentLast24h).toBe(5);
    expect(usage.limitReached).toBe(true);

    const blocked = await sendEmail({
      to: 'user6@astar.test',
      subject: 'Over Limit',
      html: '<p>Blocked</p>',
      templateName: 'quota_test'
    });
    expect(blocked.sent).toBe(false);
    expect(blocked.quotaExceeded).toBe(true);
  });

  it('dispatches shipment AWB updates and refund confirmations with deduplication', async () => {
    const order = {
      orderNumber: 'AST-777888',
      customerEmail: 'ship@astar.test',
      totalAmount: 699,
      shippingAddress: { fullName: 'Riya Patel' }
    };
    const shipment = {
      awbCode: 'AWB123456789',
      courierName: 'Delhivery Surface',
      trackingUrl: 'https://shiprocket.co/tracking/AWB123456789'
    };

    const shipEmail1 = await sendOrderStatusEmail(order, { status: 'Shipped', shipment });
    const shipEmailDup = await sendOrderStatusEmail(order, { status: 'Shipped', shipment });
    const refundEmail = await sendRefundConfirmationEmail(order, {
      refundAmount: 699,
      refundId: 'rfnd_test_1',
      reason: 'Damaged bottle approved'
    });

    expect(shipEmail1.sent).toBe(true);
    expect(shipEmailDup.duplicatePrevented).toBe(true);
    expect(refundEmail.sent).toBe(true);
    expect(sentPayloads).toHaveLength(2);
    expect(sentPayloads[0].html).toContain('AWB123456789');
    expect(sentPayloads[1].html).toContain('rfnd_test_1');
  });
});
