import { Router } from 'express';
import * as opsCtrl from '../controllers/adminOpsController.js';
import { authenticateAdmin, optionalAuth } from '../middleware/auth.js';
import { publicWriteLimiter } from '../middleware/rateLimiters.js';
import { validate } from '../middleware/validate.js';
import { complaintCreateSchema, couponCreateSchema, couponUpdateSchema } from '../validators/commerceValidators.js';

const router = Router();

// Public storefront endpoints
router.post('/newsletter', publicWriteLimiter, opsCtrl.subscribeNewsletter);
router.post('/contact', publicWriteLimiter, optionalAuth, opsCtrl.submitContactMessage);
router.post('/complaints', publicWriteLimiter, optionalAuth, validate(complaintCreateSchema), opsCtrl.submitComplaint);
router.get('/settings/public/:key', (req, res, next) => {
  if (!['website', 'shipping'].includes(req.params.key)) {
    return res.status(403).json({ success: false, message: 'Forbidden setting key' });
  }
  return opsCtrl.getSettingByKey(req, res, next);
});

// Admin endpoints
router.get('/coupons', authenticateAdmin, opsCtrl.listCoupons);
router.post('/coupons', authenticateAdmin, validate(couponCreateSchema), opsCtrl.createCoupon);
router.patch('/coupons/:id', authenticateAdmin, validate(couponUpdateSchema), opsCtrl.updateCoupon);
router.delete('/coupons/:id', authenticateAdmin, opsCtrl.deleteCoupon);

router.get('/complaints', authenticateAdmin, opsCtrl.listComplaintsAdmin);
router.patch('/complaints/:id', authenticateAdmin, opsCtrl.reviewComplaintAdmin);

router.get('/contact-messages', authenticateAdmin, opsCtrl.listContactMessagesAdmin);
router.patch('/contact-messages/:id', authenticateAdmin, opsCtrl.updateContactMessageAdmin);
router.delete('/contact-messages/:id', authenticateAdmin, opsCtrl.deleteContactMessageAdmin);

router.get('/expenses', authenticateAdmin, opsCtrl.listExpenses);
router.post('/expenses', authenticateAdmin, opsCtrl.createExpense);

router.get('/tax-settings', authenticateAdmin, opsCtrl.getTaxSettings);
router.put('/tax-settings', authenticateAdmin, opsCtrl.updateTaxSettings);

router.get('/settings/:key', authenticateAdmin, opsCtrl.getSettingByKey);
router.put('/settings/:key', authenticateAdmin, opsCtrl.upsertSettingByKey);

router.get('/customers', authenticateAdmin, opsCtrl.listCustomersAdmin);
router.get('/customers/:id', authenticateAdmin, opsCtrl.getCustomerDetailsAdmin);

router.get('/audit-logs', authenticateAdmin, opsCtrl.listAuditLogs);
router.get('/notifications', authenticateAdmin, opsCtrl.listNotifications);
router.patch('/notifications/:id/read', authenticateAdmin, opsCtrl.markNotificationRead);
router.post('/notifications/read-all', authenticateAdmin, opsCtrl.markAllNotificationsRead);

router.get('/email-jobs', authenticateAdmin, opsCtrl.listEmailJobsAdmin);
router.post('/email-jobs/:id/retry', authenticateAdmin, opsCtrl.retryEmailJobAdmin);

router.get('/push/status', authenticateAdmin, opsCtrl.getAdminPushStatus);
router.post('/push/subscribe', authenticateAdmin, opsCtrl.subscribeAdminPush);
router.patch('/push/preferences', authenticateAdmin, opsCtrl.updateAdminPushPreferences);
router.post('/push/unsubscribe', authenticateAdmin, opsCtrl.unsubscribeAdminPush);
router.post('/push/test', authenticateAdmin, opsCtrl.sendAdminPushTest);

export default router;
