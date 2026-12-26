import { ALLOWED_ORDER_TRANSITIONS, Order, OrderItem, Payment, Shipment } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildOrderInvoicePdfBuffer, buildOrderPackingSlipPdfBuffer } from '../services/invoiceService.js';
import { restoreStockForOrder } from '../services/inventoryService.js';
import { recordAuditLog } from '../services/auditService.js';
import { refundRazorpayPayment } from '../services/razorpayService.js';
import { cancelShiprocketOrder } from '../services/shiprocketService.js';
import { cancelShipmozoOrder, getShipmozoOrderLabel } from '../services/shipmozoService.js';
import { formatISTDateTime } from '../utils/dateIST.js';
import { emitAdminNotification } from '../services/adminNotificationService.js';
import { sendOrderStatusEmail, sendRefundConfirmationEmail } from '../services/emailService.js';
import {
  PAYMENT_RETRY_WINDOW_MS,
  reconcileExpiredOrderIfNeeded,
  reconcileExpiredPendingOrders
} from './checkoutController.js';

function sanitizeOrderForCustomer(order) {
  if (!order) return order;
  const {
    totalPurchaseCost,
    packagingCost,
    estimatedPaymentFee,
    shippingCostActual,
    internalNotes,
    cartSessionId,
    ...safeOrder
  } = order;
  return {
    ...safeOrder,
    items: (order.items || []).map((i) => {
      if (!i || typeof i !== 'object') return i;
      const { unitPurchaseCost, linePurchaseCost, sku, ...safeItem } = i;
      return safeItem;
    })
  };
}

export const listMyOrders = asyncHandler(async (req, res) => {
  let orders = await Order.find({ user: req.user._id })
    .populate('items')
    .sort({ createdAt: -1 })
    .lean();

  const expiredIds = orders
    .filter(
      (o) =>
        o.paymentStatus === 'pending' &&
        o.orderStatus === 'Pending Payment' &&
        Date.now() - new Date(o.placedAt || o.createdAt).getTime() > PAYMENT_RETRY_WINDOW_MS
    )
    .map((o) => o._id);

  if (expiredIds.length > 0) {
    await Promise.allSettled(expiredIds.map((id) => reconcileExpiredOrderIfNeeded(id)));
    orders = await Order.find({ user: req.user._id })
      .populate('items')
      .sort({ createdAt: -1 })
      .lean();
  }

  res.json({ success: true, data: orders.map(sanitizeOrderForCustomer) });
});

