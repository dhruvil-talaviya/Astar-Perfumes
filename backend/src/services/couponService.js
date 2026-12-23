import { Coupon } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { round2 } from './taxService.js';

export function normalizeCustomerKeys(customerKey, customerKeys = []) {
  const keys = new Set();
  const list = Array.isArray(customerKeys) ? [...customerKeys, customerKey] : [customerKey];
  for (const k of list) {
    if (k !== undefined && k !== null && String(k).trim()) {
      keys.add(String(k).trim().toLowerCase());
    }
  }
  return Array.from(keys);
}

/**
 * Evaluates a loaded Coupon document against cart items and customer identity.
 * Shared by validation and public coupon discovery so rules never diverge.
 */
export function evaluateCouponAgainstCart({
  coupon,
  cartItems = [],
  subtotal = 0,
  shippingCharge = 0,
  customerKeys = []
}) {
  if (!coupon || !coupon.isActive) {
    throw new AppError('Coupon code is invalid or inactive', 400, 'INVALID_COUPON');
  }

  const now = new Date();
  if (coupon.startDate && now < new Date(coupon.startDate)) {
    throw new AppError('This coupon is not active yet', 400, 'COUPON_NOT_STARTED');
  }
  if (coupon.expiryDate && now > new Date(coupon.expiryDate)) {
    throw new AppError('This coupon has expired', 400, 'COUPON_EXPIRED');
  }
  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
    throw new AppError('Coupon usage limit has been reached', 400, 'COUPON_LIMIT_REACHED');
  }

  const minOrder = Number(coupon.minOrderValue || 0);
  if (subtotal < minOrder) {
    const shortfall = round2(minOrder - subtotal);
    throw new AppError(
      `Minimum order value of ₹${minOrder} required for ${coupon.code} (add ₹${shortfall} more)`,
      400,
      'COUPON_MIN_ORDER'
    );
  }

  if (customerKeys.length && coupon.perCustomerLimit) {
    const usedByUser = (coupon.usageByCustomer || [])
      .filter((u) => customerKeys.includes(String(u.customerKey).toLowerCase()))
      .reduce((max, u) => Math.max(max, Number(u.count || 0)), 0);
    if (usedByUser >= coupon.perCustomerLimit) {
      throw new AppError('You have already reached the usage limit for this coupon', 400, 'COUPON_CUSTOMER_LIMIT');
    }
  }

  let eligibleAmount = subtotal;
  if (coupon.type === 'brand') {
    const brandIds = (coupon.applicableBrands || []).map((b) => String(b?._id || b));
    if (!brandIds.length) {
      throw new AppError('This brand coupon has no eligible brands configured', 400, 'COUPON_BRAND_MISMATCH');
    }
    const brandSet = new Set(brandIds);
    eligibleAmount = cartItems.reduce((sum, item) => {
      const itemBrandId = String(item.product?.brand?._id || item.product?.brand || '');
      return brandSet.has(itemBrandId) ? sum + Number(item.variant?.sellingPrice || 0) * Number(item.quantity || 0) : sum;
    }, 0);
    if (eligibleAmount <= 0) {
      throw new AppError('This coupon is only valid on selected brands', 400, 'COUPON_BRAND_MISMATCH');
    }
  } else if (coupon.type === 'product') {
    const productIds = (coupon.applicableProducts || []).map((p) => String(p?._id || p));
    if (!productIds.length) {
      throw new AppError('This product coupon has no eligible perfumes configured', 400, 'COUPON_PRODUCT_MISMATCH');
    }
    const prodSet = new Set(productIds);
    eligibleAmount = cartItems.reduce((sum, item) => {
      const prodId = String(item.product?._id || item.product || '');
      return prodSet.has(prodId) ? sum + Number(item.variant?.sellingPrice || 0) * Number(item.quantity || 0) : sum;
    }, 0);
    if (eligibleAmount <= 0) {
      throw new AppError('This coupon is only valid on selected perfumes', 400, 'COUPON_PRODUCT_MISMATCH');
    }
  }

  let discountAmount = 0;
  let shippingDiscount = 0;

  if (coupon.type === 'free_shipping') {
    shippingDiscount = shippingCharge;
  } else if (coupon.type === 'fixed') {
    discountAmount = Math.min(Number(coupon.value || 0), eligibleAmount);
  } else {
    discountAmount = (eligibleAmount * Number(coupon.value || 0)) / 100;
    if (coupon.maxDiscount && coupon.maxDiscount > 0) {
      discountAmount = Math.min(discountAmount, coupon.maxDiscount);
    }
    discountAmount = Math.min(discountAmount, eligibleAmount);
  }

  return {
    coupon,
    discountAmount: round2(discountAmount),
    shippingDiscount: round2(shippingDiscount)
  };
}

