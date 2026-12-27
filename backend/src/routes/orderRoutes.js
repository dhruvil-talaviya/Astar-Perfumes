import { Router } from 'express';
import * as orderCtrl from '../controllers/orderController.js';
import { authenticate, authenticateAdmin, optionalAuth } from '../middleware/auth.js';
import { trackLimiter } from '../middleware/rateLimiters.js';
import { validate } from '../middleware/validate.js';
import { orderStatusUpdateSchema } from '../validators/commerceValidators.js';

const router = Router();

router.get('/track', trackLimiter, orderCtrl.trackOrderPublic);
router.get('/my', authenticate, orderCtrl.listMyOrders);
router.get('/admin', authenticateAdmin, orderCtrl.listOrdersAdmin);
router.get('/admin/export', authenticateAdmin, orderCtrl.exportOrdersCsvAdmin);
router.get('/admin/supplier-pdf', authenticateAdmin, orderCtrl.downloadSupplierOrderPdf);
router.post('/mark-all-seen', authenticateAdmin, orderCtrl.markAllOrdersSeenAdmin);
router.get('/:id', optionalAuth, orderCtrl.getOrderDetails);
router.get('/:id/invoice', optionalAuth, orderCtrl.downloadInvoicePdf);
router.get('/:id/packing-slip', authenticateAdmin, orderCtrl.downloadPackingSlipPdf);
router.patch('/:id/mark-seen', authenticateAdmin, orderCtrl.markOrderSeenAdmin);
router.patch('/:id/status', authenticateAdmin, validate(orderStatusUpdateSchema), orderCtrl.updateOrderStatusAdmin);
router.post('/:id/notes', authenticateAdmin, orderCtrl.addOrderInternalNote);
router.post('/:id/refund', authenticateAdmin, orderCtrl.processOrderRefundAdmin);

export default router;
