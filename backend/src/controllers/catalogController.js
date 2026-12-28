import mongoose from 'mongoose';
import {
  Brand,
  Category,
  Inventory,
  MediaAsset,
  Order,
  OrderItem,
  Product,
  ProductVariant,
  Review,
  StockMovement
} from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { recordAuditLog } from '../services/auditService.js';
import { ensureInventoryForVariant, syncProductPriceRange } from '../services/inventoryService.js';
import { uploadImageBuffer } from '../services/cloudinaryService.js';
import { buildPaginationMeta, parsePaginationParams } from '../utils/paginate.js';
import { emitAdminNotification } from '../services/adminNotificationService.js';
import { getCached, invalidateCachePrefix, setCached } from '../utils/memoryCache.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// --- BRANDS ---
export const listBrands = asyncHandler(async (req, res) => {
  const includeInactive = req.query.includeInactive === 'true' && Boolean(req.admin);
  const cacheKey = !includeInactive && !req.admin ? `catalog:brands:${req.originalUrl}` : null;
  if (cacheKey) {
    const cached = getCached(cacheKey);
    if (cached) {
      res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
      return res.json(cached);
    }
  }

  const filter = includeInactive ? {} : { isActive: true };
  if (req.query.featured === 'true') filter.isFeatured = true;
  const { hasPagination, page, limit, skip } = parsePaginationParams(req.query, 12, 100);

  const [brands, total, counts] = await Promise.all([
    Brand.find(filter)
      .sort({ displayOrder: 1, name: 1 })
      .skip(hasPagination ? skip : 0)
      .limit(hasPagination ? limit : 0)
      .lean(),
    hasPagination ? Brand.countDocuments(filter) : Promise.resolve(0),
    Product.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: '$brand', count: { $sum: 1 } } }
    ])
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));
  const enriched = brands.map((b) => ({ ...b, productCount: countMap.get(String(b._id)) || 0 }));

  const payload = hasPagination
    ? { success: true, data: { items: enriched, pagination: buildPaginationMeta(page, limit, total) } }
    : { success: true, data: enriched };

  if (cacheKey) {
    setCached(cacheKey, payload, 60000);
    res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
  }
  res.json(payload);
});

export const getBrandBySlug = asyncHandler(async (req, res) => {
  const cacheKey = !req.admin ? `catalog:brand:${req.params.slug}` : null;
  if (cacheKey) {
    const cached = getCached(cacheKey);
    if (cached) {
      res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
      return res.json(cached);
    }
  }

  const brand = await Brand.findOne({ slug: req.params.slug, isActive: true }).lean();
  if (!brand) throw new AppError('Brand not found', 404, 'BRAND_NOT_FOUND');

  const products = await Product.find({ brand: brand._id, isActive: true })
    .populate('brand', 'name slug logoUrl')
    .sort({ isBestSeller: -1, createdAt: -1 })
    .lean();

  const productIds = products.map((p) => p._id);
  const variants = await ProductVariant.find({ product: { $in: productIds }, isActive: true })
    .sort({ sizeMl: 1 })
    .lean();

  const variantsByProduct = new Map();
  for (const v of variants) {
    const key = String(v.product);
    if (!variantsByProduct.has(key)) variantsByProduct.set(key, []);
    variantsByProduct.get(key).push({
      _id: v._id,
      sizeLabel: v.sizeLabel,
      sizeMl: v.sizeMl,
      sku: v.sku,
      sellingPrice: v.sellingPrice,
      mrp: v.mrp,
      discountPercent: v.discountPercent,
      stockQuantity: v.stockQuantity,
      images: v.images
    });
  }

  const enrichedProducts = products.map((p) => ({
    ...p,
    variants: variantsByProduct.get(String(p._id)) || []
  }));

  const payload = { success: true, data: { brand, products: enrichedProducts } };
  if (cacheKey) {
    setCached(cacheKey, payload, 45000);
    res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
  }
  res.json(payload);
});

export const createBrand = asyncHandler(async (req, res) => {
  const slug = req.body.slug ? slugify(req.body.slug) : slugify(req.body.name);
  const brand = await Brand.create({ ...req.body, slug });
  invalidateCachePrefix('catalog:');
  await recordAuditLog({
    req,
    action: 'CREATE_BRAND',
    resourceType: 'Brand',
    resourceId: brand._id,
    summary: `Created brand ${brand.name}`
  });
  res.status(201).json({ success: true, data: brand });
});

