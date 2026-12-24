import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

const skipInTest = () => env.NODE_ENV === 'test';

export const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 2500,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => skipInTest() || req.originalUrl?.startsWith('/api/v1/health'),
  message: { success: false, code: 'RATE_LIMITED', message: 'Too many requests. Please try again shortly.' }
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
  message: { success: false, code: 'AUTH_RATE_LIMITED', message: 'Too many authentication attempts. Try again in 15 minutes.' }
});

export const checkoutLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
  message: { success: false, code: 'CHECKOUT_RATE_LIMITED', message: 'Too many checkout attempts. Please wait a moment.' }
});

export const publicWriteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
  message: { success: false, code: 'PUBLIC_RATE_LIMITED', message: 'Too many submissions. Please try again later.' }
});

export const trackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
  message: { success: false, code: 'TRACK_RATE_LIMITED', message: 'Too many tracking lookups. Please wait a moment.' }
});
