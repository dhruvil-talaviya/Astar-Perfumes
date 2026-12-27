import {
  Coupon,
  EXPENSE_CATEGORIES,
  Expense,
  Inventory,
  Order,
  OrderItem,
  Payment,
  PurchaseOrder,
  Shipment
} from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { IST_TIMEZONE, parseDateRangeIST } from '../utils/dateIST.js';

const SUCCESSFUL_ORDER_FILTER = {
  paymentStatus: 'paid',
  orderStatus: { $nin: ['Cancelled', 'Failed', 'Refund Requested', 'Refunded'] }
};

function round2(n) {
  return Number(Number(n || 0).toFixed(2));
}

function formatISTBucket(dateValue, period = 'daily') {
  const date = new Date(dateValue);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t)?.value || '';
  const y = get('year');
  const m = get('month');
  const d = get('day');
  if (period === 'yearly') return y;
  if (period === 'monthly') return `${y}-${m}`;
  if (period === 'weekly') {
    // Compute ISO week year & number cleanly in IST calendar date
    const utcDate = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
    const dayNum = utcDate.getUTCDay() || 7;
    utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil(((utcDate.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    return `${utcDate.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  }
  return `${y}-${m}-${d}`;
}

export const getDashboardSummary = asyncHandler(async (req, res) => {
  const { start, end } = parseDateRangeIST(req.query.startDate, req.query.endDate);
  const dateFilter = { placedAt: { $gte: start, $lte: end } };

  const [
    successfulOrders,
    refundedPaymentsAgg,
    pendingOrdersCount,
    pendingShipmentsCount,
    expensesList,
    purchasesAgg,
    lowStockCount,
    outOfStockCount,
    recentOrders,
    topProducts
  ] = await Promise.all([
    Order.find({ ...SUCCESSFUL_ORDER_FILTER, ...dateFilter }).lean(),
    Payment.aggregate([
      {
        $match: {
          status: { $in: ['refunded', 'partially_refunded'] },
          createdAt: { $gte: start, $lte: end }
        }
      },
      {
        $group: {
          _id: null,
          totalPaidBeforeRefund: { $sum: '$amount' },
          totalRefunds: { $sum: '$refundedAmount' }
        }
      }
    ]),
    Order.countDocuments({ paymentStatus: 'pending', orderStatus: 'Pending Payment' }),
    Order.countDocuments({
      paymentStatus: 'paid',
      orderStatus: { $in: ['Confirmed', 'Processing', 'Packed'] }
    }),
    Expense.find({ date: { $gte: start, $lte: end } }).lean(),
    PurchaseOrder.aggregate([
      { $match: { status: { $ne: 'cancelled' }, purchaseDate: { $gte: start, $lte: end } } },
      { $group: { _id: null, totalPurchaseCost: { $sum: '$totalAmount' }, totalPaidPurchases: { $sum: '$paidAmount' } } }
    ]),
    Inventory.countDocuments({
      quantityOnHand: { $gt: 0 },
      $expr: { $lte: ['$quantityOnHand', '$lowStockThreshold'] }
    }),
    Inventory.countDocuments({ quantityOnHand: 0 }),
    Order.find().sort({ createdAt: -1 }).limit(8).select('orderNumber shippingAddress totalAmount paymentStatus orderStatus placedAt').lean(),
    OrderItem.aggregate([
      {
        $lookup: {
          from: 'orders',
          localField: 'order',
          foreignField: '_id',
          as: 'orderDoc'
        }
      },
      { $unwind: '$orderDoc' },
      {
        $match: {
          'orderDoc.paymentStatus': 'paid',
          'orderDoc.orderStatus': { $nin: ['Cancelled', 'Failed', 'Refund Requested', 'Refunded'] },
          'orderDoc.placedAt': { $gte: start, $lte: end }
        }
      },
      {
        $group: {
          _id: '$product',
          productName: { $first: '$productName' },
          brandName: { $first: '$brandName' },
          unitsSold: { $sum: '$quantity' },
          revenue: { $sum: '$lineTotal' },
          cogs: { $sum: '$linePurchaseCost' }
        }
      },
      { $sort: { revenue: -1 } },
      { $limit: 6 }
    ])
  ]);

  const orderIds = successfulOrders.map((o) => o._id);
  const [orderPayments, orderShipments, totalProductsSoldAgg] = orderIds.length
    ? await Promise.all([
        Payment.find({ order: { $in: orderIds } }).select('order gatewayFee').lean(),
        Shipment.find({ order: { $in: orderIds }, isCancelled: false }).select('order courierRate').lean(),
        OrderItem.aggregate([
          { $match: { order: { $in: orderIds } } },
          { $group: { _id: null, units: { $sum: '$quantity' } } }
        ])
      ])
    : [[], [], []];

  const paymentFeeMap = new Map(orderPayments.map((p) => [String(p.order), Number(p.gatewayFee || 0)]));
  const shipmentRateMap = new Map(orderShipments.map((s) => [String(s.order), Number(s.courierRate || 0)]));

  let grossRevenue = 0;
  let netSales = 0;
  let discounts = 0;
  let shippingCollected = 0;
  let cogs = 0;
  let orderGatewayFees = 0;
  let orderPackagingCost = 0;
  let orderShippingActual = 0;
  let taxCollected = 0;
  let totalReceipts = 0;

  for (const o of successfulOrders) {
    const idStr = String(o._id);
    const sub = Number(o.subtotal || 0);
    const disc = Number(o.discountAmount || 0);
    const ship = Number(o.shippingCharge || 0);
    const tax = Number(o.taxAmount || 0);
    const total = Number(o.totalAmount || 0);
    const orderNetProductSales = Math.max(0, sub - disc);

    const realGatewayFee = (paymentFeeMap.get(idStr) || 0) > 0
      ? paymentFeeMap.get(idStr)
      : Number(o.estimatedPaymentFee || 0);
    const realShippingActual = Number(o.shippingCostActual || 0) > 0
      ? Number(o.shippingCostActual)
      : (shipmentRateMap.get(idStr) || 0);

    grossRevenue += sub + ship;
    netSales += orderNetProductSales;
    totalReceipts += total;
    discounts += disc;
    shippingCollected += ship;
    cogs += Number(o.totalPurchaseCost || 0);
    orderGatewayFees += realGatewayFee;
    orderPackagingCost += Number(o.packagingCost || 0);
    orderShippingActual += realShippingActual;
    taxCollected += tax;
  }

  // Group ALL real Operating Expenses by category
  const expenseBreakdown = Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c, 0]));
  for (const exp of expensesList) {
    const cat = EXPENSE_CATEGORIES.includes(exp.category) ? exp.category : 'other';
    expenseBreakdown[cat] = round2((expenseBreakdown[cat] || 0) + Number(exp.amount || 0));
  }

  const shippingExpenses = round2(orderShippingActual + (expenseBreakdown.shipping || 0));
  const packagingExpenses = round2(orderPackagingCost + (expenseBreakdown.packaging || 0));
  const paymentGatewayFees = round2(orderGatewayFees + (expenseBreakdown.payment_gateway || 0));
  const otherOperatingExpenses = round2(
    (expenseBreakdown.marketing || 0) +
      (expenseBreakdown.rent_utilities || 0) +
      (expenseBreakdown.salaries || 0) +
      (expenseBreakdown.software || 0) +
      (expenseBreakdown.other || 0)
  );
  const totalLoggedExpenses = round2(expensesList.reduce((sum, e) => sum + Number(e.amount || 0), 0));
  const totalOperatingExpenses = round2(
    shippingExpenses + packagingExpenses + paymentGatewayFees + otherOperatingExpenses
  );

  const refundStats = refundedPaymentsAgg[0] || { totalPaidBeforeRefund: 0, totalRefunds: 0 };
  const totalRefunds = round2(refundStats.totalRefunds || 0);
  const retainedFromCancellations = round2(
    Math.max(0, Number(refundStats.totalPaidBeforeRefund || 0) - totalRefunds)
  );

  const grossProfit = round2(netSales - cogs);
  const netShipping = round2(shippingCollected - shippingExpenses);
  const totalIncomeWithShipping = round2(netSales + shippingCollected + retainedFromCancellations);
  const netProfit = round2(totalIncomeWithShipping - cogs - totalOperatingExpenses);

  const totalOrders = successfulOrders.length;
  const averageOrderValue = totalOrders > 0 ? round2(totalReceipts / totalOrders) : 0;

  res.json({
    success: true,
    data: {
      kpis: {
        totalSales: round2(totalReceipts),
        grossRevenue: round2(grossRevenue),
        netRevenue: round2(netSales),
        totalIncomeWithShipping,
        totalOrders,
        averageOrderValue,
        totalProductsSold: totalProductsSoldAgg[0]?.units || 0,
        totalPurchaseCost: round2(purchasesAgg[0]?.totalPurchaseCost || 0),
        totalPaidPurchases: round2(purchasesAgg[0]?.totalPaidPurchases || 0),
        costOfGoodsSold: round2(cogs),
        grossProfit,
        netProfit,
        shippingCollected: round2(shippingCollected),
        shippingExpenses,
        orderShippingActual: round2(orderShippingActual),
        netShipping,
        paymentGatewayFees,
        packagingExpenses,
        otherOperatingExpenses,
        totalLoggedExpenses,
        totalOperatingExpenses,
        expenseBreakdown,
        retainedFromCancellations,
        discounts: round2(discounts),
        refunds: totalRefunds,
        taxCollected: round2(taxCollected),
        pendingPayments: pendingOrdersCount,
        pendingShipments: pendingShipmentsCount,
        lowStockCount,
        outOfStockCount
      },
      recentOrders,
      topProducts: topProducts.map((p) => ({
        ...p,
        profit: round2((p.revenue || 0) - (p.cogs || 0))
      }))
    }
  });
});

export const getSalesTimeline = asyncHandler(async (req, res) => {
  const { period = 'daily', startDate, endDate } = req.query;
  const { start, end } = parseDateRangeIST(startDate, endDate);

  const [orders, expensesList, refundedPayments] = await Promise.all([
    Order.find({ ...SUCCESSFUL_ORDER_FILTER, placedAt: { $gte: start, $lte: end } })
      .select('subtotal discountAmount shippingCharge totalAmount totalPurchaseCost estimatedPaymentFee packagingCost shippingCostActual placedAt')
      .lean(),
    Expense.find({ date: { $gte: start, $lte: end } }).select('category amount date').lean(),
    Payment.find({
      status: { $in: ['refunded', 'partially_refunded'] },
      createdAt: { $gte: start, $lte: end }
    })
      .select('amount refundedAmount createdAt')
      .lean()
  ]);

  const orderIds = orders.map((o) => o._id);
  const [orderPayments, orderShipments] = orderIds.length
    ? await Promise.all([
        Payment.find({ order: { $in: orderIds } }).select('order gatewayFee').lean(),
        Shipment.find({ order: { $in: orderIds }, isCancelled: false }).select('order courierRate').lean()
      ])
    : [[], []];

  const paymentFeeMap = new Map(orderPayments.map((p) => [String(p.order), Number(p.gatewayFee || 0)]));
  const shipmentRateMap = new Map(orderShipments.map((s) => [String(s.order), Number(s.courierRate || 0)]));

  const buckets = new Map();
  const ensureBucket = (bucketKey) => {
    if (!buckets.has(bucketKey)) {
      buckets.set(bucketKey, {
        bucket: bucketKey,
        orders: 0,
        revenue: 0,
        shippingCollected: 0,
        retainedFromCancellations: 0,
        totalCollected: 0,
        cogs: 0,
        shippingExpenses: 0,
        packagingExpenses: 0,
        gatewayFees: 0,
        otherExpenses: 0,
        discounts: 0
      });
    }
    return buckets.get(bucketKey);
  };

  for (const o of orders) {
    const key = formatISTBucket(o.placedAt, period);
    const b = ensureBucket(key);
    const idStr = String(o._id);
    const sub = Number(o.subtotal || 0);
    const disc = Number(o.discountAmount || 0);
    const netRev = Math.max(0, sub - disc);
    const gwFee = (paymentFeeMap.get(idStr) || 0) > 0
      ? paymentFeeMap.get(idStr)
      : Number(o.estimatedPaymentFee || 0);
    const shipAct = Number(o.shippingCostActual || 0) > 0
      ? Number(o.shippingCostActual)
      : (shipmentRateMap.get(idStr) || 0);

    b.orders += 1;
    b.revenue += netRev;
    b.shippingCollected += Number(o.shippingCharge || 0);
    b.totalCollected += Number(o.totalAmount || 0);
    b.cogs += Number(o.totalPurchaseCost || 0);
    b.shippingExpenses += shipAct;
    b.packagingExpenses += Number(o.packagingCost || 0);
    b.gatewayFees += gwFee;
    b.discounts += disc;
  }

  for (const exp of expensesList) {
    const key = formatISTBucket(exp.date, period);
    const b = ensureBucket(key);
    const amt = Number(exp.amount || 0);
    if (exp.category === 'shipping') b.shippingExpenses += amt;
    else if (exp.category === 'packaging') b.packagingExpenses += amt;
    else if (exp.category === 'payment_gateway') b.gatewayFees += amt;
    else b.otherExpenses += amt;
  }

  for (const p of refundedPayments) {
    const retained = Math.max(0, Number(p.amount || 0) - Number(p.refundedAmount || 0));
    if (retained > 0) {
      const key = formatISTBucket(p.createdAt, period);
      const b = ensureBucket(key);
      b.retainedFromCancellations += retained;
    }
  }

  const sorted = [...buckets.values()]
    .sort((a, b) => a.bucket.localeCompare(b.bucket))
    .map((b) => {
      const revenue = round2(b.revenue);
      const cogs = round2(b.cogs);
      const shippingCollected = round2(b.shippingCollected);
      const shippingExpenses = round2(b.shippingExpenses);
      const packagingExpenses = round2(b.packagingExpenses);
      const gatewayFees = round2(b.gatewayFees);
      const otherExpenses = round2(b.otherExpenses);
      const totalOpEx = round2(shippingExpenses + packagingExpenses + gatewayFees + otherExpenses);
      const grossProfit = round2(revenue - cogs);
      const netProfit = round2(grossProfit + shippingCollected + b.retainedFromCancellations - totalOpEx);
      return {
        bucket: b.bucket,
        orders: b.orders,
        revenue,
        shippingCollected,
        totalCollected: round2(b.totalCollected),
        cogs,
        grossProfit,
        shippingExpenses,
        packagingExpenses,
        gatewayFees,
        otherExpenses,
        totalExpenses: totalOpEx,
        retainedFromCancellations: round2(b.retainedFromCancellations),
        netProfit,
        discounts: round2(b.discounts)
      };
    });

  res.json({ success: true, data: sorted });
});

export const getDetailedReports = asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;
  const { start, end } = parseDateRangeIST(startDate, endDate);

  const paidOrderMatch = {
    'orderDoc.paymentStatus': 'paid',
    'orderDoc.orderStatus': { $nin: ['Cancelled', 'Failed', 'Refund Requested', 'Refunded'] },
    'orderDoc.placedAt': { $gte: start, $lte: end }
  };

  const [productWise, brandWise, sizeWise, supplierWise, couponPerf, taxSummary, expenseByCategory] = await Promise.all([
    OrderItem.aggregate([
      { $lookup: { from: 'orders', localField: 'order', foreignField: '_id', as: 'orderDoc' } },
      { $unwind: '$orderDoc' },
      { $match: paidOrderMatch },
      {
        $group: {
          _id: '$product',
          productName: { $first: '$productName' },
          brandName: { $first: '$brandName' },
          unitsSold: { $sum: '$quantity' },
          revenue: { $sum: '$lineTotal' },
          cost: { $sum: '$linePurchaseCost' }
        }
      },
      { $sort: { revenue: -1 } }
    ]),
    OrderItem.aggregate([
      { $lookup: { from: 'orders', localField: 'order', foreignField: '_id', as: 'orderDoc' } },
      { $unwind: '$orderDoc' },
      { $match: paidOrderMatch },
      {
        $group: {
          _id: '$brandName',
          unitsSold: { $sum: '$quantity' },
          revenue: { $sum: '$lineTotal' },
          cost: { $sum: '$linePurchaseCost' }
        }
      },
      { $sort: { revenue: -1 } }
    ]),
    OrderItem.aggregate([
      { $lookup: { from: 'orders', localField: 'order', foreignField: '_id', as: 'orderDoc' } },
      { $unwind: '$orderDoc' },
      { $match: paidOrderMatch },
      {
        $group: {
          _id: '$sizeLabel',
          unitsSold: { $sum: '$quantity' },
          revenue: { $sum: '$lineTotal' },
          cost: { $sum: '$linePurchaseCost' }
        }
      },
      { $sort: { unitsSold: -1 } }
    ]),
    PurchaseOrder.aggregate([
      { $match: { status: { $ne: 'cancelled' }, purchaseDate: { $gte: start, $lte: end } } },
      { $lookup: { from: 'suppliers', localField: 'supplier', foreignField: '_id', as: 'sup' } },
      { $unwind: '$sup' },
      {
        $group: {
          _id: '$supplier',
          companyName: { $first: '$sup.companyName' },
          poCount: { $sum: 1 },
          totalPurchased: { $sum: '$totalAmount' },
          paidAmount: { $sum: '$paidAmount' },
          outstandingAmount: { $sum: '$outstandingAmount' }
        }
      },
      { $sort: { totalPurchased: -1 } }
    ]),
    Coupon.find().select('code type value usedCount totalDiscountGiven totalAttributedRevenue isActive').sort({ usedCount: -1 }).lean(),
    Order.aggregate([
      { $match: { ...SUCCESSFUL_ORDER_FILTER, placedAt: { $gte: start, $lte: end } } },
      {
        $group: {
          _id: null,
          taxableSales: { $sum: '$totalAmount' },
          gstCollected: { $sum: '$taxAmount' },
          shippingCollected: { $sum: '$shippingCharge' },
          orderCount: { $sum: 1 }
        }
      }
    ]),
    Expense.aggregate([
      { $match: { date: { $gte: start, $lte: end } } },
      {
        $group: {
          _id: '$category',
          count: { $sum: 1 },
          totalAmount: { $sum: '$amount' }
        }
      },
      { $sort: { totalAmount: -1 } }
    ])
  ]);

  res.json({
    success: true,
    data: {
      productWise: productWise.map((r) => ({ ...r, profit: round2((r.revenue || 0) - (r.cost || 0)) })),
      brandWise: brandWise.map((r) => ({ ...r, profit: round2((r.revenue || 0) - (r.cost || 0)) })),
      sizeWise: sizeWise.map((r) => ({ ...r, profit: round2((r.revenue || 0) - (r.cost || 0)) })),
      supplierWise,
      couponPerformance: couponPerf,
      expenseByCategory: expenseByCategory.map((e) => ({
        category: e._id,
        count: e.count,
        totalAmount: round2(e.totalAmount)
      })),
      taxSummary: taxSummary[0] || { taxableSales: 0, gstCollected: 0, shippingCollected: 0, orderCount: 0 }
    }
  });
});
