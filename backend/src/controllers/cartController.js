import { Cart, Inventory, Product, ProductVariant, Wishlist } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { listAvailableCouponsForCart, validateAndCalculateCoupon } from '../services/couponService.js';
import { calculateShippingCharge } from '../services/shippingRuleService.js';
import { calculateGstBreakdown, getActiveTaxSetting, round2 } from '../services/taxService.js';

function getCartQuery(req) {
  if (req.user) return { user: req.user._id };
  const sessionId = req.headers['x-cart-session'] || req.cookies?.astar_cart_session;
  if (!sessionId) return null;
  return { sessionId: String(sessionId) };
}

function getRequestCustomerKeys(req, populated = null) {
  return [req?.user?._id, req?.user?.email, populated?.user].filter(Boolean).map((v) => String(v));
}

async function hydrateCart(cart, req = null, overrideCouponCode = undefined, preloaded = null) {
  if (!cart) {
    const taxSetting = await getActiveTaxSetting();
    return {
      items: [],
      couponCode: '',
      appliedCoupon: null,
      availableCoupons: [],
      subtotal: 0,
      discountAmount: 0,
      shippingDiscount: 0,
      shippingCharge: 0,
      gstEnabled: Boolean(taxSetting.gstEnabled && Number(taxSetting.gstRate || 0) > 0),
      taxRate: taxSetting.gstEnabled ? Number(taxSetting.gstRate || 0) : 0,
      taxInclusive: taxSetting.isInclusive !== false,
      taxAmount: 0,
      totalAmount: 0,
      totalWeightGrams: 0
    };
  }

  const rawItems = Array.isArray(cart.items) ? cart.items : [];
  const productMap = new Map(preloaded?.products || []);
  const variantMap = new Map(preloaded?.variants || []);
  const inventoryMap = new Map(preloaded?.inventories || []);

  const missingProductIds = [];
  const missingVariantIds = [];
  const missingInventoryIds = [];

  for (const item of rawItems) {
    const pid = String(item?.product?._id || item?.product || '');
    const vid = String(item?.variant?._id || item?.variant || '');
    if (pid && !productMap.has(pid)) missingProductIds.push(pid);
    if (vid && !variantMap.has(vid)) missingVariantIds.push(vid);
    if (vid && !inventoryMap.has(vid)) missingInventoryIds.push(vid);
  }

  const [taxSetting, fetchedProducts, fetchedVariants, fetchedInventories] = await Promise.all([
    getActiveTaxSetting(),
    missingProductIds.length
      ? Product.find({ _id: { $in: missingProductIds } })
          .select('name slug brand images isActive gender concentration')
          .populate('brand', 'name slug')
          .lean()
      : Promise.resolve([]),
    missingVariantIds.length ? ProductVariant.find({ _id: { $in: missingVariantIds } }).lean() : Promise.resolve([]),
    missingInventoryIds.length
      ? Inventory.find({ variant: { $in: missingInventoryIds } }).select('variant quantityOnHand').lean()
      : Promise.resolve([])
  ]);

  for (const p of fetchedProducts) productMap.set(String(p._id), p);
  for (const v of fetchedVariants) variantMap.set(String(v._id), v);
  for (const inv of fetchedInventories) inventoryMap.set(String(inv.variant), inv.quantityOnHand);

  const validItems = [];
  let subtotal = 0;
  let totalWeightGrams = 0;

  for (const item of rawItems) {
    const product = productMap.get(String(item?.product?._id || item?.product || ''));
    const variant = variantMap.get(String(item?.variant?._id || item?.variant || ''));
    if (!product || !variant || !product.isActive || !variant.isActive) continue;
    const invQty = inventoryMap.get(String(variant._id));
    const availableStock = invQty ?? variant.stockQuantity ?? 0;
    const lineTotal = Number((variant.sellingPrice * item.quantity).toFixed(2));
    subtotal += lineTotal;
    totalWeightGrams += (variant.weightGrams || 250) * item.quantity;

    validItems.push({
      product: {
        _id: product._id,
        name: product.name,
        slug: product.slug,
        brand: product.brand,
        gender: product.gender,
        images: product.images,
        concentration: product.concentration
      },
      variant: {
        _id: variant._id,
        sizeLabel: variant.sizeLabel,
        sku: variant.sku,
        sellingPrice: variant.sellingPrice,
        mrp: variant.mrp,
        discountPercent: variant.discountPercent,
        stockQuantity: availableStock,
        images: variant.images
      },
      quantity: item.quantity,
      lineTotal,
      inStock: availableStock >= item.quantity
    });
  }

  const baseShipping = await calculateShippingCharge({ subtotal, totalWeightGrams });
  const customerKeys = getRequestCustomerKeys(req, cart);
  const activeCouponCode =
    overrideCouponCode !== undefined ? overrideCouponCode : cart.couponCode || '';
  let discountAmount = 0;
  let shippingDiscount = 0;
  let shippingCharge = baseShipping;
  let appliedCoupon = null;
  let couponError = '';
  let couponErrorCode = '';

  const availableCouponsPromise = validItems.length
    ? listAvailableCouponsForCart({
        cartItems: validItems,
        subtotal,
        shippingCharge: baseShipping,
        customerKeys
      }).catch(() => [])
    : Promise.resolve([]);

  if (activeCouponCode && validItems.length) {
    try {
      const couponResult = await validateAndCalculateCoupon({
        code: activeCouponCode,
        cartItems: validItems,
        subtotal,
        shippingCharge: baseShipping,
        customerKeys
      });
      discountAmount = couponResult.discountAmount;
      shippingDiscount = couponResult.shippingDiscount;
      shippingCharge = Math.max(0, round2(baseShipping - shippingDiscount));
      if (couponResult.coupon) {
        const c = couponResult.coupon;
        appliedCoupon = {
          code: c.code,
          type: c.type,
          value: c.value,
          maxDiscount: c.maxDiscount ?? null,
          minOrderValue: c.minOrderValue || 0,
          minQuantity: c.minQuantity || 0,
          applyPerSet: Boolean(c.applyPerSet),
          firstOrderOnly: Boolean(c.firstOrderOnly),
          applicableGenders: (c.applicableGenders || []).map((g) => String(g).toLowerCase()).filter(Boolean),
          applicableBrandIds: (c.applicableBrands || []).map((b) => String(b?._id || b)).filter(Boolean),
          applicableProductIds: (c.applicableProducts || []).map((p) => String(p?._id || p)).filter(Boolean),
          description: c.description || ''
        };
      }
    } catch (err) {
      couponError = err.message;
      couponErrorCode = err.code || 'INVALID_COUPON';
    }
  }

  if (overrideCouponCode === undefined && cart?.couponCode && (!validItems.length || couponError)) {
    cart.couponCode = '';
    await cart.save();
  }

  const [gst, availableCoupons] = [
    calculateGstBreakdown({
      subtotal,
      discountAmount,
      shippingCharge,
      taxSetting
    }),
    await availableCouponsPromise
  ];

  return {
    items: validItems,
    couponCode: appliedCoupon ? appliedCoupon.code : '',
    appliedCoupon,
    availableCoupons,
    couponError,
    couponErrorCode,
    subtotal: round2(subtotal),
    discountAmount: round2(discountAmount),
    shippingDiscount: round2(shippingDiscount),
    shippingCharge: round2(shippingCharge),
    gstEnabled: gst.gstEnabled,
    taxRate: gst.taxRate,
    taxInclusive: gst.taxInclusive,
    taxAmount: gst.taxAmount,
    totalAmount: gst.totalAmount,
    totalWeightGrams
  };
}

