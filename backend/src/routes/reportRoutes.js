import { Router } from 'express';
import * as repCtrl from '../controllers/reportController.js';
import { authenticateAdmin } from '../middleware/auth.js';

const router = Router();

router.use(authenticateAdmin);

router.get('/dashboard', repCtrl.getDashboardSummary);
router.get('/timeline', repCtrl.getSalesTimeline);
router.get('/detailed', repCtrl.getDetailedReports);

export default router;
