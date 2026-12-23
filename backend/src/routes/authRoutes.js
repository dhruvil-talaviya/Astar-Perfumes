import { Router } from 'express';
import * as authCtrl from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimiters.js';
import { validate } from '../middleware/validate.js';
import {
  addressSchema,
  forgotPasswordSchema,
  googleAuthSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
  verifyEmailSchema,
  verifyResetOtpSchema
} from '../validators/authValidators.js';

const router = Router();

router.post('/register', authLimiter, validate(registerSchema), authCtrl.register);
router.post('/login', authLimiter, validate(loginSchema), authCtrl.login);
router.post('/google', authLimiter, validate(googleAuthSchema), authCtrl.googleLogin);
router.post('/refresh', authCtrl.refresh);
router.post('/logout', authCtrl.logout);
router.post('/verify-email', validate(verifyEmailSchema), authCtrl.verifyEmail);
router.post('/forgot-password', authLimiter, validate(forgotPasswordSchema), authCtrl.forgotPassword);
router.post('/verify-reset-otp', authLimiter, validate(verifyResetOtpSchema), authCtrl.verifyResetOtp);
router.post('/reset-password', authLimiter, validate(resetPasswordSchema), authCtrl.resetPassword);

router.get('/me', authenticate, authCtrl.getMe);
router.patch('/me', authenticate, validate(updateProfileSchema), authCtrl.updateMe);

router.get('/addresses', authenticate, authCtrl.listAddresses);
router.post('/addresses', authenticate, validate(addressSchema), authCtrl.createAddress);
router.patch('/addresses/:id', authenticate, validate(addressSchema.partial()), authCtrl.updateAddress);
router.delete('/addresses/:id', authenticate, authCtrl.deleteAddress);

export default router;