export const getOrderDetails = asyncHandler(async (req, res) => {
  let order = await Order.findById(req.params.id).populate('items').lean();
  if (!order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');

  const isAdmin = Boolean(req.admin);
  if (!isAdmin && (!req.user || String(order.user) !== String(req.user._id))) {
    throw new AppError('Access denied to this order', 403, 'FORBIDDEN');
  }

  if (
    order.paymentStatus === 'pending' &&
    order.orderStatus === 'Pending Payment' &&
    Date.now() - new Date(order.placedAt || order.createdAt).getTime() > PAYMENT_RETRY_WINDOW_MS
  ) {
    await reconcileExpiredOrderIfNeeded(order._id);
    order = await Order.findById(req.params.id).populate('items').lean();
  }

  const [payment, shipment] = await Promise.all([
    Payment.findOne({ order: order._id }).lean(),
    Shipment.findOne({ order: order._id }).lean()
  ]);

  res.json({
    success: true,
    data: {
      order: isAdmin ? order : sanitizeOrderForCustomer(order),
      payment: isAdmin ? payment : payment ? { status: payment.status, method: payment.method, amount: payment.amount } : null,
      shipment
    }
  });
});

export const trackOrderPublic = asyncHandler(async (req, res) => {
  const { orderNumber, contact } = req.query;
  if (!orderNumber || !contact) {
    throw new AppError('Order number and email or phone are required', 400, 'TRACKING_PARAMS_REQUIRED');
  }

  const normalizedContact = String(contact).trim().toLowerCase();
  let order = await Order.findOne({
    orderNumber: String(orderNumber).trim().toUpperCase(),
    $or: [{ customerEmail: normalizedContact }, { customerPhone: String(contact).trim() }]
  })
    .populate('items')
    .lean();

  if (!order) throw new AppError('No matching order found', 404, 'ORDER_NOT_FOUND');

  if (
    order.paymentStatus === 'pending' &&
    order.orderStatus === 'Pending Payment' &&
    Date.now() - new Date(order.placedAt || order.createdAt).getTime() > PAYMENT_RETRY_WINDOW_MS
  ) {
    await reconcileExpiredOrderIfNeeded(order._id);
    order = await Order.findById(order._id).populate('items').lean();
  }

  const shipment = await Shipment.findOne({ order: order._id }).lean();

  res.json({
    success: true,
    data: {
      order: {
        orderNumber: order.orderNumber,
        orderStatus: order.orderStatus,
        paymentStatus: order.paymentStatus,
        placedAt: order.placedAt,
        totalAmount: order.totalAmount,
        shippingAddress: {
          fullName: order.shippingAddress.fullName,
          city: order.shippingAddress.city,
          state: order.shippingAddress.state,
          pincode: order.shippingAddress.pincode
        },
        items: (order.items || []).map((i) => {
          const { unitPurchaseCost, linePurchaseCost, sku, ...safeItem } = i || {};
          return safeItem;
        }),
        statusHistory: order.statusHistory
      },
      shipment
    }
  });
});

export const downloadInvoicePdf = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id).lean();
  if (!order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');

  const isAdmin = Boolean(req.admin);
  if (!isAdmin && (!req.user || String(order.user) !== String(req.user._id))) {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }
  if (order.orderStatus === 'Failed' || order.paymentStatus === 'failed') {
    throw new AppError('Invoices and bills are not generated for failed orders.', 400, 'INVOICE_NOT_AVAILABLE');
  }

  const items = await OrderItem.find({ order: order._id }).lean();
  const pdfBuffer = await buildOrderInvoicePdfBuffer(order, items);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="ASTAR-Invoice-${order.orderNumber}.pdf"`);
  res.send(pdfBuffer);
});

// --- ADMIN ORDER MANAGEMENT ---
export const listOrdersAdmin = asyncHandler(async (req, res) => {
  await reconcileExpiredPendingOrders({ checkGateway: true, limit: 25 }).catch(() => {});

  const { status, paymentStatus, search, fromDate, toDate, unreadOnly, page = 1, limit = 25 } = req.query;
  const filter = {};
  if (status) filter.orderStatus = status;
  if (paymentStatus) filter.paymentStatus = paymentStatus;
  if (unreadOnly === 'true') filter.adminSeenAt = null;
  if (fromDate || toDate) {
    filter.placedAt = {};
    if (fromDate) filter.placedAt.$gte = new Date(`${fromDate}T00:00:00.000+05:30`);
    if (toDate) filter.placedAt.$lte = new Date(`${toDate}T23:59:59.999+05:30`);
  }
  if (search) {
    const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ orderNumber: regex }, { customerEmail: regex }, { customerPhone: regex }];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 25));

  const [orders, total, unreadCount, statusAgg] = await Promise.all([
    Order.find(filter)
      .populate('items')
      .sort({ placedAt: -1, createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
    Order.countDocuments(filter),
    Order.countDocuments({ adminSeenAt: null }),
    Order.aggregate([{ $group: { _id: '$orderStatus', count: { $sum: 1 } } }])
  ]);

  const statusCounts = {};
  for (const row of statusAgg) {
    if (row._id) statusCounts[row._id] = row.count;
  }

  const orderIds = orders.map((o) => o._id);
  const [shipments, payments] = await Promise.all([
    Shipment.find({ order: { $in: orderIds } }).lean(),
    Payment.find({ order: { $in: orderIds } }).select('order amount refundedAmount refundId status razorpayPaymentId').lean()
  ]);
  const shipMap = new Map(shipments.map((s) => [String(s.order), s]));
  const payMap = new Map(payments.map((p) => [String(p.order), p]));

  res.json({
    success: true,
    data: {
      items: orders.map((o) => ({
        ...o,
        shipment: shipMap.get(String(o._id)) || null,
        paymentSummary: payMap.get(String(o._id)) || null,
        allowedNextStatuses: ALLOWED_ORDER_TRANSITIONS[o.orderStatus] || []
      })),
      unreadCount,
      statusCounts,
      pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) }
    }
  });
});

export const markOrderSeenAdmin = asyncHandler(async (req, res) => {
  const order = await Order.findByIdAndUpdate(
    req.params.id,
    { $set: { adminSeenAt: new Date() } },
    { new: true }
  ).lean();
  if (!order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  const unreadCount = await Order.countDocuments({ adminSeenAt: null });
  res.json({ success: true, data: { order, unreadCount } });
});

export const markAllOrdersSeenAdmin = asyncHandler(async (_req, res) => {
  await Order.updateMany({ adminSeenAt: null }, { $set: { adminSeenAt: new Date() } });
  res.json({ success: true, data: { unreadCount: 0 } });
});

async function cancelAssociatedShipmentIfActive(order) {
  const shipment = await Shipment.findOne({ order: order._id });
  if (!shipment || shipment.isCancelled) return;
  if (shipment.provider === 'shipmozo' && (shipment.shipmozoOrderId || shipment.awbCode)) {
    await cancelShipmozoOrder({
      orderId: shipment.shipmozoOrderId || order.orderNumber,
      awbNumber: shipment.awbCode || ''
    }).catch(() => {});
  } else if (shipment.shiprocketOrderId) {
    await cancelShiprocketOrder([Number(shipment.shiprocketOrderId)]).catch(() => {});
  }
  shipment.isCancelled = true;
  shipment.currentStatus = 'Cancelled';
  await shipment.save();
}

async function executeOrderRefund({
  order,
  amountInr,
  reason = 'Approved refund',
  refundMode = 'razorpay',
  manualReference = '',
  adminUser,
  req
}) {
  if (!['paid', 'partially_refunded'].includes(order.paymentStatus)) {
    throw new AppError('Only paid orders can be refunded', 400, 'ORDER_NOT_PAID');
  }

  let payment = await Payment.findOne({ order: order._id });
  const alreadyRefunded = Number(payment?.refundedAmount || 0);
  const maxRefundable = Number(Math.max(0, order.totalAmount - alreadyRefunded).toFixed(2));
  if (maxRefundable <= 0) {
    throw new AppError('This order has already been fully refunded', 400, 'ALREADY_REFUNDED');
  }

  const refundAmount = amountInr ? Number(Math.min(Number(amountInr), maxRefundable).toFixed(2)) : maxRefundable;
  if (!Number.isFinite(refundAmount) || refundAmount <= 0) {
    throw new AppError('Refund amount must be greater than ₹0', 400, 'INVALID_REFUND_AMOUNT');
  }

  let refundRes = null;
  if (refundMode === 'manual') {
    refundRes = {
      id: manualReference?.trim() || `MANUAL-REF-${Date.now().toString(36).toUpperCase()}`,
      status: 'processed',
      mode: 'manual'
    };
  } else {
    const payId = payment?.razorpayPaymentId || order.razorpayPaymentId;
    if (!payId) {
      throw new AppError(
        'No captured Razorpay payment ID found for this order. Choose Manual Refund Reference if refunded externally.',
        400,
        'MISSING_PAYMENT_ID'
      );
    }
    try {
      refundRes = await refundRazorpayPayment({
        paymentId: payId,
        amountInr: refundAmount,
        notes: { orderNumber: order.orderNumber, reason: reason || 'Approved refund' }
      });
    } catch (err) {
      const rzpMsg = err?.error?.description || err?.message || 'Razorpay refund failed';
      throw new AppError(rzpMsg, err?.statusCode && err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 502, 'RAZORPAY_REFUND_ERROR');
    }
  }

  if (payment) {
    payment.refundId = refundRes.id;
    payment.refundedAmount = Number((alreadyRefunded + refundAmount).toFixed(2));
    payment.status = payment.refundedAmount >= payment.amount ? 'refunded' : 'partially_refunded';
    await payment.save();
  } else {
    payment = await Payment.create({
      order: order._id,
      orderNumber: order.orderNumber,
      razorpayOrderId: order.razorpayOrderId || undefined,
      razorpayPaymentId: order.razorpayPaymentId || undefined,
      amount: order.totalAmount,
      amountPaise: Math.round(order.totalAmount * 100),
      currency: 'INR',
      email: order.customerEmail,
      contact: order.customerPhone,
      refundId: refundRes.id,
      refundedAmount: refundAmount,
      status: refundAmount >= order.totalAmount ? 'refunded' : 'partially_refunded'
    });
  }

  if (order.inventoryDeducted) {
    const items = await OrderItem.find({ order: order._id });
    await restoreStockForOrder(order, items, adminUser._id, `Stock restored on refund for ${order.orderNumber}`);
    order.inventoryDeducted = false;
  }

  await cancelAssociatedShipmentIfActive(order);

  order.paymentStatus = payment.status === 'refunded' ? 'refunded' : 'partially_refunded';
  order.orderStatus = 'Refunded';
  order.adminSeenAt = order.adminSeenAt || new Date();
  order.statusHistory.push({
    status: 'Refunded',
    note: `Refund ₹${refundAmount} processed (${refundRes.id}): ${reason || 'Approved refund'}`,
    updatedBy: adminUser._id,
    timestamp: new Date()
  });
  await order.save();

  await recordAuditLog({
    req,
    action: 'PROCESS_REFUND',
    resourceType: 'Order',
    resourceId: order._id,
    summary: `Refunded ₹${refundAmount} for ${order.orderNumber} (${refundRes.id})`
  });

  await Promise.allSettled([
    emitAdminNotification({
      category: 'payment',
      title: `Refund Processed: ${order.orderNumber}`,
      message: `₹${refundAmount} refunded (${refundRes.id}) — ${reason || 'Order refund completed'}`,
      link: '/astar-portal/orders',
      metadata: { orderId: String(order._id), orderNumber: order.orderNumber, refundAmount, refundId: refundRes.id }
    }),
    sendRefundConfirmationEmail(order, {
      refundAmount,
      refundId: refundRes.id,
      reason: reason || 'Approved refund',
      awaitDelivery: false
    })
  ]);

  return { order, payment, refund: refundRes };
}

export const updateOrderStatusAdmin = asyncHandler(async (req, res) => {
  const { orderStatus, note, processRefund, refundAmountInr, refundMode, manualReference } = req.body;
  const order = await Order.findById(req.params.id);
  if (!order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');

  const allowed = ALLOWED_ORDER_TRANSITIONS[order.orderStatus] || [];
  if (!allowed.includes(orderStatus)) {
    throw new AppError(
      `Invalid status transition from "${order.orderStatus}" to "${orderStatus}"`,
      400,
      'INVALID_STATUS_TRANSITION'
    );
  }

  const previousStatus = order.orderStatus;
  order.orderStatus = orderStatus;
  order.adminSeenAt = order.adminSeenAt || new Date();
  order.statusHistory.push({
    status: orderStatus,
    note: note || `Updated by ${req.user.name}`,
    updatedBy: req.user._id,
    timestamp: new Date()
  });

  // Restore inventory & cancel shipment if cancelled after deduction
  if (orderStatus === 'Cancelled') {
    if (order.inventoryDeducted) {
      const items = await OrderItem.find({ order: order._id });
      await restoreStockForOrder(order, items, req.user._id, `Order ${order.orderNumber} cancelled: ${note || 'By admin'}`);
      order.inventoryDeducted = false;
    }
    await cancelAssociatedShipmentIfActive(order);
  }

  await order.save();
  await recordAuditLog({
    req,
    action: 'UPDATE_ORDER_STATUS',
    resourceType: 'Order',
    resourceId: order._id,
    summary: `Order ${order.orderNumber}: ${previousStatus} -> ${orderStatus}${note ? ` (${note})` : ''}`
  });

  if (['Processing', 'Shipped', 'In Transit', 'Out for Delivery', 'Delivered', 'Cancelled'].includes(orderStatus)) {
    const shipment = await Shipment.findOne({ order: order._id }).lean();
    await sendOrderStatusEmail(order, { status: orderStatus, note, shipment, awaitDelivery: false }).catch(() => {});
  }

  let refundResult = null;
  if (
    orderStatus === 'Cancelled' &&
    processRefund &&
    ['paid', 'partially_refunded'].includes(order.paymentStatus)
  ) {
    refundResult = await executeOrderRefund({
      order,
      amountInr: refundAmountInr,
      reason: note || `Cancelled & refunded by ${req.user.name}`,
      refundMode,
      manualReference,
      adminUser: req.user,
      req
    });
  }

  res.json({
    success: true,
    data: refundResult ? refundResult.order : order,
    ...(refundResult ? { payment: refundResult.payment, refund: refundResult.refund } : {})
  });
});

export const addOrderInternalNote = asyncHandler(async (req, res) => {
  const { note } = req.body;
  if (!note || String(note).trim().length < 2) {
    throw new AppError('Note cannot be empty', 400, 'EMPTY_NOTE');
  }
  const order = await Order.findByIdAndUpdate(
    req.params.id,
    {
      $push: {
        internalNotes: {
          note: String(note).trim(),
          author: req.user._id,
          authorName: req.user.name,
          createdAt: new Date()
        }
      }
    },
    { new: true }
  );
  if (!order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  res.json({ success: true, data: order });
});

export const processOrderRefundAdmin = asyncHandler(async (req, res) => {
  const { amountInr, reason, refundMode = 'razorpay', manualReference = '' } = req.body;
  const order = await Order.findById(req.params.id);
  if (!order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');

  const result = await executeOrderRefund({
    order,
    amountInr,
    reason,
    refundMode,
    manualReference,
    adminUser: req.user,
    req
  });

  res.json({ success: true, data: result });
});

function buildOrderAdminFilter(query = {}) {
  const { status, paymentStatus, search, fromDate, toDate, unreadOnly } = query;
  const filter = {};
  if (status) filter.orderStatus = status;
  if (paymentStatus) filter.paymentStatus = paymentStatus;
  if (unreadOnly === 'true') filter.adminSeenAt = null;
  if (fromDate || toDate) {
    filter.placedAt = {};
    if (fromDate) filter.placedAt.$gte = new Date(`${fromDate}T00:00:00.000+05:30`);
    if (toDate) filter.placedAt.$lte = new Date(`${toDate}T23:59:59.999+05:30`);
  }
  if (search) {
    const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ orderNumber: regex }, { customerEmail: regex }, { customerPhone: regex }];
  }
  return filter;
}

function escapeCsvCell(val) {
  const str = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export const downloadPackingSlipPdf = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id).lean();
  if (!order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  if (order.orderStatus === 'Failed' || order.paymentStatus === 'failed') {
    throw new AppError('Packing slips are not generated for failed orders.', 400, 'PACKSLIP_NOT_AVAILABLE');
  }

  const [items, shipment] = await Promise.all([
    OrderItem.find({ order: order._id }).lean(),
    Shipment.findOne({ order: order._id }).lean()
  ]);

  // Prefer official Shipmozo Label / Slip PDF when AWB/order exists unless checklist mode requested
  if (shipment?.provider === 'shipmozo' && (shipment.awbCode || shipment.labelUrl) && req.query.source !== 'checklist') {
    try {
      const labelRes = await getShipmozoOrderLabel({
        awbNumber: shipment.awbCode,
        orderId: shipment.shipmozoOrderId || order.orderNumber
      });
      if (labelRes?.isBinaryPdf && labelRes.buffer) {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="Shipmozo-Slip-${order.orderNumber}.pdf"`);
        return res.send(labelRes.buffer);
      }
      const dataObj = labelRes?.data || labelRes || {};
      const base64Pdf = dataObj.label_pdf || dataObj.pdf_base64 || dataObj.base64 || '';
      if (base64Pdf && typeof base64Pdf === 'string') {
        const buf = Buffer.from(base64Pdf.replace(/^data:application\/pdf;base64,/, ''), 'base64');
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="Shipmozo-Slip-${order.orderNumber}.pdf"`);
        return res.send(buf);
      }
      const labelUrl = dataObj.label_url || dataObj.url || dataObj.label || shipment.labelUrl || '';
      if (labelUrl && typeof labelUrl === 'string' && labelUrl.startsWith('http')) {
        const fetched = await fetch(labelUrl, { signal: AbortSignal.timeout(12000) });
        if (fetched.ok && String(fetched.headers.get('content-type') || '').toLowerCase().includes('pdf')) {
          const pdfBuf = Buffer.from(await fetched.arrayBuffer());
          res.setHeader('Content-Type', 'application/pdf');
          res.setHeader('Content-Disposition', `inline; filename="Shipmozo-Slip-${order.orderNumber}.pdf"`);
          return res.send(pdfBuf);
        }
      }
    } catch {
      // Fallback cleanly to Shipmozo-formatted Dispatch & Packing Slip PDF
    }
  }

  const pdfBuffer = await buildOrderPackingSlipPdfBuffer(order, items, shipment);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="Shipmozo-PackSlip-${order.orderNumber}.pdf"`);
  res.send(pdfBuffer);
});