export const updateBrand = asyncHandler(async (req, res) => {
  const updates = { ...req.body };
  if (updates.slug) updates.slug = slugify(updates.slug);
  const brand = await Brand.findByIdAndUpdate(req.params.id, updates, { new: true });
  if (!brand) throw new AppError('Brand not found', 404, 'BRAND_NOT_FOUND');
  invalidateCachePrefix('catalog:');
  await recordAuditLog({
    req,
    action: 'UPDATE_BRAND',
    resourceType: 'Brand',
    resourceId: brand._id,
    summary: `Updated brand ${brand.name}`
  });
  res.json({ success: true, data: brand });
});

export const deleteBrand = asyncHandler(async (req, res) => {
  const brand = await Brand.findById(req.params.id);
  if (!brand) throw new AppError('Brand not found', 404, 'BRAND_NOT_FOUND');

  const productCount = await Product.countDocuments({ brand: brand._id });
  if (productCount === 0) {
    await Brand.findByIdAndDelete(brand._id);
  } else {
    brand.isActive = false;
    await brand.save();
  }
  invalidateCachePrefix('catalog:');

  await recordAuditLog({
    req,
    action: 'DELETE_BRAND',
    resourceType: 'Brand',
    resourceId: brand._id,
    summary: `${productCount === 0 ? 'Deleted' : 'Deactivated'} brand ${brand.name}`
  });

  res.json({
    success: true,
    message: productCount === 0 ? 'Brand deleted' : 'Brand deactivated (has existing products)'
  });
});

// --- CATEGORIES ---
export const listCategories = asyncHandler(async (req, res) => {
  const cacheKey = !req.admin ? `catalog:categories:${req.originalUrl}` : null;
  if (cacheKey) {
    const cached = getCached(cacheKey);
    if (cached) {
      res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
      return res.json(cached);
    }
  }

  const { hasPagination, page, limit, skip } = parsePaginationParams(req.query, 12, 100);
  const filter = { isActive: true };
  let payload;
  if (hasPagination) {
    const [categories, total] = await Promise.all([
      Category.find(filter).sort({ displayOrder: 1, name: 1 }).skip(skip).limit(limit).lean(),
      Category.countDocuments(filter)
    ]);
    payload = {
      success: true,
      data: { items: categories, pagination: buildPaginationMeta(page, limit, total) }
    };
  } else {
    const categories = await Category.find(filter).sort({ displayOrder: 1, name: 1 }).lean();
    payload = { success: true, data: categories };
  }
  if (cacheKey) {
    setCached(cacheKey, payload, 60000);
    res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
  }
  res.json(payload);
});

export const createCategory = asyncHandler(async (req, res) => {
  const slug = req.body.slug ? slugify(req.body.slug) : slugify(req.body.name);
  const category = await Category.create({ ...req.body, slug });
  invalidateCachePrefix('catalog:');
  await recordAuditLog({
    req,
    action: 'CREATE_CATEGORY',
    resourceType: 'Category',
    resourceId: category._id,
    summary: `Created category ${category.name}`
  });
  res.status(201).json({ success: true, data: category });
});

export const updateCategory = asyncHandler(async (req, res) => {
  const updates = { ...req.body };
  if (updates.slug) updates.slug = slugify(updates.slug);
  else if (updates.name) updates.slug = slugify(updates.name);
  const category = await Category.findByIdAndUpdate(req.params.id, updates, { new: true });
  if (!category) throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
  invalidateCachePrefix('catalog:');
  await recordAuditLog({
    req,
    action: 'UPDATE_CATEGORY',
    resourceType: 'Category',
    resourceId: category._id,
    summary: `Updated category ${category.name}`
  });
  res.json({ success: true, data: category });
});

