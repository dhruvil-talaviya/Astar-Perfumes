import { Router } from 'express';
import * as adminAuthCtrl from '../controllers/adminAuthController.js';
import { authenticateAdmin } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimiters.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, updateProfileSchema } from '../validators/authValidators.js';

const router = Router();

router.post('/login', authLimiter, validate(loginSchema), adminAuthCtrl.adminLogin);
router.post('/refresh', adminAuthCtrl.adminRefresh);
router.post('/logout', adminAuthCtrl.adminLogout);
router.get('/me', authenticateAdmin, adminAuthCtrl.getAdminMe);
router.patch('/me', authenticateAdmin, validate(updateProfileSchema), adminAuthCtrl.updateAdminMe);

export default router;
