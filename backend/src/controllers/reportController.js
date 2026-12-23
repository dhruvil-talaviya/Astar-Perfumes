import {
  Coupon,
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

export const getDashboardSummary = asyncHandler(async (req, res) => {
  const { start, end } = parseDateRangeIST(req.query.startDate, req.query.endDate);
  const dateFilter = { placedAt: { $gte: start, $lte: end } };

  const [
    successfulOrders,
    refundedPayments,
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
      { $match: { status: { $in: ['refunded', 'partially_refunded'] }, createdAt: { $gte: start, $lte: end } } },
      { $group: { _id: null, totalRefunds: { $sum: '$refundedAmount' } } }
    ]),
    Order.countDocuments({ paymentStatus: 'pending', orderStatus: 'Pending Payment' }),
    Order.countDocuments({
      paymentStatus: 'paid',
      orderStatus: { $in: ['Confirmed', 'Processing', 'Packed'] }
    }),
    Expense.find({ date: { $gte: start, $lte: end } }).lean(),
    PurchaseOrder.aggregate([
      { $match: { status: { $ne: 'cancelled' }, purchaseDate: { $gte: start, $lte: end } } },
      { $group: { _id: null, totalPurchaseCost: { $sum: '$totalAmount' } } }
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

  let grossRevenue = 0;
  let netSales = 0;
  let discounts = 0;
  let shippingCollected = 0;
  let cogs = 0;
  let paymentGatewayFees = 0;
  let packagingExpenses = 0;
  let shippingActualExpenses = 0;
  let taxCollected = 0;
  let totalReceipts = 0;

  for (const o of successfulOrders) {
    const sub = Number(o.subtotal || 0);
    const disc = Number(o.discountAmount || 0);
    const ship = Number(o.shippingCharge || 0);
    const tax = Number(o.taxAmount || 0);
    const total = Number(o.totalAmount || 0);
    // Net product sales = subtotal - discounts (matches timeline & item COGS regardless of shipping or exclusive GST)
    const orderNetProductSales = Math.max(0, sub - disc);

    grossRevenue += sub + ship;
    netSales += orderNetProductSales;
    totalReceipts += total;
    discounts += disc;
    shippingCollected += ship;
    cogs += Number(o.totalPurchaseCost || 0);
    paymentGatewayFees += Number(o.estimatedPaymentFee || 0);
    packagingExpenses += Number(o.packagingCost || 0);
    shippingActualExpenses += Number(o.shippingCostActual || 0);
    taxCollected += tax;
  }

  const totalProductsSold = await OrderItem.aggregate([
    { $match: { order: { $in: successfulOrders.map((o) => o._id) } } },
    { $group: { _id: null, units: { $sum: '$quantity' } } }
  ]);

  const manualOperatingExpenses = expensesList.reduce((sum, e) => sum + (e.amount || 0), 0);
  const totalOperatingExpenses = Number(
    (paymentGatewayFees + packagingExpenses + shippingActualExpenses + manualOperatingExpenses).toFixed(2)
  );
  const grossProfit = Number((netSales - cogs).toFixed(2));
  const netProfit = Number((grossProfit - totalOperatingExpenses).toFixed(2));
  const totalOrders = successfulOrders.length;
  const averageOrderValue = totalOrders > 0 ? Number((totalReceipts / totalOrders).toFixed(2)) : 0;

  res.json({
    success: true,
    data: {
      kpis: {
        totalSales: Number(totalReceipts.toFixed(2)),
        grossRevenue: Number(grossRevenue.toFixed(2)),
        netRevenue: Number(netSales.toFixed(2)),
        totalOrders,
        averageOrderValue,
        totalProductsSold: totalProductsSold[0]?.units || 0,
        totalPurchaseCost: Number((purchasesAgg[0]?.totalPurchaseCost || 0).toFixed(2)),
        costOfGoodsSold: Number(cogs.toFixed(2)),
        grossProfit,
        netProfit,
        shippingCollected: Number(shippingCollected.toFixed(2)),
        shippingExpenses: Number(shippingActualExpenses.toFixed(2)),
        paymentGatewayFees: Number(paymentGatewayFees.toFixed(2)),
        packagingExpenses: Number(packagingExpenses.toFixed(2)),
        otherOperatingExpenses: Number(manualOperatingExpenses.toFixed(2)),
        discounts: Number(discounts.toFixed(2)),
        refunds: Number((refundedPayments[0]?.totalRefunds || 0).toFixed(2)),
        taxCollected: Number(taxCollected.toFixed(2)),
        pendingPayments: pendingOrdersCount,
        pendingShipments: pendingShipmentsCount,
        lowStockCount,
        outOfStockCount
      },
      recentOrders,
      topProducts: topProducts.map((p) => ({
        ...p,
        profit: Number((p.revenue - p.cogs).toFixed(2))
      }))
    }
  });
});

export const getSalesTimeline = asyncHandler(async (req, res) => {
  const { period = 'daily', startDate, endDate } = req.query;
  const { start, end } = parseDateRangeIST(startDate, endDate);

  const dateFormatMap = {
    daily: '%Y-%m-%d',
    weekly: '%Y-W%V',
    monthly: '%Y-%m',
    yearly: '%Y'
  };
  const fmt = dateFormatMap[period] || '%Y-%m-%d';

  const series = await Order.aggregate([
    { $match: { ...SUCCESSFUL_ORDER_FILTER, placedAt: { $gte: start, $lte: end } } },
    {
      $group: {
        _id: { $dateToString: { format: fmt, date: '$placedAt', timezone: IST_TIMEZONE } },
        orders: { $sum: 1 },
        subtotal: { $sum: '$subtotal' },
        discounts: { $sum: '$discountAmount' },
        totalCollected: { $sum: '$totalAmount' },
        cogs: { $sum: '$totalPurchaseCost' },
        gatewayFees: { $sum: '$estimatedPaymentFee' }
      }
    },
    { $sort: { _id: 1 } }
  ]);

  res.json({
    success: true,
    data: series.map((row) => {
      const netRev = Math.max(0, Number(((row.subtotal || 0) - (row.discounts || 0)).toFixed(2)));
      const cogs = Number((row.cogs || 0).toFixed(2));
      return {
        bucket: row._id,
        orders: row.orders,
        revenue: netRev,
        totalCollected: Number((row.totalCollected || 0).toFixed(2)),
        cogs,
        grossProfit: Number((netRev - cogs).toFixed(2)),
        discounts: Number((row.discounts || 0).toFixed(2))
      };
    })
  });
});

export const getDetailedReports = asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;
  const { start, end } = parseDateRangeIST(startDate, endDate);

  const paidOrderMatch = {
    'orderDoc.paymentStatus': 'paid',
    'orderDoc.orderStatus': { $nin: ['Cancelled', 'Failed', 'Refund Requested', 'Refunded'] },
    'orderDoc.placedAt': { $gte: start, $lte: end }
  };

  const [productWise, brandWise, sizeWise, supplierWise, couponPerf, taxSummary] = await Promise.all([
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
          orderCount: { $sum: 1 }
        }
      }
    ])
  ]);

  res.json({
    success: true,
    data: {
      productWise: productWise.map((r) => ({ ...r, profit: Number((r.revenue - r.cost).toFixed(2)) })),
      brandWise: brandWise.map((r) => ({ ...r, profit: Number((r.revenue - r.cost).toFixed(2)) })),
      sizeWise: sizeWise.map((r) => ({ ...r, profit: Number((r.revenue - r.cost).toFixed(2)) })),
      supplierWise,
      couponPerformance: couponPerf,
      taxSummary: taxSummary[0] || { taxableSales: 0, gstCollected: 0, orderCount: 0 }
    }
  });
});
