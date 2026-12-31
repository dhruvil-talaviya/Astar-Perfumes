import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/AppError.js';

let razorpayInstance = null;
let razorpayInstanceSig = '';

export function getRazorpayClient() {
  if (!env.isRazorpayConfigured) return null;
  const sig = `${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`;
  if (!razorpayInstance || razorpayInstanceSig !== sig) {
    razorpayInstance = new Razorpay({
      key_id: env.RAZORPAY_KEY_ID,
      key_secret: env.RAZORPAY_KEY_SECRET
    });
    razorpayInstanceSig = sig;
  }
  return razorpayInstance;
}

function getRazorpayStatusCode(err) {
  const raw = err?.statusCode ?? err?.status ?? err?.response?.status;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 400 ? num : 502;
}

function getRazorpayDescription(err) {
  const desc = err?.error?.description || err?.description || err?.message;
  return typeof desc === 'string' && desc.trim() ? desc.trim() : '';
}

function toRazorpayAppError(err, fallbackMessage) {
  if (err instanceof AppError) return err;
  const gatewayStatus = getRazorpayStatusCode(err);
  const gatewayDesc = getRazorpayDescription(err);

  if (gatewayStatus === 401 || gatewayStatus === 403) {
    logger.error('Razorpay gateway authentication/authorization failure', {
      gatewayStatus,
      gatewayCode: err?.error?.code,
      gatewayDesc,
      mode: env.RAZORPAY_MODE,
      keyPrefix: env.RAZORPAY_KEY_ID ? env.RAZORPAY_KEY_ID.slice(0, 12) : '',
      keyLength: env.RAZORPAY_KEY_ID?.length || 0,
      secretLength: env.RAZORPAY_KEY_SECRET?.length || 0
    });
    return new AppError(
      'Payment gateway authentication failed. Please contact support while we verify Razorpay credentials.',
      502,
      'RAZORPAY_AUTH_FAILED',
      gatewayDesc ? { gatewayStatus, gatewayDescription: gatewayDesc } : undefined
    );
  }
  if (gatewayStatus === 429) {
    return new AppError(
      'Payment gateway is temporarily busy. Please try again in a moment.',
      503,
      'RAZORPAY_RATE_LIMITED',
      gatewayDesc ? { gatewayDescription: gatewayDesc } : undefined
    );
  }
  if (gatewayStatus >= 500) {
    return new AppError(
      'Payment gateway is temporarily unavailable. Please try again in a moment.',
      502,
      'RAZORPAY_UNAVAILABLE',
      gatewayDesc ? { gatewayDescription: gatewayDesc } : undefined
    );
  }
  return new AppError(
    gatewayDesc || fallbackMessage,
    gatewayStatus >= 400 && gatewayStatus < 500 ? gatewayStatus : 502,
    err?.error?.code ? String(err.error.code) : 'RAZORPAY_REQUEST_FAILED'
  );
}

export async function executeRazorpayRequest(operation, fallbackMessage = 'Unable to reach payment gateway') {
  const maxAttempts = 3;
  const retryDelaysMs = env.NODE_ENV === 'test' ? [0, 0] : [350, 750];

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (err) {
      if (err instanceof AppError) throw err;
      const status = getRazorpayStatusCode(err);
      const isTransient = status === 429 || status >= 500;
      if (!isTransient || attempt === maxAttempts) {
        throw toRazorpayAppError(err, fallbackMessage);
      }
      const delayMs = retryDelaysMs[attempt - 1] ?? 0;
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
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
  return executeRazorpayRequest(
    () =>
      client.orders.create({
        amount: amountPaise,
        currency: 'INR',
        receipt,
        notes
      }),
    'Unable to initialize payment order. Please try again.'
  );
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
  return executeRazorpayRequest(
    () => client.payments.fetch(paymentId),
    'Unable to fetch payment details from gateway.'
  );
}

export async function fetchRazorpayOrderPayments(razorpayOrderId) {
  if (!razorpayOrderId) return [];
  const client = getRazorpayClient();
  if (!client) return [];
  const res = await executeRazorpayRequest(
    () => client.orders.fetchPayments(razorpayOrderId),
    'Unable to fetch order payments from gateway.'
  );
  return Array.isArray(res?.items) ? res.items : [];
}

export async function captureRazorpayPayment({ paymentId, amountPaise, currency = 'INR' }) {
  const client = getRazorpayClient();
  if (!client) {
    throw new AppError('Razorpay not configured', 503, 'RAZORPAY_NOT_CONFIGURED');
  }
  return executeRazorpayRequest(
    () => client.payments.capture(paymentId, Math.round(Number(amountPaise)), currency),
    'Unable to capture authorized payment with gateway.'
  );
}

export async function refundRazorpayPayment({ paymentId, amountInr, notes = {} }) {
  const client = getRazorpayClient();
  if (!client) {
    throw new AppError('Razorpay not configured', 503, 'RAZORPAY_NOT_CONFIGURED');
  }
  return executeRazorpayRequest(
    () =>
      client.payments.refund(paymentId, {
        ...(amountInr ? { amount: Math.round(amountInr * 100) } : {}),
        notes
      }),
    'Unable to process payment refund with gateway.'
  );
}
