import crypto from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import { User, Customer, Address, Cart } from '../models/index.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { assertDeliverableEmail } from '../utils/emailDeliverability.js';
import {
  generateRandomToken,
  getRefreshCookieOptions,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken
} from '../utils/jwt.js';
import { sendEmail, escapeHtml } from '../services/emailService.js';
import { emitAdminNotification } from '../services/adminNotificationService.js';

const googleClient = env.GOOGLE_CLIENT_ID ? new OAuth2Client(env.GOOGLE_CLIENT_ID) : null;

function sanitizeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    avatar: user.avatar,
    isEmailVerified: user.isEmailVerified,
    createdAt: user.createdAt
  };
}

async function syncCartOnFreshLogin(userId, req) {
  const sessionId = String(req.headers['x-cart-session'] || req.cookies?.astar_cart_session || '').trim();
  const guestCart = sessionId ? await Cart.findOne({ sessionId }) : null;
  const hasGuestItems = Boolean(guestCart && guestCart.items && guestCart.items.length > 0);

  let userCart = await Cart.findOne({ user: userId });

  if (hasGuestItems) {
    if (!userCart) {
      userCart = new Cart({ user: userId, items: [], couponCode: '' });
    }
    // Reset any stale old items from previous sessions; use only the newly added guest cart items
    const nextItems = [];
    for (const gItem of guestCart.items) {
      const existing = nextItems.find((uItem) => String(uItem.variant) === String(gItem.variant));
      if (existing) {
        existing.quantity = Math.min(20, existing.quantity + gItem.quantity);
      } else {
        nextItems.push({
          product: gItem.product,
          variant: gItem.variant,
          quantity: Math.min(20, gItem.quantity),
          addedAt: gItem.addedAt || new Date()
        });
      }
    }
    userCart.items = nextItems;
    userCart.couponCode = guestCart.couponCode || '';
    await userCart.save();
  } else if (userCart && (userCart.items.length > 0 || userCart.couponCode)) {
    // Fresh login without guest items: clear old leftover cart from earlier sessions
    userCart.items = [];
    userCart.couponCode = '';
    await userCart.save();
  }

  if (guestCart) {
    await Cart.deleteOne({ _id: guestCart._id });
  }
}

async function issueAuthSession(user, req, res) {
  await syncCartOnFreshLogin(user._id, req);
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  const refreshHash = hashToken(refreshToken);
  const expiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000);

  const userWithTokens = await User.findById(user._id).select('+refreshTokens');
  const validTokens = (userWithTokens.refreshTokens || []).filter((t) => t.expiresAt > new Date()).slice(-4);
  validTokens.push({
    tokenHash: refreshHash,
    expiresAt,
    userAgent: req.get('user-agent') || ''
  });
  userWithTokens.refreshTokens = validTokens;
  userWithTokens.lastLoginAt = new Date();
  await userWithTokens.save();

  res.cookie('astar_customer_refresh', refreshToken, getRefreshCookieOptions('/api/v1/auth'));

  return {
    accessToken,
    user: sanitizeUser(user)
  };
}

async function ensureCustomerProfileForUser(user) {
  if (!user?._id || !user?.email || user.role === 'admin') return;
  const emailLower = String(user.email).toLowerCase();
  await Customer.findOneAndUpdate(
    { email: emailLower },
    {
      $set: {
        user: user._id,
        isGuest: false,
        ...(user.phone ? { phone: user.phone } : {})
      },
      $setOnInsert: {
        name: user.name || emailLower.split('@')[0],
        email: emailLower,
        ...(user.phone ? {} : { phone: '' })
      }
    },
    { upsert: true, new: true }
  );
}

