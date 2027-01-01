import crypto from 'node:crypto';
import {
  Cart,
  Customer,
  Inventory,
  Order,
  OrderItem,
  Payment,
  Product,
  ProductVariant,
  Setting,
  TaxSetting
} from '../models/index.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { recordCouponRedemption, validateAndCalculateCoupon } from '../services/couponService.js';
import { calculateShippingCharge } from '../services/shippingRuleService.js';
import {
  captureRazorpayPayment,
  createRazorpayOrder,
  fetchRazorpayOrderPayments,
  fetchRazorpayPayment,
  verifyRazorpayPaymentSignature
} from '../services/razorpayService.js';

async function shouldAutoCapturePayment() {
  try {
    const setting = await Setting.findOne({ key: 'payment' }).select('value.autoCapture').lean();
    return setting?.value?.autoCapture !== false;
  } catch {
    return true;
  }
}
import { deductStockForOrder } from '../services/inventoryService.js';
import { sendOrderConfirmationEmail } from '../services/emailService.js';
import { notifyOrderConfirmedWhatsApp } from '../services/whatsappService.js';
import { calculateGstBreakdown, getActiveTaxSetting, round2 } from '../services/taxService.js';
import { emitAdminNotification } from '../services/adminNotificationService.js';

async function computeCheckoutPricing({ items, couponCode, state, pincode, customerKey, customerKeys = [] }) {
  const resolvedItems = [];
  let subtotal = 0;
  let totalPurchaseCost = 0;
  let totalWeightGrams = 0;

  const variantIds = [...new Set(items.map((e) => String(e.variantId)).filter(Boolean))];
  const [variantsList, inventoriesList] = await Promise.all([
    ProductVariant.find({ _id: { $in: variantIds } })
      .populate({
        path: 'product',
        populate: { path: 'brand', select: 'name slug' }
      })
      .lean(),
    Inventory.find({ variant: { $in: variantIds } }).select('variant quantityOnHand').lean()
  ]);

  const variantMap = new Map(variantsList.map((v) => [String(v._id), v]));
  const inventoryMap = new Map(inventoriesList.map((inv) => [String(inv.variant), inv.quantityOnHand]));

  for (const entry of items) {
    const variant = variantMap.get(String(entry.variantId));

    if (!variant || !variant.isActive || !variant.product || !variant.product.isActive) {
      throw new AppError('One or more perfume variants are no longer available', 404, 'VARIANT_UNAVAILABLE');
    }

    const availableStock = inventoryMap.get(String(variant._id)) ?? variant.stockQuantity ?? 0;
    if (availableStock < entry.quantity) {
      throw new AppError(
        `Insufficient stock for ${variant.product.name} (${variant.sizeLabel}). Available: ${availableStock}`,
        409,
        'INSUFFICIENT_STOCK'
      );
    }

    const lineTotal = Number((variant.sellingPrice * entry.quantity).toFixed(2));
    const linePurchaseCost = Number((variant.purchasePrice * entry.quantity).toFixed(2));
    subtotal += lineTotal;
    totalPurchaseCost += linePurchaseCost;
    totalWeightGrams += (variant.weightGrams || 250) * entry.quantity;

    resolvedItems.push({
      product: variant.product,
      variant,
      quantity: entry.quantity,
      lineTotal,
      linePurchaseCost
    });
  }

  const baseShipping = await calculateShippingCharge({ subtotal, totalWeightGrams, state, pincode });
  let coupon = null;
  let discountAmount = 0;
  let shippingDiscount = 0;

  if (couponCode) {
    const couponRes = await validateAndCalculateCoupon({
      code: couponCode,
      cartItems: resolvedItems,
      subtotal,
      shippingCharge: baseShipping,
      customerKey,
      customerKeys
    });
    coupon = couponRes.coupon;
    discountAmount = couponRes.discountAmount;
    shippingDiscount = couponRes.shippingDiscount;
  }

  const shippingCharge = Math.max(0, round2(baseShipping - shippingDiscount));
  const taxSetting = await getActiveTaxSetting();
  const gst = calculateGstBreakdown({
    subtotal,
    discountAmount,
    shippingCharge,
    customerState: state,
    taxSetting
  });

  return {
    resolvedItems,
    coupon,
    subtotal: round2(subtotal),
    discountAmount: round2(discountAmount),
    shippingCharge,
    gstEnabled: gst.gstEnabled,
    taxRate: gst.taxRate,
    taxInclusive: gst.taxInclusive,
    taxAmount: gst.taxAmount,
    cgstAmount: gst.cgstAmount,
    sgstAmount: gst.sgstAmount,
    igstAmount: gst.igstAmount,
    totalAmount: gst.totalAmount,
    totalPurchaseCost: round2(totalPurchaseCost),
    totalWeightGrams
  };
}

