import { AdminUser } from '../models/index.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  getRefreshCookieOptions,
  hashToken,
  signAdminAccessToken,
  signAdminRefreshToken,
  verifyAdminRefreshToken
} from '../utils/jwt.js';
import { recordAuditLog } from '../services/auditService.js';

const ADMIN_COOKIE_NAME = 'astar_admin_refresh';
const ADMIN_COOKIE_PATH = '/api/v1/admin-auth';

function sanitizeAdmin(admin) {
  return {
    id: admin._id,
    staffCode: admin.staffCode,
    name: admin.name,
    email: admin.email,
    phone: admin.phone,
    role: admin.role,
    createdAt: admin.createdAt
  };
}

async function issueAdminSession(admin, req, res) {
  const accessToken = signAdminAccessToken(admin);
  const refreshToken = signAdminRefreshToken(admin);
  const refreshHash = hashToken(refreshToken);
  const expiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000);

  const adminWithTokens = await AdminUser.findById(admin._id).select('+refreshTokens');
  const validTokens = (adminWithTokens.refreshTokens || []).filter((t) => t.expiresAt > new Date()).slice(-4);
  validTokens.push({
    tokenHash: refreshHash,
    expiresAt,
    userAgent: req.get('user-agent') || ''
  });
  adminWithTokens.refreshTokens = validTokens;
  adminWithTokens.lastLoginAt = new Date();
  await adminWithTokens.save();

  res.cookie(ADMIN_COOKIE_NAME, refreshToken, getRefreshCookieOptions(ADMIN_COOKIE_PATH));

  return {
    accessToken,
    admin: sanitizeAdmin(admin)
  };
}

export const adminLogin = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const admin = await AdminUser.findOne({ email: email.toLowerCase() }).select('+passwordHash');

  if (!admin || !(await admin.comparePassword(password))) {
    await recordAuditLog({
      req,
      actor: { email: email.toLowerCase(), role: 'unknown' },
      action: 'ADMIN_LOGIN_FAILED',
      resourceType: 'AdminAuth',
      summary: `Failed admin portal login attempt for ${email.toLowerCase()}`
    });
    throw new AppError('Invalid administrator credentials', 401, 'INVALID_ADMIN_CREDENTIALS');
  }

  if (!admin.isActive) {
    throw new AppError('Administrator account is suspended', 403, 'ACCOUNT_INACTIVE');
  }

  const session = await issueAdminSession(admin, req, res);
  await recordAuditLog({
    req,
    actor: admin,
    action: 'ADMIN_LOGIN_SUCCESS',
    resourceType: 'AdminAuth',
    summary: `Administrator ${admin.email} (${admin.role}) signed in`
  });

  res.json({ success: true, data: session });
});

export const adminRefresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.[ADMIN_COOKIE_NAME];
  if (!token) {
    return res.status(200).json({
      success: true,
      authenticated: false,
      data: { accessToken: null, admin: null }
    });
  }

  let decoded;
  try {
    decoded = verifyAdminRefreshToken(token);
  } catch {
    res.clearCookie(ADMIN_COOKIE_NAME, { path: ADMIN_COOKIE_PATH });
    throw new AppError('Invalid or expired admin refresh token', 401, 'INVALID_ADMIN_REFRESH');
  }

  const tokenHash = hashToken(token);
  const refreshExpiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000);
  const userAgent = req.get('user-agent') || '';

  // Atomic rotation removes the used token hash only if still present & unexpired, preventing VersionError races
  const rotatedAdmin = await AdminUser.findOneAndUpdate(
    {
      _id: decoded.sub,
      isActive: true,
      refreshTokens: { $elemMatch: { tokenHash, expiresAt: { $gt: new Date() } } }
    },
    { $pull: { refreshTokens: { tokenHash } } },
    { new: false }
  );

  if (!rotatedAdmin) {
    const existingAdmin = await AdminUser.findById(decoded.sub).select('isActive');
    if (existingAdmin && existingAdmin.isActive) {
      await AdminUser.updateOne({ _id: decoded.sub }, { $set: { refreshTokens: [] } });
    }
    res.clearCookie(ADMIN_COOKIE_NAME, { path: ADMIN_COOKIE_PATH });
    throw new AppError('Admin refresh token revoked. Please sign in again.', 401, 'ADMIN_REFRESH_REUSED');
  }

  const finalAccessToken = signAdminAccessToken(rotatedAdmin);
  const finalRefreshToken = signAdminRefreshToken(rotatedAdmin);
  await AdminUser.updateOne(
    { _id: rotatedAdmin._id },
    {
      $push: {
        refreshTokens: {
          $each: [
            {
              tokenHash: hashToken(finalRefreshToken),
              expiresAt: refreshExpiresAt,
              userAgent
            }
          ],
          $slice: -5
        }
      }
    }
  );

  res.cookie(ADMIN_COOKIE_NAME, finalRefreshToken, getRefreshCookieOptions(ADMIN_COOKIE_PATH));
  res.json({
    success: true,
    data: {
      accessToken: finalAccessToken,
      admin: sanitizeAdmin(rotatedAdmin)
    }
  });
});

export const adminLogout = asyncHandler(async (req, res) => {
  const token = req.cookies?.[ADMIN_COOKIE_NAME];
  if (token) {
    try {
      const decoded = verifyAdminRefreshToken(token);
      const tokenHash = hashToken(token);
      await AdminUser.findByIdAndUpdate(decoded.sub, {
        $pull: { refreshTokens: { tokenHash } }
      });
    } catch {
      // ignore invalid token
    }
  }
  res.clearCookie(ADMIN_COOKIE_NAME, { path: ADMIN_COOKIE_PATH });
  res.json({ success: true, message: 'Admin session closed' });
});

export const getAdminMe = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { admin: sanitizeAdmin(req.admin) } });
});

export const updateAdminMe = asyncHandler(async (req, res) => {
  const updates = {};
  if (req.body.name !== undefined && String(req.body.name).trim()) {
    updates.name = String(req.body.name).trim();
  }
  if (req.body.phone !== undefined) {
    updates.phone = String(req.body.phone).trim();
  }

  const admin = await AdminUser.findByIdAndUpdate(
    req.admin._id,
    { $set: updates },
    { returnDocument: 'after' }
  );
  if (!admin) throw new AppError('Administrator account not found', 404, 'ADMIN_NOT_FOUND');

  await recordAuditLog({
    req,
    actor: admin,
    action: 'UPDATE_ADMIN_PROFILE',
    resourceType: 'AdminAuth',
    resourceId: admin._id,
    summary: `Updated administrator profile (${admin.name})`
  });

  res.json({ success: true, data: { admin: sanitizeAdmin(admin) } });
});
