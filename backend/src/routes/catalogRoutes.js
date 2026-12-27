import { Router } from 'express';
import multer from 'multer';
import * as catalogCtrl from '../controllers/catalogController.js';
import { authenticate, authenticateAdmin, optionalAuth } from '../middleware/auth.js';
import { AppError } from '../utils/AppError.js';
import { validate } from '../middleware/validate.js';
import {
  brandSchema,
  categorySchema,
  productSchema,
  reviewSchema,
  variantInputSchema
} from '../validators/catalogValidators.js';

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/avif']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      return cb(null, true);
    }
    return cb(new AppError('Only JPEG, PNG, WebP, or AVIF images are allowed', 400, 'INVALID_FILE_TYPE'));
  }
});
const router = Router();

// Public + Optional Admin Catalog endpoints
router.get('/brands', optionalAuth, catalogCtrl.listBrands);
router.get('/brands/:slug', catalogCtrl.getBrandBySlug);
router.post('/brands', authenticateAdmin, validate(brandSchema), catalogCtrl.createBrand);
router.patch('/brands/:id', authenticateAdmin, validate(brandSchema.partial()), catalogCtrl.updateBrand);
router.delete('/brands/:id', authenticateAdmin, catalogCtrl.deleteBrand);

router.get('/categories', catalogCtrl.listCategories);
router.post('/categories', authenticateAdmin, validate(categorySchema), catalogCtrl.createCategory);
router.patch('/categories/:id', authenticateAdmin, validate(categorySchema.partial()), catalogCtrl.updateCategory);
router.delete('/categories/:id', authenticateAdmin, catalogCtrl.deleteCategory);

router.get('/products', optionalAuth, catalogCtrl.listProducts);
router.get('/products/suggestions', catalogCtrl.searchSuggestions);
router.get('/products/:slug', optionalAuth, catalogCtrl.getProductBySlug);
router.post('/products', authenticateAdmin, validate(productSchema), catalogCtrl.createProduct);
router.patch('/products/:id', authenticateAdmin, validate(productSchema.partial()), catalogCtrl.updateProduct);
router.delete('/products/:id', authenticateAdmin, catalogCtrl.deleteProduct);

router.get('/variants', authenticateAdmin, catalogCtrl.listVariants);
router.post('/products/:productId/variants', authenticateAdmin, validate(variantInputSchema), catalogCtrl.createVariant);
router.patch('/variants/:id', authenticateAdmin, validate(variantInputSchema.partial()), catalogCtrl.updateVariant);
router.delete('/variants/:id', authenticateAdmin, catalogCtrl.deleteVariant);

router.get('/reviews/public', catalogCtrl.listPublicReviews);
router.post('/products/:id/reviews', authenticate, validate(reviewSchema), catalogCtrl.createReview);
router.get('/reviews/admin', authenticateAdmin, catalogCtrl.listAllReviewsAdmin);
router.patch('/reviews/:id/moderate', authenticateAdmin, catalogCtrl.moderateReview);

router.post('/media/upload', authenticateAdmin, upload.single('image'), catalogCtrl.uploadMedia);
router.get('/media/:id', catalogCtrl.getMediaAsset);
router.delete('/media/:id', authenticateAdmin, catalogCtrl.deleteMediaAsset);

export default router;