export const getCart = asyncHandler(async (req, res) => {
  const query = getCartQuery(req);
  const cart = query ? await Cart.findOne(query) : null;
  const hydrated = await hydrateCart(cart, req);
  res.json({ success: true, data: hydrated });
});

export const addToCart = asyncHandler(async (req, res) => {
  const { productId, variantId, quantity } = req.body;
  let query = getCartQuery(req);
  if (!query) {
    const newSession = req.headers['x-cart-session'] || `guest_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    query = { sessionId: newSession };
  }

  const [product, variant, inv, existingCart] = await Promise.all([
    Product.findOne({ _id: productId, isActive: true })
      .select('name slug brand images isActive gender concentration')
      .populate('brand', 'name slug')
      .lean(),
    ProductVariant.findOne({ _id: variantId, product: productId, isActive: true }).lean(),
    Inventory.findOne({ variant: variantId }).select('variant quantityOnHand').lean(),
    Cart.findOne(query)
  ]);
  if (!product || !variant) throw new AppError('Selected perfume size is unavailable', 404, 'VARIANT_NOT_FOUND');

  const stock = inv?.quantityOnHand ?? variant.stockQuantity ?? 0;
  if (stock < quantity) {
    throw new AppError(`Only ${stock} unit(s) available in ${variant.sizeLabel}`, 409, 'INSUFFICIENT_STOCK');
  }

  let cart = existingCart;
  if (!cart) {
    cart = new Cart({ ...query, items: [{ product: productId, variant: variantId, quantity }] });
  } else {
    const idx = cart.items.findIndex((i) => String(i.variant) === String(variantId));
    if (idx >= 0) {
      const nextQty = cart.items[idx].quantity + quantity;
      if (nextQty > stock) {
        throw new AppError(`Maximum available stock is ${stock} for ${variant.sizeLabel}`, 409, 'INSUFFICIENT_STOCK');
      }
      cart.items[idx].quantity = Math.min(20, nextQty);
    } else {
      cart.items.push({ product: productId, variant: variantId, quantity });
    }
  }
  await cart.save();

  const hydrated = await hydrateCart(cart, req, undefined, {
    products: [[String(product._id), product]],
    variants: [[String(variant._id), variant]],
    inventories: [[String(variant._id), inv?.quantityOnHand]]
  });
  res.json({ success: true, data: hydrated });
});

export const updateCartItem = asyncHandler(async (req, res) => {
  const { variantId } = req.params;
  const { quantity } = req.body;
  const query = getCartQuery(req);
  if (!query) throw new AppError('Cart not found', 404, 'CART_NOT_FOUND');

  const isRemoving = Number(quantity) <= 0;
  const [cart, inv, variant] = await Promise.all([
    Cart.findOne(query),
    isRemoving ? Promise.resolve(null) : Inventory.findOne({ variant: variantId }).select('variant quantityOnHand').lean(),
    isRemoving ? Promise.resolve(null) : ProductVariant.findById(variantId).lean()
  ]);
  if (!cart) throw new AppError('Cart not found', 404, 'CART_NOT_FOUND');

  if (isRemoving) {
    cart.items = cart.items.filter((i) => String(i.variant) !== String(variantId));
  } else {
    const stock = inv?.quantityOnHand ?? variant?.stockQuantity ?? 0;
    if (Number(quantity) > stock) {
      throw new AppError(`Only ${stock} unit(s) available`, 409, 'INSUFFICIENT_STOCK');
    }
    const item = cart.items.find((i) => String(i.variant) === String(variantId));
    if (!item) throw new AppError('Item not in cart', 404, 'CART_ITEM_NOT_FOUND');
    item.quantity = Math.min(20, Number(quantity));
  }

  if (cart.items.length === 0) {
    cart.couponCode = '';
  }

  await cart.save();
  const hydrated = await hydrateCart(
    cart,
    req,
    undefined,
    variant
      ? {
          variants: [[String(variant._id), variant]],
          inventories: [[String(variant._id), inv?.quantityOnHand]]
        }
      : null
  );
  res.json({ success: true, data: hydrated });
});

export const removeCartItem = asyncHandler(async (req, res) => {
  const query = getCartQuery(req);
  if (!query) return res.json({ success: true, data: await hydrateCart(null, req) });

  const cart = await Cart.findOne(query);
  if (cart) {
    cart.items = cart.items.filter((i) => String(i.variant) !== String(req.params.variantId));
    if (cart.items.length === 0) {
      cart.couponCode = '';
    }
    await cart.save();
  }
  const hydrated = await hydrateCart(cart, req);
  res.json({ success: true, data: hydrated });
});

export const applyCouponToCart = asyncHandler(async (req, res) => {
  const query = getCartQuery(req);
  if (!query) throw new AppError('Cart is empty', 400, 'EMPTY_CART');
  const cart = await Cart.findOne(query);
  if (!cart || !cart.items.length) throw new AppError('Cart is empty', 400, 'EMPTY_CART');

  const candidateCode = req.body.code.trim().toUpperCase();
  const hydrated = await hydrateCart(cart, req, candidateCode);
  if (hydrated.couponError) {
    throw new AppError(hydrated.couponError, 400, hydrated.couponErrorCode || 'INVALID_COUPON');
  }
  cart.couponCode = candidateCode;
  await cart.save();
  res.json({ success: true, data: hydrated });
});

export const removeCouponFromCart = asyncHandler(async (req, res) => {
  const query = getCartQuery(req);
  const cart = query ? await Cart.findOne(query) : null;
  if (cart) {
    cart.couponCode = '';
    await cart.save();
  }
  const hydrated = await hydrateCart(cart, req, '');
  res.json({ success: true, data: hydrated });
});

export const listAvailableCoupons = asyncHandler(async (req, res) => {
  const query = getCartQuery(req);
  const cart = query ? await Cart.findOne(query) : null;
  const hydrated = await hydrateCart(cart, req);
  res.json({ success: true, data: hydrated.availableCoupons || [] });
});

// --- WISHLIST ---
export const getWishlist = asyncHandler(async (req, res) => {
  const wl = await Wishlist.findOne({ user: req.user._id })
    .populate({
      path: 'items.product',
      select: 'name slug brand images minPrice maxPrice concentration gender isActive',
      populate: { path: 'brand', select: 'name slug' }
    })
    .populate('items.variant', 'sizeLabel sellingPrice mrp discountPercent stockQuantity')
    .lean();

  res.json({ success: true, data: wl?.items || [] });
});

export const toggleWishlist = asyncHandler(async (req, res) => {
  const { productId, variantId = null } = req.body;
  let wl = await Wishlist.findOne({ user: req.user._id });
  if (!wl) wl = await Wishlist.create({ user: req.user._id, items: [] });

  const idx = wl.items.findIndex((i) => String(i.product) === String(productId));
  let action = 'added';
  if (idx >= 0) {
    wl.items.splice(idx, 1);
    action = 'removed';
  } else {
    wl.items.push({ product: productId, variant: variantId });
  }
  await wl.save();
  res.json({ success: true, action, count: wl.items.length });
});
