import type { AvailableCoupon, CartItem, CartState } from '@/types';

export interface CouponRuleLike {
  code: string;
  type: string;
  value: number;
  maxDiscount?: number | null;
  minOrderValue?: number;
  minQuantity?: number;
  applyPerSet?: boolean;
  firstOrderOnly?: boolean;
  applicableGenders?: string[];
  applicableBrandIds?: string[];
  applicableProductIds?: string[];
  description?: string;
}

const round2 = (n: number) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export function evaluateCouponRuleClient(
  rule: CouponRuleLike | null | undefined,
  cartItems: CartItem[],
  subtotal: number,
  shippingCharge: number
): {
  eligible: boolean;
  discountAmount: number;
  shippingDiscount: number;
  reason?: string;
} {
  if (!rule || !cartItems.length) {
    return { eligible: false, discountAmount: 0, shippingDiscount: 0 };
  }

  const minOrder = Number(rule.minOrderValue || 0);
  if (subtotal < minOrder) {
    const shortfall = round2(minOrder - subtotal);
    return {
      eligible: false,
      discountAmount: 0,
      shippingDiscount: 0,
      reason: `Minimum order value of ₹${minOrder} required for ${rule.code} (add ₹${shortfall} more)`
    };
  }

  const brandIds = (rule.applicableBrandIds || []).map(String).filter(Boolean);
  const productIds = (rule.applicableProductIds || []).map(String).filter(Boolean);
  const genders = (rule.applicableGenders || []).map((g) => String(g).toLowerCase()).filter(Boolean);

  const brandSet = brandIds.length ? new Set(brandIds) : null;
  const prodSet = productIds.length ? new Set(productIds) : null;
  const genderSet = genders.length ? new Set(genders) : null;

  const eligibleItems = cartItems.filter((item) => {
    if (brandSet) {
      const itemBrandId = String(item.product?.brand?._id || item.product?.brand || '');
      if (!brandSet.has(itemBrandId)) return false;
    }
    if (prodSet) {
      const prodId = String(item.product?._id || '');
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
    return {
      eligible: false,
      discountAmount: 0,
      shippingDiscount: 0,
      reason: 'This offer is only valid on selected brands'
    };
  }
  if (prodSet && eligibleAmount <= 0) {
    return {
      eligible: false,
      discountAmount: 0,
      shippingDiscount: 0,
      reason: 'This offer is only valid on selected perfumes'
    };
  }
  if (genderSet && eligibleAmount <= 0) {
    return {
      eligible: false,
      discountAmount: 0,
      shippingDiscount: 0,
      reason: `This offer is only valid on ${genders.join(' / ')} fragrances`
    };
  }

  const minQuantity = Math.max(0, Math.floor(Number(rule.minQuantity || 0)));
  if (minQuantity > 0 && eligibleQty < minQuantity) {
    const needed = minQuantity - eligibleQty;
    const scopeText = prodSet || brandSet || genderSet ? 'qualifying ' : '';
    return {
      eligible: false,
      discountAmount: 0,
      shippingDiscount: 0,
      reason: `Add ${needed} more ${scopeText}perfume${needed > 1 ? 's' : ''} to unlock ${rule.code} (minimum ${minQuantity} required)`
    };
  }

  let discountAmount = 0;
  let shippingDiscount = 0;

  if (rule.type === 'free_shipping') {
    shippingDiscount = shippingCharge;
  } else if (rule.type === 'fixed') {
    const multiplier = rule.applyPerSet && minQuantity > 0 ? Math.floor(eligibleQty / minQuantity) : 1;
    discountAmount = Math.min(Number(rule.value || 0) * Math.max(1, multiplier), eligibleAmount);
  } else {
    discountAmount = (eligibleAmount * Number(rule.value || 0)) / 100;
    if (rule.maxDiscount && Number(rule.maxDiscount) > 0) {
      discountAmount = Math.min(discountAmount, Number(rule.maxDiscount));
    }
    discountAmount = Math.min(discountAmount, eligibleAmount);
  }

  return {
    eligible: true,
    discountAmount: round2(discountAmount),
    shippingDiscount: round2(shippingDiscount)
  };
}

export function recomputeCartOptimistic(prev: CartState, nextItems: CartItem[]): CartState {
  const nextSubtotal = round2(nextItems.reduce((sum, i) => sum + Number(i.lineTotal || 0), 0));
  if (!nextItems.length) {
    return {
      ...prev,
      items: [],
      couponCode: '',
      appliedCoupon: null,
      couponError: '',
      availableCoupons: [],
      subtotal: 0,
      discountAmount: 0,
      shippingDiscount: 0,
      shippingCharge: 0,
      taxAmount: 0,
      totalAmount: 0,
      totalWeightGrams: 0
    };
  }

  const baseShipping = round2(Number(prev.shippingCharge || 0) + Number(prev.shippingDiscount || 0));

  let nextAppliedCoupon = prev.appliedCoupon || null;
  let nextCouponCode = prev.couponCode || '';
  let nextDiscountAmount = 0;
  let nextShippingDiscount = 0;

  if (nextAppliedCoupon) {
    const evalApplied = evaluateCouponRuleClient(nextAppliedCoupon, nextItems, nextSubtotal, baseShipping);
    if (evalApplied.eligible) {
      nextDiscountAmount = evalApplied.discountAmount;
      nextShippingDiscount = evalApplied.shippingDiscount;
    } else {
      nextAppliedCoupon = null;
      nextCouponCode = '';
    }
  }

  const nextShippingCharge = Math.max(0, round2(baseShipping - nextShippingDiscount));

  const nextAvailableCoupons: AvailableCoupon[] | undefined = Array.isArray(prev.availableCoupons)
    ? prev.availableCoupons
        .map((offer) => {
          const evalOffer = evaluateCouponRuleClient(offer, nextItems, nextSubtotal, baseShipping);
          return {
            ...offer,
            eligible: evalOffer.eligible,
            potentialDiscount: round2(evalOffer.discountAmount + evalOffer.shippingDiscount),
            reason: evalOffer.eligible ? '' : evalOffer.reason || offer.description
          };
        })
        .sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.potentialDiscount - a.potentialDiscount)
    : undefined;

  const netSubtotal = Math.max(0, round2(nextSubtotal - nextDiscountAmount));
  const rate = prev.gstEnabled ? Number(prev.taxRate || 0) : 0;
  let taxAmount = prev.taxAmount || 0;
  let totalAmount = round2(netSubtotal + nextShippingCharge);
  if (prev.gstEnabled && rate > 0) {
    if (prev.taxInclusive === false) {
      taxAmount = round2((netSubtotal + nextShippingCharge) * (rate / 100));
      totalAmount = round2(netSubtotal + nextShippingCharge + taxAmount);
    } else {
      taxAmount = round2((totalAmount * rate) / (100 + rate));
    }
  } else {
    taxAmount = 0;
  }

  return {
    ...prev,
    items: nextItems,
    couponCode: nextCouponCode,
    appliedCoupon: nextAppliedCoupon,
    availableCoupons: nextAvailableCoupons,
    subtotal: nextSubtotal,
    discountAmount: nextDiscountAmount,
    shippingDiscount: nextShippingDiscount,
    shippingCharge: nextShippingCharge,
    taxAmount,
    totalAmount
  };
}
