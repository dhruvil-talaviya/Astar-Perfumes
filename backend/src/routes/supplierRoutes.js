import { Router } from 'express';
import * as supCtrl from '../controllers/supplierPurchaseController.js';
import { authenticateAdmin } from '../middleware/auth.js';

const router = Router();

router.get('/suppliers', authenticateAdmin, supCtrl.listSuppliers);
router.get('/suppliers/:id', authenticateAdmin, supCtrl.getSupplierDetails);
router.post('/suppliers', authenticateAdmin, supCtrl.createSupplier);
router.patch('/suppliers/:id', authenticateAdmin, supCtrl.updateSupplier);
router.delete('/suppliers/:id', authenticateAdmin, supCtrl.deleteSupplier);

router.get('/purchases', authenticateAdmin, supCtrl.listPurchaseOrders);
router.post('/purchases', authenticateAdmin, supCtrl.createPurchaseOrder);
router.patch('/purchases/:id', authenticateAdmin, supCtrl.updatePurchaseOrder);
router.delete('/purchases/:id', authenticateAdmin, supCtrl.deletePurchaseOrder);
router.post('/purchases/:id/receive', authenticateAdmin, supCtrl.receivePurchaseOrder);
router.post('/purchases/:id/payment', authenticateAdmin, supCtrl.recordPurchasePayment);

export default router;