export const register = asyncHandler(async (req, res) => {
  const { name, email, phone, password } = req.body;
  const normalizedEmail = await assertDeliverableEmail(email);
  const displayName = (name && name.trim()) || normalizedEmail.split('@')[0];
  const existing = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
  if (existing) {
    if (existing.googleId && !existing.passwordHash) {
      throw new AppError(
        'This email is already registered with Google. Please continue with Google, or use Forgot Password to set a password.',
        409,
        'EMAIL_EXISTS_GOOGLE'
      );
    }
    throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
  }

  const passwordHash = await User.hashPassword(password);
  const verificationToken = generateRandomToken();
  const emailVerificationTokenHash = hashToken(verificationToken);

  const user = await User.create({
    name: displayName,
    email: normalizedEmail,
    phone: phone || '',
    passwordHash,
    role: 'customer',
    emailVerificationTokenHash,
    emailVerificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000)
  });

  await ensureCustomerProfileForUser(user);

  const verifyUrl = `${env.FRONTEND_URL}/verify-email?token=${verificationToken}`;
  await sendEmail({
    to: user.email,
    subject: 'Verify your Astar Perfumes account',
    html: `<p>Welcome to Astar Perfumes, ${escapeHtml(user.name)}.</p><p>Verify your email: <a href="${escapeHtml(verifyUrl)}">${escapeHtml(verifyUrl)}</a></p>`,
    text: `Welcome to Astar Perfumes, ${user.name}. Verify your email: ${verifyUrl}`,
    templateName: 'email_verification',
    dedupeKey: `verify:${user._id}:${emailVerificationTokenHash.slice(0, 12)}`
  });

  const session = await issueAuthSession(user, req, res);
  await emitAdminNotification({
    category: 'customer',
    title: `New Customer Registered: ${user.name}`,
    message: `${user.email} created an account via email.`,
    link: '/astar-portal/customers',
    metadata: { userId: String(user._id), email: user.email }
  });
  res.status(201).json({ success: true, data: { ...session, isNewUser: true } });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  if (!user) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }
  if (!user.isActive) {
    throw new AppError('Your account has been suspended. Contact support.', 403, 'ACCOUNT_INACTIVE');
  }
  if (user.googleId && !user.passwordHash) {
    throw new AppError(
      'This account uses Google Sign-In. Please click Continue with Google below, or use Forgot Password to create a password.',
      400,
      'GOOGLE_AUTH_REQUIRED'
    );
  }
  if (!(await user.comparePassword(password))) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  await ensureCustomerProfileForUser(user);
  const session = await issueAuthSession(user, req, res);
  res.json({ success: true, data: { ...session, isNewUser: false } });
});

export const googleLogin = asyncHandler(async (req, res) => {
  if (!googleClient) {
    throw new AppError(
      'Google OAuth is not configured on the server (missing GOOGLE_CLIENT_ID).',
      501,
      'GOOGLE_OAUTH_UNCONFIGURED'
    );
  }
  const { idToken } = req.body;
  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: env.GOOGLE_CLIENT_ID
  });
  const payload = ticket.getPayload();
  if (!payload?.email) {
    throw new AppError('Unable to retrieve Google account email', 400, 'GOOGLE_AUTH_FAILED');
  }

  const email = payload.email.toLowerCase();
  let user = await User.findOne({ $or: [{ googleId: payload.sub }, { email }] });
  const isNewUser = !user;
  if (!user) {
    user = await User.create({
      name: payload.name || email.split('@')[0],
      email,
      googleId: payload.sub,
      avatar: payload.picture || '',
      isEmailVerified: Boolean(payload.email_verified),
      role: 'customer'
    });
    await Customer.findOneAndUpdate(
      { email },
      {
        $set: { user: user._id, isGuest: false },
        $setOnInsert: { name: user.name, email }
      },
      { upsert: true }
    );
    await emitAdminNotification({
      category: 'customer',
      title: `New Customer via Google: ${user.name}`,
      message: `${user.email} joined via Google OAuth.`,
      link: '/astar-portal/customers',
      metadata: { userId: String(user._id), email: user.email }
    });
  } else if (!user.googleId) {
    user.googleId = payload.sub;
    user.isEmailVerified = true;
    if (!user.avatar && payload.picture) user.avatar = payload.picture;
    await user.save();
  }

  if (!user.isActive) {
    throw new AppError('Account inactive', 403, 'ACCOUNT_INACTIVE');
  }

  await ensureCustomerProfileForUser(user);
  const session = await issueAuthSession(user, req, res);
  res.json({ success: true, data: { ...session, isNewUser } });
});

