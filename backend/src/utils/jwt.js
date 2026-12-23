import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export function signAccessToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      role: user.role,
      email: user.email,
      tokenType: 'customer'
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN }
  );
}

export function signRefreshToken(user) {
  const jti = crypto.randomUUID();
  return jwt.sign(
    {
      sub: String(user._id),
      jti,
      type: 'refresh',
      tokenType: 'customer'
    },
    env.JWT_REFRESH_SECRET,
    { expiresIn: `${env.JWT_REFRESH_EXPIRES_DAYS}d` }
  );
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET);
}

export function verifyRefreshToken(token) {
  return jwt.verify(token, env.JWT_REFRESH_SECRET);
}

export function signAdminAccessToken(admin) {
  return jwt.sign(
    {
      sub: String(admin._id),
      role: admin.role,
      email: admin.email,
      tokenType: 'admin'
    },
    env.JWT_ADMIN_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN }
  );
}

export function signAdminRefreshToken(admin) {
  const jti = crypto.randomUUID();
  return jwt.sign(
    {
      sub: String(admin._id),
      jti,
      type: 'refresh',
      tokenType: 'admin'
    },
    env.JWT_ADMIN_REFRESH_SECRET,
    { expiresIn: `${env.JWT_REFRESH_EXPIRES_DAYS}d` }
  );
}

export function verifyAdminAccessToken(token) {
  return jwt.verify(token, env.JWT_ADMIN_ACCESS_SECRET);
}

export function verifyAdminRefreshToken(token) {
  return jwt.verify(token, env.JWT_ADMIN_REFRESH_SECRET);
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateRandomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function getRefreshCookieOptions(cookiePath = '/api/v1/auth') {
  return {
    httpOnly: true,
    secure: env.isProduction || env.COOKIE_SECURE,
    sameSite: env.isProduction ? 'none' : 'lax',
    path: cookiePath,
    maxAge: env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {})
  };
}