export const deleteCategory = asyncHandler(async (req, res) => {
  const category = await Category.findById(req.params.id);
  if (!category) throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');

  const productCount = await Product.countDocuments({ category: category._id });
  if (productCount === 0) {
    await Category.findByIdAndDelete(category._id);
  } else {
    category.isActive = false;
    await category.save();
  }
  invalidateCachePrefix('catalog:');

  await recordAuditLog({
    req,
    action: 'DELETE_CATEGORY',
    resourceType: 'Category',
    resourceId: category._id,
    summary: `${productCount === 0 ? 'Deleted' : 'Deactivated'} category ${category.name}`
  });

  res.json({
    success: true,
    message: productCount === 0 ? 'Category deleted' : 'Category archived (has existing products)'
  });
});

// --- PRODUCTS ---
export const listProducts = asyncHandler(async (req, res) => {
  const {
    brand,
    gender,
    fragranceFamily,
    size,
    minPrice,
    maxPrice,
    inStock,
    hasDiscount,
    isBestSeller,
    isNewArrival,
    isFeatured,
    search,
    sort = 'popular',
    page = 1,
    limit = 16,
    includeInactive
  } = req.query;

  const isAdmin = Boolean(req.admin);
  const cacheKey = !isAdmin ? `catalog:products:${req.originalUrl}` : null;
  if (cacheKey) {
    const cached = getCached(cacheKey);
    if (cached) {
      res.set('Cache-Control', 'public, max-age=20, stale-while-revalidate=90');
      return res.json(cached);
    }
  }
  const filter = includeInactive === 'true' && isAdmin ? {} : { isActive: true };

  if (brand) {
    const brandSlugs = String(brand).split(',').map((s) => s.trim());
    const brandIds = [];
    const slugList = [];
    for (const b of brandSlugs) {
      if (mongoose.Types.ObjectId.isValid(b)) brandIds.push(b);
      else slugList.push(b.toLowerCase());
    }
    const foundBrands = slugList.length ? await Brand.find({ slug: { $in: slugList } }).select('_id') : [];
    filter.brand = { $in: [...brandIds, ...foundBrands.map((b) => b._id)] };
  }

  if (gender) {
    const genders = String(gender).split(',').map((g) => g.trim().toLowerCase());
    filter.gender = { $in: genders };
  }

  if (fragranceFamily) {
    const families = String(fragranceFamily).split(',').map((f) => f.trim());
    filter.fragranceFamily = { $in: families.map((f) => new RegExp(`^${f}$`, 'i')) };
  }

  if (isBestSeller === 'true') filter.isBestSeller = true;
  if (isNewArrival === 'true') filter.isNewArrival = true;
  if (isFeatured === 'true') filter.isFeatured = true;

  if (search) {
    const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const matchingBrands = await Brand.find({ name: regex }).select('_id');
    filter.$or = [
      { name: regex },
      { shortDescription: regex },
      { topNotes: regex },
      { heartNotes: regex },
      { baseNotes: regex },
      { fragranceFamily: regex },
      ...(matchingBrands.length ? [{ brand: { $in: matchingBrands.map((b) => b._id) } }] : [])
    ];
  }

  // Variant-level filtering (size, price range, availability, discount)
  const variantFilter = isAdmin && includeInactive === 'true' ? {} : { isActive: true };
  let requireVariantMatch = false;

  if (size) {
    requireVariantMatch = true;
    const sizes = String(size).split(',').map((s) => s.trim());
    variantFilter.sizeLabel = { $in: sizes.map((s) => new RegExp(`^${s}$`, 'i')) };
  }
  if (minPrice !== undefined || maxPrice !== undefined) {
    requireVariantMatch = true;
    variantFilter.sellingPrice = {};
    if (minPrice !== undefined && minPrice !== '') variantFilter.sellingPrice.$gte = Number(minPrice);
    if (maxPrice !== undefined && maxPrice !== '') variantFilter.sellingPrice.$lte = Number(maxPrice);
  }
  if (inStock === 'true') {
    requireVariantMatch = true;
    variantFilter.stockQuantity = { $gt: 0 };
  }
  if (hasDiscount === 'true') {
    requireVariantMatch = true;
    variantFilter.discountPercent = { $gt: 0 };
  }

  if (requireVariantMatch) {
    const matchingVariantProductIds = await ProductVariant.distinct('product', variantFilter);
    filter._id = { $in: matchingVariantProductIds };
  }

  let sortObj = { totalSold: -1, isBestSeller: -1, createdAt: -1 };
  if (sort === 'price_asc') sortObj = { minPrice: 1, createdAt: -1 };
  else if (sort === 'price_desc') sortObj = { minPrice: -1, createdAt: -1 };
  else if (sort === 'newest') sortObj = { isNewArrival: -1, createdAt: -1 };
  else if (sort === 'rating') sortObj = { averageRating: -1, reviewCount: -1 };

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(60, Math.max(1, Number(limit) || 16));
  const skip = (pageNum - 1) * limitNum;

  const [products, total] = await Promise.all([
    Product.find(filter)
      .populate('brand', 'name slug logoUrl countryOfOrigin')
      .populate('category', 'name slug')
      .sort(sortObj)
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Product.countDocuments(filter)
  ]);

  const productIds = products.map((p) => p._id);
  const variants = await ProductVariant.find({
    product: { $in: productIds },
    ...(isAdmin ? {} : { isActive: true })
  })
    .sort({ sizeMl: 1 })
    .lean();

  const variantsByProduct = new Map();
  for (const v of variants) {
    const key = String(v.product);
    if (!variantsByProduct.has(key)) variantsByProduct.set(key, []);
    const publicVariant = {
      _id: v._id,
      sizeLabel: v.sizeLabel,
      sizeMl: v.sizeMl,
      sku: v.sku,
      barcode: v.barcode,
      sellingPrice: v.sellingPrice,
      mrp: v.mrp,
      discountPercent: v.discountPercent,
      stockQuantity: v.stockQuantity,
      weightGrams: v.weightGrams,
      dimensionsCm: v.dimensionsCm,
      images: v.images,
      isActive: v.isActive,
      ...(isAdmin ? { purchasePrice: v.purchasePrice, lowStockThreshold: v.lowStockThreshold } : {})
    };
    variantsByProduct.get(key).push(publicVariant);
  }

  const items = products.map((p) => ({
    ...p,
    variants: variantsByProduct.get(String(p._id)) || []
  }));

  const payload = {
    success: true,
    data: {
      items,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum)
      }
    }
  };
  if (cacheKey) {
    setCached(cacheKey, payload, 20000);
    res.set('Cache-Control', 'public, max-age=20, stale-while-revalidate=90');
  }
  res.json(payload);
});