export const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.astar_customer_refresh;
  if (!token) {
    return res.status(200).json({
      success: true,
      authenticated: false,
      data: { accessToken: null, user: null }
    });
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(token);
  } catch {
    res.clearCookie('astar_customer_refresh', { path: '/api/v1/auth' });
    throw new AppError('Invalid or expired refresh token', 401, 'INVALID_REFRESH');
  }

  const tokenHash = hashToken(token);
  // Atomic rotation prevents concurrent StrictMode / multi-tab VersionError 500s
  const rotatedUser = await User.findOneAndUpdate(
    {
      _id: decoded.sub,
      isActive: true,
      refreshTokens: { $elemMatch: { tokenHash, expiresAt: { $gt: new Date() } } }
    },
    { $pull: { refreshTokens: { tokenHash } } },
    { new: false }
  );

  if (!rotatedUser) {
    const existingUser = await User.findById(decoded.sub).select('isActive');
    if (existingUser && existingUser.isActive) {
      await User.updateOne({ _id: decoded.sub }, { $set: { refreshTokens: [] } });
    }
    res.clearCookie('astar_customer_refresh', { path: '/api/v1/auth' });
    throw new AppError('Refresh token revoked or reused. Please sign in again.', 401, 'REFRESH_REUSED');
  }

  const newAccessToken = signAccessToken(rotatedUser);
  const newRefreshToken = signRefreshToken(rotatedUser);
  await User.updateOne(
    { _id: rotatedUser._id },
    {
      $push: {
        refreshTokens: {
          $each: [
            {
              tokenHash: hashToken(newRefreshToken),
              expiresAt: new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000),
              userAgent: req.get('user-agent') || ''
            }
          ],
          $slice: -5
        }
      }
    }
  );

  res.cookie('astar_customer_refresh', newRefreshToken, getRefreshCookieOptions('/api/v1/auth'));
  res.json({
    success: true,
    data: {
      accessToken: newAccessToken,
      user: sanitizeUser(rotatedUser)
    }
  });
});

export const logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.astar_customer_refresh;
  if (token) {
    try {
      const decoded = verifyRefreshToken(token);
      const tokenHash = hashToken(token);
      await User.findByIdAndUpdate(decoded.sub, {
        $pull: { refreshTokens: { tokenHash } }
      });
    } catch {
      // ignore invalid token on logout
    }
  }
  res.clearCookie('astar_customer_refresh', { path: '/api/v1/auth' });
  res.json({ success: true, message: 'Logged out successfully' });
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const tokenHash = hashToken(req.body.token);
  const user = await User.findOne({
    emailVerificationTokenHash: tokenHash,
    emailVerificationExpires: { $gt: new Date() }
  });
  if (!user) {
    throw new AppError('Invalid or expired verification token', 400, 'INVALID_VERIFICATION_TOKEN');
  }
  user.isEmailVerified = true;
  user.emailVerificationTokenHash = undefined;
  user.emailVerificationExpires = undefined;
  await user.save();
  res.json({ success: true, message: 'Email verified successfully' });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const normalizedEmail = req.body.email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail });
  if (!user) {
    throw new AppError('No account found with this registered email address. Please create an account.', 404, 'EMAIL_NOT_FOUND');
  }

  const otp = String(crypto.randomInt(1000, 10000));
  user.resetPasswordTokenHash = hashToken(`${user.email}:${otp}`);
  user.resetPasswordExpires = new Date(Date.now() + 10 * 60 * 1000);
  user.resetOtpAttempts = 0;
  await user.save();

  const resetUrl = `${env.FRONTEND_URL}/reset-password?email=${encodeURIComponent(user.email)}`;
  const html = `
      <div style="margin:0;padding:24px 12px;background:#F8F6F1;font-family:'Helvetica Neue',Arial,sans-serif;color:#111111;">
        <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #E8E3DA;border-radius:16px;overflow:hidden;">
          <div style="background:#111111;padding:24px 28px;text-align:center;border-bottom:3px solid #C6A46A;">
            <div style="font-family:Georgia,serif;letter-spacing:4px;font-size:20px;color:#FFFFFF;font-weight:600;">ASTAR PERFUME</div>
            <div style="font-size:10px;letter-spacing:2.5px;color:#C6A46A;margin-top:4px;text-transform:uppercase;">Password Recovery</div>
          </div>
          <div style="padding:28px;">
            <p style="font-size:14px;color:#4A443B;margin:0 0 16px;">Use this 4-digit verification code to reset your password. It expires in <strong>10 minutes</strong>.</p>
            <div style="margin:20px 0;padding:18px;text-align:center;background:#F8F6F1;border:1px solid #E8E3DA;border-radius:12px;">
              <span style="font-family:monospace;font-size:34px;font-weight:700;letter-spacing:12px;color:#111111;">${otp}</span>
            </div>
            <div style="text-align:center;margin-top:20px;">
              <a href="${resetUrl}" style="display:inline-block;background:#111111;color:#FFFFFF;text-decoration:none;padding:11px 24px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;">
                Enter OTP &amp; Reset Password
              </a>
            </div>
            <p style="font-size:11px;color:#777777;margin:20px 0 0;">If you did not request a password reset, you can safely ignore this email.</p>
          </div>
        </div>
      </div>
    `;

  await sendEmail({
    to: user.email,
    subject: `Your ASTAR PERFUME Password Reset OTP: ${otp}`,
    html,
    text: `Your ASTAR PERFUME 4-digit password reset OTP is ${otp}. Valid for 10 minutes. Reset page: ${resetUrl}`,
    templateName: 'password_reset_otp',
    metadata: { userId: String(user._id) }
  });

  res.json({
    success: true,
    message: '4-digit OTP sent to your registered email.'
  });
});