/**
 * Validates a coupon code against cart items and customer identity.
 * Never trusts frontend discount values.
 */
export async function validateAndCalculateCoupon({
  code,
  cartItems,
  subtotal,
  shippingCharge,
  customerKey,
  customerKeys = []
}) {
  if (!code) {
    return { coupon: null, discountAmount: 0, shippingDiscount: 0 };
  }

  const normalizedCode = String(code).trim().toUpperCase();
  const coupon = await Coupon.findOne({ code: normalizedCode });
  const keys = normalizeCustomerKeys(customerKey, customerKeys);

  return evaluateCouponAgainstCart({
    coupon,
    cartItems,
    subtotal,
    shippingCharge,
    customerKeys: keys
  });
}

/**
 * Lists active storefront-visible coupons with live eligibility against the customer's cart.
 */
export async function listAvailableCouponsForCart({
  cartItems = [],
  subtotal = 0,
  shippingCharge = 0,
  customerKeys = []
}) {
  const now = new Date();
  const keys = normalizeCustomerKeys(null, customerKeys);

  const coupons = await Coupon.find({
    isActive: true,
    isPublic: { $ne: false },
    startDate: { $lte: now },
    expiryDate: { $gte: now }
  })
    .populate('applicableBrands', 'name')
    .populate('applicableProducts', 'name')
    .sort({ minOrderValue: 1, value: -1 })
    .lean();

  const results = [];
  for (const c of coupons) {
    if (c.usageLimit && c.usedCount >= c.usageLimit) continue;

    if (keys.length && c.perCustomerLimit) {
      const usedByUser = (c.usageByCustomer || [])
        .filter((u) => keys.includes(String(u.customerKey).toLowerCase()))
        .reduce((max, u) => Math.max(max, Number(u.count || 0)), 0);
      if (usedByUser >= c.perCustomerLimit) continue;
    }

    let eligible = false;
    let potentialDiscount = 0;
    let reason = '';

    try {
      const evalRes = evaluateCouponAgainstCart({
        coupon: c,
        cartItems,
        subtotal,
        shippingCharge,
        customerKeys: keys
      });
      eligible = true;
      potentialDiscount = round2(evalRes.discountAmount + evalRes.shippingDiscount);
    } catch (err) {
      eligible = false;
      reason = err.message;
    }

    const scopeNames =
      c.type === 'brand'
        ? (c.applicableBrands || []).map((b) => b?.name).filter(Boolean)
        : c.type === 'product'
        ? (c.applicableProducts || []).map((p) => p?.name).filter(Boolean)
        : [];

    results.push({
      _id: c._id,
      code: c.code,
      description: c.description,
      type: c.type,
      value: c.value,
      maxDiscount: c.maxDiscount,
      minOrderValue: c.minOrderValue || 0,
      expiryDate: c.expiryDate,
      scopeLabel: scopeNames.length ? scopeNames.join(', ') : '',
      eligible,
      potentialDiscount,
      reason
    });
  }

  return results.sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.potentialDiscount - a.potentialDiscount);
}

/**
 * Records coupon redemption & attribution metrics after an order payment succeeds.
 */
export async function recordCouponRedemption({ couponId, customerKeys = [], discountAmount = 0, orderTotal = 0 }) {
  if (!couponId) return;
  const keys = normalizeCustomerKeys(null, customerKeys);
  const coupon = await Coupon.findById(couponId);
  if (!coupon) return;

  coupon.usedCount += 1;
  coupon.totalDiscountGiven = round2((coupon.totalDiscountGiven || 0) + (discountAmount || 0));
  coupon.totalAttributedRevenue = round2((coupon.totalAttributedRevenue || 0) + (orderTotal || 0));

  for (const key of keys) {
    const existing = coupon.usageByCustomer.find((u) => u.customerKey === key);
    if (existing) existing.count += 1;
    else coupon.usageByCustomer.push({ customerKey: key, count: 1 });
  }

  await coupon.save();
}
