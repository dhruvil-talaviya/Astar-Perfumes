import { Router } from 'express';
import * as shipCtrl from '../controllers/shipmentController.js';
import { authenticateAdmin } from '../middleware/auth.js';

const router = Router();

router.get('/estimate', shipCtrl.estimateShipping);
router.get('/serviceability', shipCtrl.checkServiceability);
router.get('/partner/status', authenticateAdmin, shipCtrl.getShipmozoStatusAdmin);
router.get('/shipmozo/status', authenticateAdmin, shipCtrl.getShipmozoStatusAdmin);
router.get('/', authenticateAdmin, shipCtrl.listShipmentsAdmin);
router.post('/orders/:orderId/ship', authenticateAdmin, shipCtrl.shipOrderNow);
router.post('/:id/pickup', authenticateAdmin, shipCtrl.schedulePickupNow);
router.post('/:id/docs', authenticateAdmin, shipCtrl.generateShippingDocs);
router.get('/:id/label', authenticateAdmin, shipCtrl.downloadShipmentLabel);
router.get('/:id/manifest', authenticateAdmin, shipCtrl.downloadShipmentManifest);
router.post('/:id/sync', authenticateAdmin, shipCtrl.syncShipmentTracking);
router.post('/:id/cancel', authenticateAdmin, shipCtrl.cancelShipment);

export default router;