export const searchSuggestions = asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const cacheKey = q ? `catalog:suggest:v2:${q.toLowerCase()}` : 'catalog:suggest:v2:popular';
  const cached = getCached(cacheKey);
  if (cached) {
    res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=90');
    return res.json(cached);
  }

  if (!q) {
    const [brands, products] = await Promise.all([
      Brand.find({ isActive: true }).select('name slug logoUrl').sort({ isFeatured: -1, name: 1 }).limit(4).lean(),
      Product.find({ isActive: true })
        .populate('brand', 'name slug')
        .select('name slug images minPrice gender concentration')
        .sort({ isBestSeller: -1, createdAt: -1 })
        .limit(4)
        .lean()
    ]);
    const payload = { success: true, data: { brands, products } };
    setCached(cacheKey, payload, 30000);
    res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=90');
    return res.json(payload);
  }

  const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const brands = await Brand.find({ name: regex, isActive: true }).select('name slug logoUrl').limit(4).lean();
  const brandIds = brands.map((b) => b._id);

  const orClauses = [
    { name: regex },
    { topNotes: regex },
    { heartNotes: regex },
    { baseNotes: regex },
    { fragranceFamily: regex },
    { concentration: regex }
  ];
  if (brandIds.length) {
    orClauses.push({ brand: { $in: brandIds } });
  }

  const products = await Product.find({
    isActive: true,
    $or: orClauses
  })
    .populate('brand', 'name slug')
    .select('name slug images minPrice gender concentration')
    .limit(6)
    .lean();

  const payload = { success: true, data: { brands, products } };
  setCached(cacheKey, payload, 30000);
  res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=90');
  res.json(payload);
});