async function assertValidResetOtp(emailInput, otpInput) {
  const email = emailInput.toLowerCase().trim();
  const otp = String(otpInput).trim();
  const user = await User.findOne({ email }).select('+resetPasswordTokenHash +resetPasswordExpires +resetOtpAttempts +refreshTokens');

  if (!user || !user.resetPasswordTokenHash || !user.resetPasswordExpires || user.resetPasswordExpires <= new Date()) {
    throw new AppError('Invalid or expired 4-digit OTP. Please request a new OTP.', 400, 'INVALID_RESET_OTP');
  }

  if ((user.resetOtpAttempts || 0) >= 5) {
    throw new AppError('Too many failed OTP attempts. Please request a new 4-digit OTP.', 429, 'OTP_ATTEMPTS_EXCEEDED');
  }

  const candidateHash = hashToken(`${user.email}:${otp}`);
  if (candidateHash !== user.resetPasswordTokenHash) {
    user.resetOtpAttempts = (user.resetOtpAttempts || 0) + 1;
    await user.save();
    throw new AppError('Incorrect 4-digit OTP. Please check your email and try again.', 400, 'INVALID_RESET_OTP');
  }

  return user;
}

export const verifyResetOtp = asyncHandler(async (req, res) => {
  await assertValidResetOtp(req.body.email, req.body.otp);
  res.json({
    success: true,
    message: 'OTP verified. Please enter your new password.'
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const user = await assertValidResetOtp(req.body.email, req.body.otp);

  user.passwordHash = await User.hashPassword(req.body.password);
  user.resetPasswordTokenHash = undefined;
  user.resetPasswordExpires = undefined;
  user.resetOtpAttempts = 0;
  user.refreshTokens = [];
  await user.save();

  res.json({ success: true, message: 'Password updated successfully. Please sign in.' });
});

export const getMe = asyncHandler(async (req, res) => {
  const addresses = await Address.find({ user: req.user._id }).sort({ isDefault: -1, createdAt: -1 });
  res.json({
    success: true,
    data: {
      user: sanitizeUser(req.user),
      addresses
    }
  });
});

export const updateMe = asyncHandler(async (req, res) => {
  const updates = {};
  if (req.body.name !== undefined) updates.name = req.body.name;
  if (req.body.phone !== undefined) updates.phone = req.body.phone;

  const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true });
  await Customer.findOneAndUpdate({ user: req.user._id }, { $set: updates });
  res.json({ success: true, data: { user: sanitizeUser(user) } });
});

export const listAddresses = asyncHandler(async (req, res) => {
  const addresses = await Address.find({ user: req.user._id }).sort({ isDefault: -1, createdAt: -1 });
  res.json({ success: true, data: addresses });
});

export const createAddress = asyncHandler(async (req, res) => {
  const count = await Address.countDocuments({ user: req.user._id });
  if (count >= 3) {
    throw new AppError(
      'Maximum 3 saved addresses allowed. Please remove one existing address before adding a new one.',
      400,
      'ADDRESS_LIMIT_REACHED'
    );
  }
  if (req.body.isDefault) {
    await Address.updateMany({ user: req.user._id }, { $set: { isDefault: false } });
  }
  const address = await Address.create({
    ...req.body,
    user: req.user._id,
    isDefault: count === 0 ? true : Boolean(req.body.isDefault)
  });
  res.status(201).json({ success: true, data: address });
});

export const updateAddress = asyncHandler(async (req, res) => {
  if (req.body.isDefault) {
    await Address.updateMany({ user: req.user._id }, { $set: { isDefault: false } });
  }
  const address = await Address.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id },
    req.body,
    { new: true }
  );
  if (!address) throw new AppError('Address not found', 404, 'ADDRESS_NOT_FOUND');
  res.json({ success: true, data: address });
});

export const deleteAddress = asyncHandler(async (req, res) => {
  const address = await Address.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!address) throw new AppError('Address not found', 404, 'ADDRESS_NOT_FOUND');
  if (address.isDefault) {
    const nextDefault = await Address.findOne({ user: req.user._id }).sort({ createdAt: -1 });
    if (nextDefault) {
      nextDefault.isDefault = true;
      await nextDefault.save();
    }
  }
  res.json({ success: true, message: 'Address deleted' });
});
