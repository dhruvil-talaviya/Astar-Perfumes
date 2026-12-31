import mongoose from 'mongoose';
import { Coupon, Order } from '../models/index.js';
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

async function customerHasPriorPaidOrder(customerKeys = []) {
  if (!customerKeys.length) return false;
  const userIds = customerKeys.filter((k) => mongoose.isValidObjectId(k));
  const emails = customerKeys.filter((k) => k.includes('@'));
  const orClauses = [];
  if (userIds.length) orClauses.push({ user: { $in: userIds } });
  if (emails.length) orClauses.push({ customerEmail: { $in: emails } });
  if (!orClauses.length) return false;

  const existing = await Order.exists({
    $or: orClauses,
    paymentStatus: 'paid',
    orderStatus: { $nin: ['Cancelled', 'Failed', 'Refund Requested', 'Refunded'] }
  });
  return Boolean(existing);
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
  customerKeys = [],
  hasPriorPaidOrder = false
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

  if (coupon.firstOrderOnly && hasPriorPaidOrder) {
    throw new AppError('This offer is valid only on your first order', 400, 'COUPON_FIRST_ORDER_ONLY');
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

  const brandIds = (coupon.applicableBrands || [])
    .filter((b) => Boolean(b && b?.isActive !== false))
    .map((b) => String(b?._id || b));
  const productIds = (coupon.applicableProducts || [])
    .filter((p) => Boolean(p && p?.isActive !== false))
    .map((p) => String(p?._id || p));
  const genders = (coupon.applicableGenders || []).map((g) => String(g).toLowerCase()).filter(Boolean);

  if (coupon.type === 'brand' && !brandIds.length) {
    throw new AppError('This brand coupon has no eligible brands configured', 400, 'COUPON_BRAND_MISMATCH');
  }
  if (coupon.type === 'product' && !productIds.length) {
    throw new AppError('This product coupon has no eligible perfumes configured', 400, 'COUPON_PRODUCT_MISMATCH');
  }

  const brandSet = brandIds.length ? new Set(brandIds) : null;
  const prodSet = productIds.length ? new Set(productIds) : null;
  const genderSet = genders.length ? new Set(genders) : null;

  const eligibleItems = cartItems.filter((item) => {
    if (brandSet) {
      const itemBrandId = String(item.product?.brand?._id || item.product?.brand || '');
      if (!brandSet.has(itemBrandId)) return false;
    }
    if (prodSet) {
      const prodId = String(item.product?._id || item.product || '');
      if (!prodSet.has(prodId)) return false;
    }
    if (genderSet) {
      const itemGender = String(item.product?.gender || '').toLowerCase();
      if (!genderSet.has(itemGender)) return false;
    }
    return true;
  });

  const eligibleAmount = eligibleItems.reduce(
    (sum, item) => sum + Number(item.variant?.sellingPrice || 0) * Number(item.quantity || 0),
    0
  );
  const eligibleQty = eligibleItems.reduce((sum, item) => sum + Math.max(0, Number(item.quantity || 0)), 0);

  if (brandSet && eligibleAmount <= 0) {
    throw new AppError('This offer is only valid on selected brands', 400, 'COUPON_BRAND_MISMATCH');
  }
  if (prodSet && eligibleAmount <= 0) {
    throw new AppError('This offer is only valid on selected perfumes', 400, 'COUPON_PRODUCT_MISMATCH');
  }
  if (genderSet && eligibleAmount <= 0) {
    throw new AppError(`This offer is only valid on ${genders.join(' / ')} fragrances`, 400, 'COUPON_COLLECTION_MISMATCH');
  }

  const minQuantity = Math.max(0, Math.floor(Number(coupon.minQuantity || 0)));
  if (minQuantity > 0 && eligibleQty < minQuantity) {
    const needed = minQuantity - eligibleQty;
    const scopeText = prodSet || brandSet || genderSet ? 'qualifying ' : '';
    throw new AppError(
      `Add ${needed} more ${scopeText}perfume${needed > 1 ? 's' : ''} to unlock ${coupon.code} (minimum ${minQuantity} required)`,
      400,
      'COUPON_MIN_QTY'
    );
  }

  let discountAmount = 0;
  let shippingDiscount = 0;

  if (coupon.type === 'free_shipping') {
    shippingDiscount = shippingCharge;
  } else if (coupon.type === 'fixed') {
    const multiplier = coupon.applyPerSet && minQuantity > 0 ? Math.floor(eligibleQty / minQuantity) : 1;
    discountAmount = Math.min(Number(coupon.value || 0) * Math.max(1, multiplier), eligibleAmount);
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
  const hasPriorPaidOrder = coupon?.firstOrderOnly ? await customerHasPriorPaidOrder(keys) : false;

  return evaluateCouponAgainstCart({
    coupon,
    cartItems,
    subtotal,
    shippingCharge,
    customerKeys: keys,
    hasPriorPaidOrder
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
    .populate('applicableBrands', 'name isActive')
    .populate('applicableProducts', 'name isActive')
    .sort({ minOrderValue: 1, minQuantity: 1, value: -1 })
    .lean();

  const needsFirstOrderCheck = coupons.some((c) => Boolean(c.firstOrderOnly));
  const hasPriorPaidOrder = needsFirstOrderCheck ? await customerHasPriorPaidOrder(keys) : false;

  const results = [];
  for (const c of coupons) {
    if (c.usageLimit && c.usedCount >= c.usageLimit) continue;
    if (c.firstOrderOnly && hasPriorPaidOrder) continue;
    if (c.type === 'brand' && !(c.applicableBrands || []).some((b) => Boolean(b?._id && b?.isActive !== false))) continue;
    if (c.type === 'product' && !(c.applicableProducts || []).some((p) => Boolean(p?._id && p?.isActive !== false))) continue;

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
        customerKeys: keys,
        hasPriorPaidOrder
      });
      eligible = true;
      potentialDiscount = round2(evalRes.discountAmount + evalRes.shippingDiscount);
    } catch (err) {
      eligible = false;
      reason = err.message;
    }

    const brandNames = (c.applicableBrands || []).map((b) => b?.name).filter(Boolean);
    const productNames = (c.applicableProducts || []).map((p) => p?.name).filter(Boolean);
    const scopeNames = [...brandNames, ...productNames];

    const conditionTags = [];
    if (Number(c.minQuantity || 0) > 0) {
      conditionTags.push(c.applyPerSet ? `Every ${c.minQuantity} items` : `Buy ${c.minQuantity}+ items`);
    }
    if (Number(c.minOrderValue || 0) > 0) {
      conditionTags.push(`Min ₹${c.minOrderValue}`);
    }
    if (c.firstOrderOnly) {
      conditionTags.push('First order');
    }
    if (c.applicableGenders?.length) {
      conditionTags.push(c.applicableGenders.map((g) => g.charAt(0).toUpperCase() + g.slice(1)).join(' / '));
    }

    const activeBrandIds = (c.applicableBrands || [])
      .filter((b) => Boolean(b && b?.isActive !== false))
      .map((b) => String(b._id || b));
    const activeProductIds = (c.applicableProducts || [])
      .filter((p) => Boolean(p && p?.isActive !== false))
      .map((p) => String(p._id || p));
    const activeGenders = (c.applicableGenders || []).map((g) => String(g).toLowerCase()).filter(Boolean);

    results.push({
      _id: c._id,
      code: c.code,
      description: c.description,
      type: c.type,
      value: c.value,
      maxDiscount: c.maxDiscount,
      minOrderValue: c.minOrderValue || 0,
      minQuantity: c.minQuantity || 0,
      applyPerSet: Boolean(c.applyPerSet),
      firstOrderOnly: Boolean(c.firstOrderOnly),
      applicableGenders: activeGenders,
      applicableBrandIds: activeBrandIds,
      applicableProductIds: activeProductIds,
      conditionSummary: conditionTags.join(' • '),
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
