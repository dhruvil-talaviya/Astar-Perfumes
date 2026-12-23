import { Router } from 'express';
import * as invCtrl from '../controllers/inventoryController.js';
import { authenticateAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { stockAdjustmentSchema } from '../validators/catalogValidators.js';

const router = Router();

router.use(authenticateAdmin);

router.get('/', invCtrl.listInventory);
router.get('/alerts', invCtrl.getInventoryAlerts);
router.get('/valuation', invCtrl.getInventoryValuation);
router.get('/movements', invCtrl.listStockMovements);
router.post('/adjust', validate(stockAdjustmentSchema), invCtrl.adjustStock);

export default router;
