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

async function hydrateCart(cart, req = null, overrideCouponCode = undefined) {
  if (!cart) {
    const taxSetting = await getActiveTaxSetting();
    return {
      items: [],
      couponCode: '',
      appliedCoupon: null,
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

  const [taxSetting, populated] = await Promise.all([
    getActiveTaxSetting(),
    Cart.findById(cart._id)
      .populate({
        path: 'items.product',
        select: 'name slug brand images isActive gender concentration',
        populate: { path: 'brand', select: 'name slug' }
      })
      .populate('items.variant')
      .lean()
  ]);

  const variantIds = (populated?.items || []).map((i) => i?.variant?._id).filter(Boolean);
  const inventories = variantIds.length
    ? await Inventory.find({ variant: { $in: variantIds } }).select('variant quantityOnHand').lean()
    : [];
  const inventoryMap = new Map(inventories.map((inv) => [String(inv.variant), inv.quantityOnHand]));

  const validItems = [];
  let subtotal = 0;
  let totalWeightGrams = 0;

  for (const item of populated?.items || []) {
    if (!item.product || !item.variant || !item.product.isActive || !item.variant.isActive) continue;
    const invQty = inventoryMap.get(String(item.variant._id));
    const availableStock = invQty ?? item.variant.stockQuantity ?? 0;
    const lineTotal = Number((item.variant.sellingPrice * item.quantity).toFixed(2));
    subtotal += lineTotal;
    totalWeightGrams += (item.variant.weightGrams || 250) * item.quantity;

    validItems.push({
      product: {
        _id: item.product._id,
        name: item.product.name,
        slug: item.product.slug,
        brand: item.product.brand,
        images: item.product.images,
        concentration: item.product.concentration
      },
      variant: {
        _id: item.variant._id,
        sizeLabel: item.variant.sizeLabel,
        sku: item.variant.sku,
        sellingPrice: item.variant.sellingPrice,
        mrp: item.variant.mrp,
        discountPercent: item.variant.discountPercent,
        stockQuantity: availableStock,
        images: item.variant.images
      },
      quantity: item.quantity,
      lineTotal,
      inStock: availableStock >= item.quantity
    });
  }

  const baseShipping = await calculateShippingCharge({ subtotal, totalWeightGrams });
  const activeCouponCode =
    overrideCouponCode !== undefined ? overrideCouponCode : populated.couponCode || cart.couponCode || '';
  let discountAmount = 0;
  let shippingDiscount = 0;
  let shippingCharge = baseShipping;
  let appliedCoupon = null;
  let couponError = '';

  if (activeCouponCode && validItems.length) {
    try {
      const couponResult = await validateAndCalculateCoupon({
        code: activeCouponCode,
        cartItems: validItems,
        subtotal,
        shippingCharge: baseShipping,
        customerKeys: getRequestCustomerKeys(req, populated)
      });
      discountAmount = couponResult.discountAmount;
      shippingDiscount = couponResult.shippingDiscount;
      shippingCharge = Math.max(0, round2(baseShipping - shippingDiscount));
      if (couponResult.coupon) {
        appliedCoupon = {
          code: couponResult.coupon.code,
          type: couponResult.coupon.type,
          value: couponResult.coupon.value,
          description: couponResult.coupon.description || ''
        };
      }
    } catch (err) {
      couponError = err.message;
    }
  }

  if (overrideCouponCode === undefined && cart?.couponCode && (!validItems.length || couponError)) {
    cart.couponCode = '';
    await cart.save();
  }

  const gst = calculateGstBreakdown({
    subtotal,
    discountAmount,
    shippingCharge,
    taxSetting
  });

  return {
    items: validItems,
    couponCode: appliedCoupon ? appliedCoupon.code : '',
    appliedCoupon,
    couponError,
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
  const [product, variant, inv] = await Promise.all([
    Product.findOne({ _id: productId, isActive: true }),
    ProductVariant.findOne({ _id: variantId, product: productId, isActive: true }),
    Inventory.findOne({ variant: variantId })
  ]);
  if (!product || !variant) throw new AppError('Selected perfume size is unavailable', 404, 'VARIANT_NOT_FOUND');

  const stock = inv?.quantityOnHand ?? variant.stockQuantity ?? 0;
  if (stock < quantity) {
    throw new AppError(`Only ${stock} unit(s) available in ${variant.sizeLabel}`, 409, 'INSUFFICIENT_STOCK');
  }

  let query = getCartQuery(req);
  if (!query) {
    const newSession = req.headers['x-cart-session'] || `guest_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    query = { sessionId: newSession };
  }

  let cart = await Cart.findOne(query);
  if (!cart) {
    cart = await Cart.create({ ...query, items: [] });
  }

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
  await cart.save();

  const hydrated = await hydrateCart(cart, req);
  res.json({ success: true, data: hydrated });
});

export const updateCartItem = asyncHandler(async (req, res) => {
  const { variantId } = req.params;
  const { quantity } = req.body;
  const query = getCartQuery(req);
  if (!query) throw new AppError('Cart not found', 404, 'CART_NOT_FOUND');

  const cart = await Cart.findOne(query);
  if (!cart) throw new AppError('Cart not found', 404, 'CART_NOT_FOUND');

  if (Number(quantity) <= 0) {
    cart.items = cart.items.filter((i) => String(i.variant) !== String(variantId));
  } else {
    const inv = await Inventory.findOne({ variant: variantId });
    const variant = await ProductVariant.findById(variantId);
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
  const hydrated = await hydrateCart(cart, req);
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
    throw new AppError(hydrated.couponError, 400, 'INVALID_COUPON');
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
  const baseShipping = await calculateShippingCharge({
    subtotal: hydrated.subtotal,
    totalWeightGrams: hydrated.totalWeightGrams
  });
  const coupons = await listAvailableCouponsForCart({
    cartItems: hydrated.items,
    subtotal: hydrated.subtotal,
    shippingCharge: baseShipping,
    customerKeys: getRequestCustomerKeys(req, cart)
  });
  res.json({ success: true, data: coupons });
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
