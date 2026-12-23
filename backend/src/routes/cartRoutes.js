import { Router } from 'express';
import * as cartCtrl from '../controllers/cartController.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { applyCouponSchema, cartItemInputSchema } from '../validators/commerceValidators.js';

const router = Router();

router.get('/cart', optionalAuth, cartCtrl.getCart);
router.post('/cart/items', optionalAuth, validate(cartItemInputSchema), cartCtrl.addToCart);
router.patch('/cart/items/:variantId', optionalAuth, cartCtrl.updateCartItem);
router.delete('/cart/items/:variantId', optionalAuth, cartCtrl.removeCartItem);
router.get('/cart/coupons', optionalAuth, cartCtrl.listAvailableCoupons);
router.post('/cart/coupon', optionalAuth, validate(applyCouponSchema), cartCtrl.applyCouponToCart);
router.delete('/cart/coupon', optionalAuth, cartCtrl.removeCouponFromCart);

router.get('/wishlist', authenticate, cartCtrl.getWishlist);
router.post('/wishlist/toggle', authenticate, cartCtrl.toggleWishlist);

export default router;