export const getProductBySlug = asyncHandler(async (req, res) => {
  const isAdmin = Boolean(req.admin);
  const cacheKey = !isAdmin ? `catalog:product:${req.params.slug}` : null;
  if (cacheKey) {
    const cached = getCached(cacheKey);
    if (cached) {
      res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
      return res.json(cached);
    }
  }
  const filter = mongoose.Types.ObjectId.isValid(req.params.slug)
    ? { _id: req.params.slug }
    : { slug: req.params.slug };
  if (!isAdmin) filter.isActive = true;

  const product = await Product.findOne(filter)
    .populate('brand', 'name slug tagline logoUrl countryOfOrigin')
    .populate('category', 'name slug')
    .lean();

  if (!product) throw new AppError('Perfume not found', 404, 'PRODUCT_NOT_FOUND');

  const [variants, reviews, relatedProducts, frequentlyBought] = await Promise.all([
    ProductVariant.find({ product: product._id, ...(isAdmin ? {} : { isActive: true }) })
      .sort({ sizeMl: 1 })
      .lean(),
    Review.find({ product: product._id, isApproved: true }).sort({ createdAt: -1 }).limit(20).lean(),
    Product.find({
      _id: { $ne: product._id },
      isActive: true,
      $or: [{ fragranceFamily: product.fragranceFamily }, { brand: product.brand._id }]
    })
      .populate('brand', 'name slug')
      .limit(4)
      .lean(),
    Product.find({
      _id: { $ne: product._id },
      isActive: true,
      gender: product.gender
    })
      .populate('brand', 'name slug')
      .sort({ totalSold: -1 })
      .limit(2)
      .lean()
  ]);

  const relIds = [...relatedProducts, ...frequentlyBought].map((p) => p._id);
  const relVariants = await ProductVariant.find({ product: { $in: relIds }, isActive: true })
    .sort({ sizeMl: 1 })
    .lean();
  const relVarMap = new Map();
  for (const v of relVariants) {
    const k = String(v.product);
    if (!relVarMap.has(k)) relVarMap.set(k, []);
    relVarMap.get(k).push({
      _id: v._id,
      sizeLabel: v.sizeLabel,
      sellingPrice: v.sellingPrice,
      mrp: v.mrp,
      discountPercent: v.discountPercent,
      stockQuantity: v.stockQuantity
    });
  }

  const sanitizedVariants = variants.map((v) => ({
    _id: v._id,
    sizeLabel: v.sizeLabel,
    sizeMl: v.sizeMl,
    sku: v.sku,
    barcode: v.barcode,
    sellingPrice: v.sellingPrice,
    mrp: v.mrp,
    discountPercent: v.discountPercent,
    stockQuantity: v.stockQuantity,
    weightGrams: v.weightGrams,
    dimensionsCm: v.dimensionsCm,
    images: v.images,
    isActive: v.isActive,
    ...(isAdmin ? { purchasePrice: v.purchasePrice, lowStockThreshold: v.lowStockThreshold } : {})
  }));

  const payload = {
    success: true,
    data: {
      product,
      variants: sanitizedVariants,
      reviews,
      relatedProducts: relatedProducts.map((p) => ({ ...p, variants: relVarMap.get(String(p._id)) || [] })),
      frequentlyBoughtTogether: frequentlyBought.map((p) => ({ ...p, variants: relVarMap.get(String(p._id)) || [] }))
    }
  };
  if (cacheKey) {
    setCached(cacheKey, payload, 30000);
    res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
  }
  res.json(payload);
});

export const createProduct = asyncHandler(async (req, res) => {
  const { variants = [], ...productData } = req.body;
  const slug = productData.slug ? slugify(productData.slug) : slugify(productData.name);

  const brand = await Brand.findById(productData.brand);
  if (!brand) throw new AppError('Referenced brand not found', 404, 'BRAND_NOT_FOUND');

  const product = await Product.create({ ...productData, slug });

  const createdVariants = [];
  for (const v of variants) {
    const variant = await ProductVariant.create({
      ...v,
      product: product._id,
      sku: v.sku.toUpperCase()
    });
    const inv = await ensureInventoryForVariant(variant);
    if (v.stockQuantity > 0) {
      await StockMovement.create({
        product: product._id,
        variant: variant._id,
        inventory: inv._id,
        quantity: v.stockQuantity,
        previousStock: 0,
        newStock: v.stockQuantity,
        movementType: 'initial_stock',
        referenceType: 'Manual',
        referenceNumber: variant.sku,
        unitCost: variant.purchasePrice,
        performedBy: req.user._id,
        reason: 'Initial opening stock on product creation'
      });
    }
    createdVariants.push(variant);
  }

  await syncProductPriceRange(product._id);
  const updatedProduct = await Product.findById(product._id).populate('brand', 'name slug');

  await recordAuditLog({
    req,
    action: 'CREATE_PRODUCT',
    resourceType: 'Product',
    resourceId: product._id,
    summary: `Created product ${product.name} with ${createdVariants.length} variants`
  });

  res.status(201).json({ success: true, data: { product: updatedProduct, variants: createdVariants } });
});

