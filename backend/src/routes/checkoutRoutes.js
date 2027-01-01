import { Router } from 'express';
import * as checkoutCtrl from '../controllers/checkoutController.js';
import { authenticateAdmin, optionalAuth } from '../middleware/auth.js';
import { checkoutLimiter } from '../middleware/rateLimiters.js';
import { validate } from '../middleware/validate.js';
import {
  checkoutQuoteSchema,
  createCheckoutOrderSchema,
  recordPaymentFailureSchema,
  retryOrderSchema,
  verifyPaymentSchema
} from '../validators/commerceValidators.js';

const router = Router();

router.post('/quote', optionalAuth, validate(checkoutQuoteSchema), checkoutCtrl.getCheckoutQuote);
router.post(
  '/create-order',
  checkoutLimiter,
  optionalAuth,
  validate(createCheckoutOrderSchema),
  checkoutCtrl.createCheckoutOrder
);
router.post(
  '/verify-payment',
  checkoutLimiter,
  optionalAuth,
  validate(verifyPaymentSchema),
  checkoutCtrl.verifyPayment
);
router.post(
  '/payment-failed',
  checkoutLimiter,
  optionalAuth,
  validate(recordPaymentFailureSchema),
  checkoutCtrl.recordPaymentFailure
);
router.post(
  '/retry-order',
  checkoutLimiter,
  optionalAuth,
  validate(retryOrderSchema),
  checkoutCtrl.retryCheckoutOrder
);
router.get('/payments', authenticateAdmin, checkoutCtrl.listPaymentsAdmin);
router.post('/live-test-order', authenticateAdmin, checkoutCtrl.createLiveTestOrder);
router.post('/reconcile/:paymentId', authenticateAdmin, checkoutCtrl.reconcilePayment);

export default router;