export async function generateOrderNumber() {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    const code = String(crypto.randomInt(100000, 1000000));
    const candidate = `AST-${code}`;
    const exists = await Order.exists({ orderNumber: candidate });
    if (!exists) return candidate;
  }
  return `AST-${crypto.randomInt(1000000, 10000000)}`;
}

/**
 * Finalizes a paid order exactly once (idempotent via atomic inventoryDeducted lock).
 * Used by both frontend signature verification AND Razorpay webhooks.
 */
export async function finalizePaidOrder(orderId, paymentData = {}, performedBy = null) {
  // Atomic check-and-set to ensure inventory deduction and confirmation happen ONCE
  const lockedOrder = await Order.findOneAndUpdate(
    { _id: orderId, inventoryDeducted: false },
    { $set: { inventoryDeducted: true } },
    { new: false }
  );

  const order = await Order.findById(orderId);
  if (!order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');

  if (!lockedOrder) {
    // Already finalized previously — idempotent return
    return { order, alreadyProcessed: true };
  }

  const orderItems = await OrderItem.find({ order: order._id });

  try {
    await deductStockForOrder(order, orderItems, performedBy);
  } catch (stockErr) {
    logger.error('Stock deduction failed after payment capture; flagging for refund review', {
      orderNumber: order.orderNumber,
      error: stockErr.message
    });
    order.paymentStatus = 'paid';
    order.orderStatus = 'Refund Requested';
    order.razorpayPaymentId = paymentData.razorpayPaymentId || order.razorpayPaymentId;
    order.statusHistory.push({
      status: 'Refund Requested',
      note: `Stock exhausted during payment capture (${stockErr.message}). Admin review required.`,
      timestamp: new Date()
    });
    await order.save();
    return { order, stockConflict: true };
  }

  order.paymentStatus = 'paid';
  order.orderStatus = 'Confirmed';
  order.razorpayPaymentId = paymentData.razorpayPaymentId || order.razorpayPaymentId;
  order.estimatedPaymentFee = paymentData.gatewayFee ?? Number((order.totalAmount * 0.0236).toFixed(2));
  order.statusHistory.push({
    status: 'Confirmed',
    note: 'Payment verified and inventory allocated',
    timestamp: new Date()
  });
  await order.save();

  // Increment product totalSold
  for (const item of orderItems) {
    await Product.findByIdAndUpdate(item.product, { $inc: { totalSold: item.quantity } });
  }

  // Record coupon usage
  if (order.coupon) {
    await recordCouponRedemption({
      couponId: order.coupon,
      customerKeys: [order.user, order.customerEmail],
      discountAmount: order.discountAmount,
      orderTotal: order.totalAmount
    });
  }

  // Update Customer LTV
  await Customer.findOneAndUpdate(
    { email: order.customerEmail },
    {
      $setOnInsert: {
        user: order.user || undefined,
        name: order.shippingAddress.fullName,
        email: order.customerEmail,
        phone: order.customerPhone,
        isGuest: order.isGuest
      },
      $inc: { totalOrders: 1, totalSpent: order.totalAmount },
      $set: { lastOrderAt: new Date() }
    },
    { upsert: true }
  );

  // Clear customer & guest session carts
  const cartSession = paymentData.cartSessionId || order.cartSessionId;
  if (order.user) {
    await Cart.findOneAndUpdate({ user: order.user }, { $set: { items: [], couponCode: '' } });
  }
  if (cartSession) {
    await Cart.findOneAndUpdate({ sessionId: cartSession }, { $set: { items: [], couponCode: '' } });
  }

  // Queue confirmation email (outbox pattern — never blocks webhooks/payment verification on SMTP I/O)
  await Promise.allSettled([
    sendOrderConfirmationEmail(order, orderItems, { awaitDelivery: false }),
    notifyOrderConfirmedWhatsApp(order),
    emitAdminNotification({
      category: 'payment',
      title: `Payment Confirmed: ${order.orderNumber}`,
      message: `₹${order.totalAmount} captured from ${order.shippingAddress?.fullName || order.customerEmail}.`,
      link: '/astar-portal/orders',
      metadata: { orderId: String(order._id), orderNumber: order.orderNumber, amount: order.totalAmount }
    })
  ]);

  return { order, alreadyProcessed: false };
}

export const getCheckoutQuote = asyncHandler(async (req, res) => {
  const { items, couponCode, state, pincode } = req.body;
  const pricing = await computeCheckoutPricing({
    items,
    couponCode,
    state,
    pincode,
    customerKeys: [req.user?._id, req.user?.email].filter(Boolean)
  });

  res.json({
    success: true,
    data: {
      subtotal: pricing.subtotal,
      discountAmount: pricing.discountAmount,
      shippingCharge: pricing.shippingCharge,
      gstEnabled: pricing.gstEnabled,
      taxRate: pricing.taxRate,
      taxInclusive: pricing.taxInclusive,
      taxAmount: pricing.taxAmount,
      cgstAmount: pricing.cgstAmount,
      sgstAmount: pricing.sgstAmount,
      igstAmount: pricing.igstAmount,
      totalAmount: pricing.totalAmount,
      totalWeightGrams: pricing.totalWeightGrams,
      couponCode: pricing.coupon?.code || '',
      items: pricing.resolvedItems.map((i) => ({
        productId: i.product._id,
        name: i.product.name,
        brandName: i.product.brand?.name || '',
        variantId: i.variant._id,
        sizeLabel: i.variant.sizeLabel,
        sku: i.variant.sku,
        unitSellingPrice: i.variant.sellingPrice,
        quantity: i.quantity,
        lineTotal: i.lineTotal
      }))
    }
  });
});

export const createCheckoutOrder = asyncHandler(async (req, res) => {
  const { items, shippingAddress, couponCode, noReturnAcknowledged, idempotencyKey } = req.body;
  if (!noReturnAcknowledged) {
    throw new AppError('No-Return Policy acknowledgment is required', 400, 'POLICY_ACK_REQUIRED');
  }

  if (idempotencyKey) {
    const existingOrder = await Order.findOne({ idempotencyKey }).populate('items');
    if (existingOrder) {
      if (existingOrder.user && (!req.user || String(existingOrder.user) !== String(req.user._id))) {
        throw new AppError('Idempotency key belongs to another customer order', 403, 'FORBIDDEN');
      }
      if (!existingOrder.user && req.user) {
        throw new AppError('Idempotency key belongs to another checkout session', 403, 'FORBIDDEN');
      }
      return res.json({
        success: true,
        data: {
          order: existingOrder,
          razorpayOrder: {
            id: existingOrder.razorpayOrderId,
            amount: Math.round(existingOrder.totalAmount * 100),
            currency: 'INR',
            keyId: env.RAZORPAY_KEY_ID,
            mode: env.RAZORPAY_MODE
          }
        }
      });
    }
  }

  const customerEmail = shippingAddress.email.toLowerCase();
  const pricing = await computeCheckoutPricing({
    items,
    couponCode,
    state: shippingAddress.state,
    pincode: shippingAddress.pincode,
    customerKeys: [req.user?._id, req.user?.email, customerEmail].filter(Boolean)
  });

  if (pricing.totalAmount <= 0) {
    throw new AppError('Order total must be greater than ₹0', 400, 'INVALID_ORDER_TOTAL');
  }

  const orderNumber = await generateOrderNumber();

  // Create Razorpay order on backend (strictly requires configured Razorpay credentials)
  const rzpOrder = await createRazorpayOrder({
    amountInr: pricing.totalAmount,
    receipt: orderNumber,
    notes: {
      orderNumber,
      customerEmail,
      customerPhone: shippingAddress.phone
    }
  });

  const order = await Order.create({
    orderNumber,
    user: req.user?._id || null,
    cartSessionId: String(req.headers['x-cart-session'] || req.cookies?.astar_cart_session || ''),
    customerEmail,
    customerPhone: shippingAddress.phone,
    isGuest: !req.user,
    shippingAddress,
    billingAddress: shippingAddress,
    subtotal: pricing.subtotal,
    discountAmount: pricing.discountAmount,
    couponCode: pricing.coupon?.code || '',
    coupon: pricing.coupon?._id || null,
    shippingCharge: pricing.shippingCharge,
    gstEnabled: pricing.gstEnabled,
    taxRate: pricing.taxRate,
    taxInclusive: pricing.taxInclusive,
    taxAmount: pricing.taxAmount,
    cgstAmount: pricing.cgstAmount,
    sgstAmount: pricing.sgstAmount,
    igstAmount: pricing.igstAmount,
    totalAmount: pricing.totalAmount,
    totalPurchaseCost: pricing.totalPurchaseCost,
    paymentMethod: 'razorpay',
    paymentStatus: 'pending',
    orderStatus: 'Pending Payment',
    noReturnAcknowledged: true,
    noReturnAcknowledgedAt: new Date(),
    razorpayOrderId: rzpOrder.id,
    idempotencyKey: idempotencyKey || undefined,
    statusHistory: [
      {
        status: 'Pending Payment',
        note: 'Order initiated; awaiting Razorpay payment confirmation',
        timestamp: new Date()
      }
    ]
  });

  const orderItems = await OrderItem.insertMany(
    pricing.resolvedItems.map((entry) => ({
      order: order._id,
      product: entry.product._id,
      variant: entry.variant._id,
      brand: entry.product.brand?._id || entry.product.brand,
      productName: entry.product.name,
      brandName: entry.product.brand?.name || 'Astar Partner',
      sizeLabel: entry.variant.sizeLabel,
      sku: entry.variant.sku,
      image: entry.variant.images?.[0]?.url || entry.product.images?.[0]?.url || '',
      quantity: entry.quantity,
      unitMrp: entry.variant.mrp,
      unitSellingPrice: entry.variant.sellingPrice,
      unitPurchaseCost: entry.variant.purchasePrice, // Snapshot COGS
      lineTotal: entry.lineTotal,
      linePurchaseCost: entry.linePurchaseCost
    }))
  );

  order.items = orderItems.map((i) => i._id);
  await order.save();

  await Payment.create({
    order: order._id,
    orderNumber: order.orderNumber,
    mode: env.RAZORPAY_MODE,
    razorpayOrderId: rzpOrder.id,
    amount: order.totalAmount,
    amountPaise: rzpOrder.amount,
    currency: 'INR',
    email: customerEmail,
    contact: shippingAddress.phone,
    status: 'created'
  });

  await emitAdminNotification({
    category: 'order',
    title: `New Order Received: ${order.orderNumber}`,
    message: `${shippingAddress.fullName} placed an order of ₹${order.totalAmount} (${orderItems.length} item${orderItems.length === 1 ? '' : 's'}).`,
    link: '/astar-portal/orders',
    metadata: { orderId: String(order._id), orderNumber: order.orderNumber, amount: order.totalAmount }
  });

  res.status(201).json({
    success: true,
    data: {
      order,
      razorpayOrder: {
        id: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        keyId: env.RAZORPAY_KEY_ID,
        mode: env.RAZORPAY_MODE
      }
    }
  });
});

export const verifyPayment = asyncHandler(async (req, res) => {
  const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;

  const order = await Order.findById(orderId);
  if (!order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  if (order.razorpayOrderId !== razorpayOrderId) {
    throw new AppError('Razorpay order ID mismatch', 400, 'ORDER_MISMATCH');
  }

  const isValid = verifyRazorpayPaymentSignature({
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature
  });

  if (!isValid) {
    await Payment.findOneAndUpdate(
      { razorpayOrderId },
      { status: 'failed', failureReason: 'Invalid Razorpay signature' }
    );
    order.paymentStatus = 'failed';
    order.orderStatus = 'Failed';
    order.statusHistory.push({
      status: 'Failed',
      note: 'Razorpay signature verification failed',
      timestamp: new Date()
    });
    await order.save();
    throw new AppError('Payment signature verification failed', 400, 'INVALID_PAYMENT_SIGNATURE');
  }

  let gatewayDetails = {};
  try {
    const rzpPayment = await fetchRazorpayPayment(razorpayPaymentId);
    if (rzpPayment && typeof rzpPayment === 'object') {
      const expectedPaise = Math.round(order.totalAmount * 100);
      if (rzpPayment.order_id && rzpPayment.order_id !== order.razorpayOrderId) {
        throw new AppError('Gateway payment does not match Razorpay order', 400, 'ORDER_MISMATCH');
      }
      if (rzpPayment.amount !== undefined && Number(rzpPayment.amount) !== expectedPaise) {
        throw new AppError('Paid amount mismatch with server order total', 400, 'AMOUNT_MISMATCH');
      }
      if (rzpPayment.currency && rzpPayment.currency !== 'INR') {
        throw new AppError('Unsupported payment currency', 400, 'CURRENCY_MISMATCH');
      }
      if (rzpPayment.status && !['captured', 'authorized'].includes(rzpPayment.status)) {
        if (rzpPayment.status === 'failed') {
          const gatewayFailReason =
            rzpPayment.error_description || rzpPayment.error_reason || 'Payment failed at gateway';
          await Payment.findOneAndUpdate(
            { razorpayOrderId },
            { razorpayPaymentId, status: 'failed', failureReason: gatewayFailReason }
          );
          if (order.paymentStatus !== 'paid') {
            order.paymentStatus = 'failed';
            order.orderStatus = 'Failed';
            order.razorpayPaymentId = razorpayPaymentId;
            order.statusHistory.push({
              status: 'Failed',
              note: gatewayFailReason,
              timestamp: new Date()
            });
            await order.save();
          }
        }
        throw new AppError(`Payment status is "${rzpPayment.status}"`, 400, 'PAYMENT_NOT_CAPTURED');
      }
      let effectivePayment = rzpPayment;
      if (rzpPayment.status === 'authorized' && (await shouldAutoCapturePayment())) {
        try {
          const captured = await captureRazorpayPayment({
            paymentId: razorpayPaymentId,
            amountPaise: expectedPaise,
            currency: rzpPayment.currency || 'INR'
          });
          if (captured && typeof captured === 'object') {
            effectivePayment = captured;
          }
        } catch (captureErr) {
          logger.warn('Auto-capture of authorized Razorpay payment failed; keeping authorized payment verified', {
            orderNumber: order.orderNumber,
            razorpayPaymentId,
            error: captureErr?.message
          });
        }
      }
      gatewayDetails = {
        method: effectivePayment.method || '',
        bank: effectivePayment.bank || '',
        wallet: effectivePayment.wallet || '',
        vpa: effectivePayment.vpa || '',
        gatewayFee: effectivePayment.fee ? Number((effectivePayment.fee / 100).toFixed(2)) : 0,
        gatewayTax: effectivePayment.tax ? Number((effectivePayment.tax / 100).toFixed(2)) : 0
      };
    }
  } catch (gatewayErr) {
    if (gatewayErr instanceof AppError && ['ORDER_MISMATCH', 'AMOUNT_MISMATCH', 'CURRENCY_MISMATCH', 'PAYMENT_NOT_CAPTURED'].includes(gatewayErr.code)) {
      throw gatewayErr;
    }
    // Non-fatal if Razorpay fetch API is unreachable (e.g. offline test mode); HMAC signature already verified
  }

  await Payment.findOneAndUpdate(
    { razorpayOrderId },
    {
      razorpayPaymentId,
      razorpaySignature,
      status: 'captured',
      failureReason: '',
      reconciled: true,
      reconciledAt: new Date(),
      ...gatewayDetails
    }
  );

  const requestCartSession = String(req.headers['x-cart-session'] || req.cookies?.astar_cart_session || '');
  const result = await finalizePaidOrder(
    order._id,
    { razorpayPaymentId, gatewayFee: gatewayDetails.gatewayFee, cartSessionId: requestCartSession },
    req.user?._id || null
  );

  if (result.alreadyProcessed && requestCartSession) {
    await Cart.findOneAndUpdate({ sessionId: requestCartSession }, { $set: { items: [], couponCode: '' } });
  }

  res.json({
    success: true,
    data: {
      order: result.order,
      alreadyProcessed: Boolean(result.alreadyProcessed),
      stockConflict: Boolean(result.stockConflict)
    }
  });
});

export const recordPaymentFailure = asyncHandler(async (req, res) => {
  const { orderId, razorpayOrderId, razorpayPaymentId, reason, code } = req.body;

  const order = await Order.findById(orderId);
  if (!order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  if (order.razorpayOrderId !== razorpayOrderId) {
    throw new AppError('Razorpay order ID mismatch', 400, 'ORDER_MISMATCH');
  }

  // Never downgrade an already paid/confirmed order
  if (order.paymentStatus === 'paid') {
    return res.json({
      success: true,
      data: { order, ignoredAlreadyPaid: true }
    });
  }

  // If a Razorpay payment ID is provided, check gateway status to avoid marking a captured payment as failed
  if (razorpayPaymentId) {
    try {
      const rzpPayment = await fetchRazorpayPayment(razorpayPaymentId);
      if (rzpPayment?.status === 'captured') {
        return res.json({
          success: true,
          data: { order, ignoredCaptured: true }
        });
      }
    } catch {
      // Non-fatal in test/restricted mode
    }
  }

  const failureNote = code ? `${reason || 'Payment failed'} (${code})` : reason || 'Payment failed at Razorpay gateway';

  await Payment.findOneAndUpdate(
    { razorpayOrderId },
    {
      ...(razorpayPaymentId ? { razorpayPaymentId } : {}),
      status: 'failed',
      failureReason: failureNote
    }
  );

  if (order.orderStatus !== 'Failed' || order.paymentStatus !== 'failed') {
    order.paymentStatus = 'failed';
    order.orderStatus = 'Failed';
    if (razorpayPaymentId) order.razorpayPaymentId = razorpayPaymentId;
    order.statusHistory.push({
      status: 'Failed',
      note: failureNote,
      timestamp: new Date()
    });
    await order.save();
    await emitAdminNotification({
      category: 'payment',
      title: `Payment Failed: ${order.orderNumber}`,
      message: `${order.customerEmail} — ${failureNote}`,
      link: '/astar-portal/orders',
      metadata: { orderId: String(order._id), orderNumber: order.orderNumber, amount: order.totalAmount }
    });
  }

  res.json({
    success: true,
    data: { order }
  });
});

export const PAYMENT_RETRY_WINDOW_MS = 5 * 60 * 1000;

/**
 * Reconciles an expired Pending Payment order once the 5-minute window lapses.
 * Never marks an order Failed if a captured Razorpay payment already exists for it;
 * otherwise marks unpaid/unsuccessful orders as Failed automatically.
 */
export async function reconcileExpiredOrderIfNeeded(orderOrId, { checkGateway = true } = {}) {
  const isOrderDoc = Boolean(orderOrId && typeof orderOrId === 'object' && 'orderStatus' in orderOrId);
  const order = isOrderDoc ? orderOrId : await Order.findById(orderOrId);

  if (!order) return { status: 'missing', recovered: false, expired: false };
  if (order.paymentStatus === 'paid') {
    return { status: 'paid', order, recovered: false, expired: false };
  }
  if (order.orderStatus !== 'Pending Payment' || order.paymentStatus !== 'pending') {
    return { status: 'settled', order, recovered: false, expired: false };
  }

  const placedAtMs = new Date(order.placedAt || order.createdAt).getTime();
  if (Date.now() - placedAtMs <= PAYMENT_RETRY_WINDOW_MS) {
    return { status: 'active', order, recovered: false, expired: false };
  }

  // 1. Check local Payment table first in case capture was recorded
  const localCaptured = await Payment.findOne({ order: order._id, status: 'captured' }).lean();
  if (localCaptured) {
    const finalized = await finalizePaidOrder(order._id, {
      razorpayPaymentId: localCaptured.razorpayPaymentId || order.razorpayPaymentId,
      gatewayFee: localCaptured.gatewayFee
    });
    return { status: 'recovered', order: finalized.order, recovered: true, expired: false };
  }

  // 2. Check Razorpay gateway directly so paid orders are recovered instead of wrongly failed
  let latestGatewayFailureNote = '';
  if (checkGateway && order.razorpayOrderId) {
    try {
      const rzpPayments = await fetchRazorpayOrderPayments(order.razorpayOrderId);
      const expectedPaise = Math.round(Number(order.totalAmount || 0) * 100);
      const capturedPayment = rzpPayments.find(
        (p) =>
          p?.status === 'captured' &&
          (!p.currency || p.currency === 'INR') &&
          (p.amount === undefined || Number(p.amount) === expectedPaise)
      );

      if (capturedPayment) {
        const gatewayFee = capturedPayment.fee ? Number((capturedPayment.fee / 100).toFixed(2)) : 0;
        const gatewayTax = capturedPayment.tax ? Number((capturedPayment.tax / 100).toFixed(2)) : 0;
        await Payment.findOneAndUpdate(
          { razorpayOrderId: order.razorpayOrderId },
          {
            razorpayPaymentId: capturedPayment.id,
            method: capturedPayment.method || '',
            bank: capturedPayment.bank || '',
            wallet: capturedPayment.wallet || '',
            vpa: capturedPayment.vpa || '',
            gatewayFee,
            gatewayTax,
            status: 'captured',
            failureReason: '',
            reconciled: true,
            reconciledAt: new Date()
          }
        );
        const finalized = await finalizePaidOrder(order._id, {
          razorpayPaymentId: capturedPayment.id,
          gatewayFee
        });
        return { status: 'recovered', order: finalized.order, recovered: true, expired: false };
      }

      const failedAttempt = rzpPayments.find((p) => p?.status === 'failed');
      if (failedAttempt) {
        latestGatewayFailureNote =
          failedAttempt.error_description || failedAttempt.error_reason || 'Payment did not succeed';
      }
    } catch {
      // Non-fatal in test/offline scenarios — fall back to timeout failure once 5 min has elapsed
    }
  }

  const failureNote =
    latestGatewayFailureNote || 'Payment not received within 5 minutes';

  const updatedOrder = await Order.findOneAndUpdate(
    { _id: order._id, paymentStatus: 'pending', orderStatus: 'Pending Payment' },
    {
      $set: {
        paymentStatus: 'failed',
        orderStatus: 'Failed'
      },
      $push: {
        statusHistory: {
          status: 'Failed',
          note: failureNote,
          timestamp: new Date()
        }
      }
    },
    { returnDocument: 'after' }
  );

  await Payment.updateMany(
    { order: order._id, status: 'created' },
    {
      $set: {
        status: 'failed',
        failureReason: failureNote
      }
    }
  );

  return {
    status: 'expired',
    order: updatedOrder || order,
    recovered: false,
    expired: Boolean(updatedOrder)
  };
}

export async function reconcileExpiredPendingOrders({ checkGateway = true, limit = 50 } = {}) {
  const cutoff = new Date(Date.now() - PAYMENT_RETRY_WINDOW_MS);
  const candidates = await Order.find({
    paymentStatus: 'pending',
    orderStatus: 'Pending Payment',
    placedAt: { $lte: cutoff }
  })
    .limit(limit)
    .exec();

  let expiredCount = 0;
  let recoveredCount = 0;
  for (const ord of candidates) {
    const res = await reconcileExpiredOrderIfNeeded(ord, { checkGateway });
    if (res.expired) expiredCount += 1;
    if (res.recovered) recoveredCount += 1;
  }
  return { checked: candidates.length, expiredCount, recoveredCount };
}

export const retryCheckoutOrder = asyncHandler(async (req, res) => {
  const { orderId } = req.body;
  const order = await Order.findById(orderId).populate('items');
  if (!order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');

  if (order.user && (!req.user || String(order.user) !== String(req.user._id))) {
    throw new AppError('You do not have access to retry this order', 403, 'FORBIDDEN');
  }

  if (order.paymentStatus === 'paid') {
    throw new AppError('This order has already been paid and confirmed', 400, 'ORDER_ALREADY_PAID');
  }
  if (!['Pending Payment', 'Failed'].includes(order.orderStatus)) {
    throw new AppError(
      `Order ${order.orderNumber} (${order.orderStatus}) cannot be retried`,
      400,
      'ORDER_NOT_RETRYABLE'
    );
  }

  const placedAtMs = new Date(order.placedAt || order.createdAt).getTime();
  if (Date.now() - placedAtMs > PAYMENT_RETRY_WINDOW_MS) {
    const reconciled = await reconcileExpiredOrderIfNeeded(order);
    if (reconciled.recovered) {
      throw new AppError('This order has already been paid and confirmed', 400, 'ORDER_ALREADY_PAID');
    }
    throw new AppError(
      'Payment window (5 minutes) has expired for this order. Please place a new order from your bag.',
      400,
      'RETRY_WINDOW_EXPIRED'
    );
  }

  // Guard against double-charging when live UPI/card payment already captured/authorized on gateway
  if (order.razorpayOrderId) {
    try {
      const rzpPayments = await fetchRazorpayOrderPayments(order.razorpayOrderId);
      const expectedPaise = Math.round(Number(order.totalAmount || 0) * 100);
      const settledPayment = rzpPayments.find(
        (p) =>
          ['captured', 'authorized'].includes(p?.status) &&
          (!p.currency || p.currency === 'INR') &&
          (p.amount === undefined || Number(p.amount) === expectedPaise)
      );
      if (settledPayment) {
        let effectiveSettled = settledPayment;
        if (settledPayment.status === 'authorized' && (await shouldAutoCapturePayment())) {
          try {
            const captured = await captureRazorpayPayment({
              paymentId: settledPayment.id,
              amountPaise: expectedPaise,
              currency: settledPayment.currency || 'INR'
            });
            if (captured && typeof captured === 'object') effectiveSettled = captured;
          } catch {
            // non-fatal; authorized payment already exists on Razorpay
          }
        }
        const gatewayFee = effectiveSettled.fee ? Number((effectiveSettled.fee / 100).toFixed(2)) : 0;
        const gatewayTax = effectiveSettled.tax ? Number((effectiveSettled.tax / 100).toFixed(2)) : 0;
        await Payment.findOneAndUpdate(
          { razorpayOrderId: order.razorpayOrderId },
          {
            razorpayPaymentId: effectiveSettled.id,
            method: effectiveSettled.method || '',
            bank: effectiveSettled.bank || '',
            wallet: effectiveSettled.wallet || '',
            vpa: effectiveSettled.vpa || '',
            gatewayFee,
            gatewayTax,
            status: 'captured',
            failureReason: '',
            reconciled: true,
            reconciledAt: new Date()
          }
        );
        await finalizePaidOrder(order._id, {
          razorpayPaymentId: effectiveSettled.id,
          gatewayFee
        });
        throw new AppError('This order has already been paid and confirmed', 400, 'ORDER_ALREADY_PAID');
      }
    } catch (err) {
      if (err instanceof AppError && err.code === 'ORDER_ALREADY_PAID') throw err;
    }
  }

  // Re-verify live inventory before creating a fresh Razorpay payment attempt
  for (const item of order.items || []) {
    const inv = await Inventory.findOne({ variant: item.variant }).lean();
    if (!inv || inv.quantityOnHand < item.quantity) {
      throw new AppError(
        `${item.productName} (${item.sizeLabel}) no longer has ${item.quantity} unit(s) available`,
        409,
        'INSUFFICIENT_STOCK'
      );
    }
  }

  const rzpOrder = await createRazorpayOrder({
    amountInr: order.totalAmount,
    receipt: order.orderNumber,
    notes: {
      orderNumber: order.orderNumber,
      customerEmail: order.customerEmail,
      retryAttempt: 'true'
    }
  });

  order.razorpayOrderId = rzpOrder.id;
  order.paymentStatus = 'pending';
  order.orderStatus = 'Pending Payment';
  order.statusHistory.push({
    status: 'Pending Payment',
    note: 'Customer initiated payment retry',
    timestamp: new Date()
  });
  await order.save();

  await Payment.create({
    order: order._id,
    orderNumber: order.orderNumber,
    mode: env.RAZORPAY_MODE,
    razorpayOrderId: rzpOrder.id,
    amount: order.totalAmount,
    amountPaise: rzpOrder.amount,
    currency: 'INR',
    email: order.customerEmail,
    contact: order.customerPhone,
    status: 'created'
  });

  res.json({
    success: true,
    data: {
      order,
      razorpayOrder: {
        id: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        keyId: env.RAZORPAY_KEY_ID,
        mode: env.RAZORPAY_MODE
      }
    }
  });
});

export const reconcilePayment = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.paymentId);
  if (!payment) throw new AppError('Payment record not found', 404, 'PAYMENT_NOT_FOUND');
  if (!payment.razorpayPaymentId) {
    throw new AppError('No Razorpay payment ID linked yet', 400, 'NO_PAYMENT_ID');
  }

  let rzpPayment = await fetchRazorpayPayment(payment.razorpayPaymentId);
  if (rzpPayment.status === 'authorized' && (await shouldAutoCapturePayment())) {
    try {
      const captured = await captureRazorpayPayment({
        paymentId: payment.razorpayPaymentId,
        amountPaise: payment.amountPaise || Math.round(Number(payment.amount || 0) * 100),
        currency: rzpPayment.currency || 'INR'
      });
      if (captured && typeof captured === 'object') rzpPayment = captured;
    } catch {
      // non-fatal fallback to fetched status
    }
  }
  payment.method = rzpPayment.method || payment.method;
  payment.gatewayFee = rzpPayment.fee ? Number((rzpPayment.fee / 100).toFixed(2)) : payment.gatewayFee;
  payment.gatewayTax = rzpPayment.tax ? Number((rzpPayment.tax / 100).toFixed(2)) : payment.gatewayTax;
  payment.status = rzpPayment.status === 'captured' ? 'captured' : rzpPayment.status || payment.status;
  payment.reconciled = true;
  payment.reconciledAt = new Date();
  await payment.save();

  if (rzpPayment.status === 'captured') {
    await finalizePaidOrder(payment.order, {
      razorpayPaymentId: payment.razorpayPaymentId,
      gatewayFee: payment.gatewayFee
    });
  }

  res.json({ success: true, data: payment });
});

export const listPaymentsAdmin = asyncHandler(async (_req, res) => {
  const payments = await Payment.find()
    .populate('order', 'orderNumber orderStatus totalAmount customerEmail')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  res.json({ success: true, data: payments });
});

export const createLiveTestOrder = asyncHandler(async (req, res) => {
  const rawEmail = String(req.body?.email || req.user?.email || 'astarperfumes01@gmail.com')
    .trim()
    .toLowerCase();
  const rawPhone = String(req.body?.phone || '8200198926').replace(/\D/g, '').slice(-10) || '8200198926';
  const rawName = String(req.body?.fullName || req.user?.name || 'Astar Admin Test').trim();

  const amountInr = 10;
  const orderNumber = await generateOrderNumber();

  const rzpOrder = await createRazorpayOrder({
    amountInr,
    receipt: orderNumber,
    notes: {
      orderNumber,
      customerEmail: rawEmail,
      customerPhone: rawPhone,
      purpose: 'LIVE_10_INR_TEST'
    }
  });

  const shippingAddress = {
    fullName: rawName,
    phone: rawPhone,
    email: rawEmail,
    line1: String(req.body?.line1 || 'Astar Perfumes Studio, Surat').trim(),
    line2: '',
    landmark: '',
    city: String(req.body?.city || 'Surat').trim(),
    state: String(req.body?.state || 'Gujarat').trim(),
    pincode: String(req.body?.pincode || '395006').replace(/\D/g, '').slice(0, 6) || '395006',
    country: 'India'
  };

  const order = await Order.create({
    orderNumber,
    user: null,
    customerEmail: rawEmail,
    customerPhone: rawPhone,
    isGuest: true,
    shippingAddress,
    billingAddress: shippingAddress,
    subtotal: amountInr,
    discountAmount: 0,
    couponCode: '',
    coupon: null,
    shippingCharge: 0,
    gstEnabled: false,
    taxRate: 0,
    taxInclusive: true,
    taxAmount: 0,
    cgstAmount: 0,
    sgstAmount: 0,
    igstAmount: 0,
    totalAmount: amountInr,
    totalPurchaseCost: 0,
    paymentMethod: 'razorpay',
    paymentStatus: 'pending',
    orderStatus: 'Pending Payment',
    noReturnAcknowledged: true,
    noReturnAcknowledgedAt: new Date(),
    razorpayOrderId: rzpOrder.id,
    items: [],
    statusHistory: [
      {
        status: 'Pending Payment',
        note: 'Temporary Rs.10 Razorpay live test order initiated by admin',
        timestamp: new Date()
      }
    ]
  });

  await Payment.create({
    order: order._id,
    orderNumber: order.orderNumber,
    mode: env.RAZORPAY_MODE,
    razorpayOrderId: rzpOrder.id,
    amount: amountInr,
    amountPaise: rzpOrder.amount,
    currency: 'INR',
    email: rawEmail,
    contact: rawPhone,
    status: 'created'
  });

  res.status(201).json({
    success: true,
    data: {
      order,
      razorpayOrder: {
        id: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        keyId: env.RAZORPAY_KEY_ID,
        mode: env.RAZORPAY_MODE
      }
    }
  });
});