export const updateProduct = asyncHandler(async (req, res) => {
  const { variants, ...updates } = req.body;
  if (updates.slug) updates.slug = slugify(updates.slug);
  const product = await Product.findByIdAndUpdate(req.params.id, updates, { new: true });
  if (!product) throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
  invalidateCachePrefix('catalog:');

  await recordAuditLog({
    req,
    action: 'UPDATE_PRODUCT',
    resourceType: 'Product',
    resourceId: product._id,
    summary: `Updated product ${product.name}`
  });

  res.json({ success: true, data: product });
});

export const deleteProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');

  const orderRefs = await OrderItem.countDocuments({ product: product._id });
  if (orderRefs === 0) {
    const variantIds = await ProductVariant.find({ product: product._id }).distinct('_id');
    await Promise.all([
      StockMovement.deleteMany({ product: product._id }),
      Inventory.deleteMany({ $or: [{ product: product._id }, { variant: { $in: variantIds } }] }),
      Review.deleteMany({ product: product._id }),
      ProductVariant.deleteMany({ product: product._id }),
      Product.findByIdAndDelete(product._id)
    ]);
  } else {
    product.isActive = false;
    await product.save();
    await ProductVariant.updateMany({ product: product._id }, { $set: { isActive: false } });
  }

  await recordAuditLog({
    req,
    action: orderRefs === 0 ? 'DELETE_PRODUCT' : 'DEACTIVATE_PRODUCT',
    resourceType: 'Product',
    resourceId: product._id,
    summary: `${orderRefs === 0 ? 'Deleted' : 'Archived'} product ${product.name}`
  });
  res.json({
    success: true,
    message: orderRefs === 0 ? 'Product deleted permanently' : 'Product archived (existing order records preserved)'
  });
  invalidateCachePrefix('catalog:');
});

// --- VARIANTS ---
export const listVariants = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.productId) filter.product = req.query.productId;
  if (req.query.search) {
    const regex = new RegExp(String(req.query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const matchingProducts = await Product.find({ name: regex }).distinct('_id');
    filter.$or = [{ sku: regex }, { sizeLabel: regex }, { product: { $in: matchingProducts } }];
  }

  const { hasPagination, page, limit, skip } = parsePaginationParams(req.query, 20, 100);
  if (hasPagination) {
    const [variants, total] = await Promise.all([
      ProductVariant.find(filter)
        .populate({ path: 'product', select: 'name slug brand', populate: { path: 'brand', select: 'name slug' } })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      ProductVariant.countDocuments(filter)
    ]);
    return res.json({
      success: true,
      data: { items: variants, pagination: buildPaginationMeta(page, limit, total) }
    });
  }

  const variants = await ProductVariant.find(filter)
    .populate({ path: 'product', select: 'name slug brand', populate: { path: 'brand', select: 'name slug' } })
    .sort({ createdAt: -1 })
    .lean();
  res.json({ success: true, data: variants });
});

export const createVariant = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.productId);
  if (!product) throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');

  const variant = await ProductVariant.create({
    ...req.body,
    product: product._id,
    sku: req.body.sku.toUpperCase()
  });
  const inv = await ensureInventoryForVariant(variant);
  if (variant.stockQuantity > 0) {
    await StockMovement.create({
      product: product._id,
      variant: variant._id,
      inventory: inv._id,
      quantity: variant.stockQuantity,
      previousStock: 0,
      newStock: variant.stockQuantity,
      movementType: 'initial_stock',
      referenceType: 'Manual',
      referenceNumber: variant.sku,
      unitCost: variant.purchasePrice,
      performedBy: req.user._id,
      reason: 'Initial opening stock on variant creation'
    });
  }
  await syncProductPriceRange(product._id);

  await recordAuditLog({
    req,
    action: 'CREATE_VARIANT',
    resourceType: 'ProductVariant',
    resourceId: variant._id,
    summary: `Added ${variant.sizeLabel} (${variant.sku}) to ${product.name}`
  });

  res.status(201).json({ success: true, data: variant });
});

