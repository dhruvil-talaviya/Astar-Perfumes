import { AdminUser, User } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { verifyAccessToken, verifyAdminAccessToken } from '../utils/jwt.js';

export const ADMIN_ROLES = ['admin'];

/**
 * Authenticates Customer accounts (User collection only).
 */
export async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) {
      throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
    }
    const decoded = verifyAccessToken(token);
    if (decoded.tokenType && decoded.tokenType !== 'customer') {
      throw new AppError('Customer token required', 401, 'INVALID_TOKEN');
    }
    const user = await User.findById(decoded.sub);
    if (!user || !user.isActive) {
      throw new AppError('Customer account inactive or not found', 401, 'UNAUTHORIZED');
    }
    req.user = user;
    next();
  } catch (err) {
    if (err instanceof AppError) return next(err);
    next(new AppError('Invalid or expired access token', 401, 'INVALID_TOKEN'));
  }
}

/**
 * Authenticates Admin accounts (AdminUser collection only, separate JWT secret).
 */
export async function authenticateAdmin(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) {
      throw new AppError('Administrator authentication required', 401, 'ADMIN_UNAUTHORIZED');
    }
    const decoded = verifyAdminAccessToken(token);
    if (decoded.tokenType !== 'admin') {
      throw new AppError('Administrator token required', 403, 'ADMIN_FORBIDDEN');
    }
    const admin = await AdminUser.findById(decoded.sub);
    if (!admin || !admin.isActive) {
      throw new AppError('Administrator account inactive or not found', 401, 'ADMIN_UNAUTHORIZED');
    }
    req.admin = admin;
    req.user = admin; // allows unified audit/performedBy tracking
    next();
  } catch (err) {
    if (err instanceof AppError) return next(err);
    next(new AppError('Invalid or expired administrator token', 401, 'INVALID_ADMIN_TOKEN'));
  }
}

/**
 * Optional auth that accepts either Customer OR Admin token (never promotes customer to admin).
 */
export async function optionalAuth(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) return next();

    try {
      const adminDecoded = verifyAdminAccessToken(token);
      if (adminDecoded.tokenType === 'admin') {
        const admin = await AdminUser.findById(adminDecoded.sub);
        if (admin && admin.isActive) {
          req.admin = admin;
          req.user = admin;
          return next();
        }
      }
    } catch {
      // Try customer token below
    }

    const decoded = verifyAccessToken(token);
    const user = await User.findById(decoded.sub);
    if (user && user.isActive) {
      req.user = user;
    }
  } catch {
    // ignore invalid optional token
  }
  next();
}
