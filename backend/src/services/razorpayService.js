import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

let razorpayInstance = null;

export function getRazorpayClient() {
  if (!env.isRazorpayConfigured) return null;
  if (!razorpayInstance) {
    razorpayInstance = new Razorpay({
      key_id: env.RAZORPAY_KEY_ID,
      key_secret: env.RAZORPAY_KEY_SECRET
    });
  }
  return razorpayInstance;
}

export async function createRazorpayOrder({ amountInr, receipt, notes = {} }) {
  const client = getRazorpayClient();
  if (!client) {
    throw new AppError(
      'Razorpay gateway credentials are not configured on the server. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.',
      503,
      'RAZORPAY_NOT_CONFIGURED'
    );
  }
  const amountPaise = Math.round(amountInr * 100);
  const order = await client.orders.create({
    amount: amountPaise,
    currency: 'INR',
    receipt,
    notes
  });
  return order;
}

export function verifyRazorpayPaymentSignature({ razorpayOrderId, razorpayPaymentId, razorpaySignature }) {
  if (!env.RAZORPAY_KEY_SECRET) {
    throw new AppError('Razorpay secret key missing', 503, 'RAZORPAY_NOT_CONFIGURED');
  }
  const body = `${razorpayOrderId}|${razorpayPaymentId}`;
  const expected = crypto.createHmac('sha256', env.RAZORPAY_KEY_SECRET).update(body).digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(String(razorpaySignature || ''), 'utf8');
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function verifyRazorpayWebhookSignature(rawBodyBuffer, signatureHeader) {
  if (!env.RAZORPAY_WEBHOOK_SECRET) {
    throw new AppError('Razorpay webhook secret missing', 503, 'RAZORPAY_WEBHOOK_UNCONFIGURED');
  }
  const expected = crypto
    .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBodyBuffer)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(String(signatureHeader || ''), 'utf8');
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export async function fetchRazorpayPayment(paymentId) {
  const client = getRazorpayClient();
  if (!client) {
    throw new AppError('Razorpay not configured', 503, 'RAZORPAY_NOT_CONFIGURED');
  }
  return client.payments.fetch(paymentId);
}

export async function refundRazorpayPayment({ paymentId, amountInr, notes = {} }) {
  const client = getRazorpayClient();
  if (!client) {
    throw new AppError('Razorpay not configured', 503, 'RAZORPAY_NOT_CONFIGURED');
  }
  return client.payments.refund(paymentId, {
    ...(amountInr ? { amount: Math.round(amountInr * 100) } : {}),
    notes
  });
}