export const updateVariant = asyncHandler(async (req, res) => {
  const existing = await ProductVariant.findById(req.params.id);
  if (!existing) throw new AppError('Variant not found', 404, 'VARIANT_NOT_FOUND');

  const allowedUpdates = { ...req.body };
  delete allowedUpdates.stockQuantity; // Stock must be modified via inventory movements to preserve audit trail

  Object.assign(existing, allowedUpdates);
  await existing.save();
  await syncProductPriceRange(existing.product);

  await recordAuditLog({
    req,
    action: 'UPDATE_VARIANT',
    resourceType: 'ProductVariant',
    resourceId: existing._id,
    summary: `Updated variant ${existing.sku} (${existing.sizeLabel})`
  });

  res.json({ success: true, data: existing });
});

export const deleteVariant = asyncHandler(async (req, res) => {
  const variant = await ProductVariant.findById(req.params.id);
  if (!variant) throw new AppError('Variant not found', 404, 'VARIANT_NOT_FOUND');

  const orderRefs = await OrderItem.countDocuments({ variant: variant._id });
  if (orderRefs === 0) {
    await Promise.all([
      StockMovement.deleteMany({ variant: variant._id }),
      Inventory.deleteMany({ variant: variant._id }),
      ProductVariant.findByIdAndDelete(variant._id)
    ]);
  } else {
    variant.isActive = false;
    await variant.save();
  }

  await syncProductPriceRange(variant.product);
  await recordAuditLog({
    req,
    action: orderRefs === 0 ? 'DELETE_VARIANT' : 'DEACTIVATE_VARIANT',
    resourceType: 'ProductVariant',
    resourceId: variant._id,
    summary: `${orderRefs === 0 ? 'Deleted' : 'Deactivated'} variant ${variant.sku}`
  });
  res.json({ success: true, message: orderRefs === 0 ? 'Variant deleted' : 'Variant deactivated' });
});

// --- REVIEWS ---
export const createReview = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');

  const paidOrders = await Order.find({ user: req.user._id, paymentStatus: 'paid' }).select('_id');
  const orderIds = paidOrders.map((o) => o._id);
  const purchasedItem = orderIds.length
    ? await OrderItem.findOne({ order: { $in: orderIds }, product: product._id })
    : null;

  const review = await Review.findOneAndUpdate(
    { product: product._id, user: req.user._id },
    {
      product: product._id,
      user: req.user._id,
      order: purchasedItem?.order || null,
      authorName: req.user.name,
      rating: req.body.rating,
      title: req.body.title,
      comment: req.body.comment,
      isVerifiedPurchase: Boolean(purchasedItem),
      isApproved: true
    },
    { upsert: true, new: true }
  );

  const stats = await Review.aggregate([
    { $match: { product: product._id, isApproved: true } },
    { $group: { _id: '$product', avg: { $avg: '$rating' }, count: { $sum: 1 } } }
  ]);
  if (stats[0]) {
    await Product.findByIdAndUpdate(product._id, {
      averageRating: Number(stats[0].avg.toFixed(1)),
      reviewCount: stats[0].count
    });
  }

  await emitAdminNotification({
    category: 'review',
    title: `New Review (${req.body.rating}/5★): ${product.name}`,
    message: `${req.user.name}: "${req.body.title || req.body.comment?.slice(0, 80) || 'Customer feedback'}"`,
    link: '/astar-portal/reviews',
    metadata: { productId: String(product._id), rating: req.body.rating, reviewId: String(review._id) }
  });
  invalidateCachePrefix('catalog:');

  res.status(201).json({ success: true, data: review });
});