export const exportOrdersCsvAdmin = asyncHandler(async (req, res) => {
  const filter = buildOrderAdminFilter(req.query);
  const orders = await Order.find(filter)
    .populate('items')
    .sort({ placedAt: -1, createdAt: -1 })
    .limit(5000)
    .lean();

  const orderIds = orders.map((o) => o._id);
  const [shipments, payments] = await Promise.all([
    Shipment.find({ order: { $in: orderIds } }).lean(),
    Payment.find({ order: { $in: orderIds } }).select('order razorpayPaymentId refundedAmount status').lean()
  ]);
  const shipMap = new Map(shipments.map((s) => [String(s.order), s]));
  const payMap = new Map(payments.map((p) => [String(p.order), p]));

  const headers = [
    'Date (IST)',
    'Order Number',
    'Order Status',
    'Payment Status',
    'Customer Name',
    'Customer Email',
    'Customer Mobile',
    'Shipping Address',
    'City',
    'State',
    'Pincode',
    'Items Summary',
    'Total Units',
    'Subtotal (INR)',
    'Discount (INR)',
    'Coupon Code',
    'Shipping Charge (INR)',
    'GST Tax (INR)',
    'Grand Total (INR)',
    'Razorpay Order ID',
    'Razorpay Payment ID',
    'Refunded (INR)',
    'Shipping Partner',
    'Courier Name',
    'AWB / Tracking Number',
    'Shipment Status',
    'Label URL'
  ];

  const rows = [headers.map(escapeCsvCell).join(',')];

  for (const o of orders) {
    const addr = o.shippingAddress || {};
    const ship = shipMap.get(String(o._id));
    const pay = payMap.get(String(o._id));
    const itemsList = (o.items || [])
      .map((i) => `${i.brandName || ''} ${i.productName || ''} (${i.sizeLabel || ''}) x${i.quantity || 1}`.trim())
      .join(' | ');
    const totalUnits = (o.items || []).reduce((sum, i) => sum + Number(i.quantity || 1), 0);
    const fullAddr = [addr.line1, addr.line2, addr.landmark].filter(Boolean).join(', ');

    const cols = [
      formatISTDateTime(o.placedAt || o.createdAt),
      o.orderNumber,
      o.orderStatus,
      o.paymentStatus,
      addr.fullName || '',
      o.customerEmail || '',
      o.customerPhone || addr.phone || '',
      fullAddr,
      addr.city || '',
      addr.state || '',
      addr.pincode || '',
      itemsList,
      totalUnits,
      Number(o.subtotal || 0).toFixed(2),
      Number(o.discountAmount || 0).toFixed(2),
      o.couponCode || '',
      Number(o.shippingCharge || 0).toFixed(2),
      Number(o.taxAmount || 0).toFixed(2),
      Number(o.totalAmount || 0).toFixed(2),
      o.razorpayOrderId || '',
      pay?.razorpayPaymentId || o.razorpayPaymentId || '',
      Number(pay?.refundedAmount || 0).toFixed(2),
      ship?.provider ? String(ship.provider).toUpperCase() : '',
      ship?.courierName || '',
      ship?.awbCode || '',
      ship?.currentStatus || '',
      ship?.labelUrl || ''
    ];

    rows.push(cols.map(escapeCsvCell).join(','));
  }

  const stamp = req.query.fromDate || new Date().toISOString().slice(0, 10);
  const csv = `\uFEFF${rows.join('\n')}`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="astar-orders-${stamp}.csv"`);
  res.send(csv);
});