export const listPublicReviews = asyncHandler(async (_req, res) => {
  const cached = getCached('catalog:reviews:public');
  if (cached) {
    return res.json({ success: true, data: cached });
  }
  const reviews = await Review.find({ isApproved: true })
    .populate('product', 'name slug')
    .select('authorName rating title comment isVerifiedPurchase createdAt product')
    .sort({ isVerifiedPurchase: -1, createdAt: -1 })
    .limit(18)
    .lean();

  setCached('catalog:reviews:public', reviews, 30_000);
  res.json({ success: true, data: reviews });
});

export const listAllReviewsAdmin = asyncHandler(async (req, res) => {
  const { hasPagination, page, limit, skip } = parsePaginationParams(req.query, 20, 100);
  if (hasPagination) {
    const [reviews, total] = await Promise.all([
      Review.find().populate('product', 'name slug').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Review.countDocuments()
    ]);
    return res.json({
      success: true,
      data: { items: reviews, pagination: buildPaginationMeta(page, limit, total) }
    });
  }
  const reviews = await Review.find()
    .populate('product', 'name slug')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  res.json({ success: true, data: reviews });
});

export const moderateReview = asyncHandler(async (req, res) => {
  const review = await Review.findByIdAndUpdate(
    req.params.id,
    { isApproved: req.body.isApproved, adminReply: req.body.adminReply ?? '' },
    { new: true }
  );
  if (!review) throw new AppError('Review not found', 404, 'REVIEW_NOT_FOUND');

  const stats = await Review.aggregate([
    { $match: { product: review.product, isApproved: true } },
    { $group: { _id: '$product', avg: { $avg: '$rating' }, count: { $sum: 1 } } }
  ]);
  await Product.findByIdAndUpdate(review.product, {
    averageRating: stats[0] ? Number(stats[0].avg.toFixed(1)) : 0,
    reviewCount: stats[0] ? stats[0].count : 0
  });
  invalidateCachePrefix('catalog:');

  res.json({ success: true, data: review });
});

export const uploadMedia = asyncHandler(async (req, res) => {
  if (!req.file) throw new AppError('No image file provided', 400, 'FILE_REQUIRED');
  const folder = req.query.folder
    ? `astar-perfumes/${String(req.query.folder).replace(/[^a-z0-9-_]/gi, '')}`
    : 'astar-perfumes/products';

  try {
    const result = await uploadImageBuffer(req.file.buffer, folder);
    if (result?.configured && result?.url) {
      return res.json({ success: true, data: result });
    }
  } catch (cloudErr) {
    logger.warn('Cloudinary upload failed; falling back to persistent database media storage', {
      cloudName: env.CLOUDINARY_CLOUD_NAME,
      error: cloudErr?.message || String(cloudErr)
    });
  }

  // Persist image cleanly in MongoDB Atlas so uploads always work across localhost & Render
  const asset = await MediaAsset.create({
    folder,
    filename: String(req.file.originalname || 'upload.jpg').slice(0, 120),
    contentType: req.file.mimetype || 'image/jpeg',
    sizeBytes: req.file.size || req.file.buffer.length,
    data: req.file.buffer,
    uploadedBy: req.user?._id || null
  });

  const baseUrl = String(env.BACKEND_URL || `http://localhost:${env.PORT}`).replace(/\/+$/, '');
  const assetUrl = `${baseUrl}/api/v1/media/${asset._id}`;
  res.json({
    success: true,
    data: {
      configured: true,
      storage: 'database',
      url: assetUrl,
      publicId: String(asset._id)
    }
  });
});

export const getMediaAsset = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new AppError('Media asset not found', 404, 'MEDIA_NOT_FOUND');
  }
  const asset = await MediaAsset.findById(req.params.id).lean();
  if (!asset || !asset.data) {
    throw new AppError('Media asset not found', 404, 'MEDIA_NOT_FOUND');
  }
  const buf = Buffer.isBuffer(asset.data) ? asset.data : Buffer.from(asset.data.buffer || asset.data);
  res.setHeader('Content-Type', asset.contentType || 'image/jpeg');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(buf);
});

export const deleteMediaAsset = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new AppError('Media asset not found', 404, 'MEDIA_NOT_FOUND');
  }
  const deleted = await MediaAsset.findByIdAndDelete(req.params.id).lean();
  res.json({ success: true, data: { deleted: Boolean(deleted) } });
});
