import { Order, OrderItem, Setting, Shipment } from '../models/index.js';
import { invalidateCachePrefix } from '../utils/memoryCache.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  cancelShiprocketOrder,
  checkCourierServiceability,
  createShiprocketAdhocOrder,
  generateShiprocketAwb,
  generateShiprocketLabel,
  generateShiprocketManifest,
  scheduleShiprocketPickup,
  trackShiprocketAwb
} from '../services/shiprocketService.js';
import {
  assignShipmozoCourier,
  cancelShipmozoOrder,
  checkShipmozoRates,
  extractShipmozoCouriers,
  getShipmozoAccountStatus,
  getShipmozoManifest,
  getShipmozoOrderLabel,
  getShipmozoRuntimeConfig,
  pushShipmozoOrder,
  scheduleShipmozoPickup,
  trackShipmozoOrder
} from '../services/shipmozoService.js';
import {
  cancelIlogisticsOrder,
  checkIlogisticsRates,
  extractIlogisticsCouriers,
  getIlogisticsAccountStatus,
  getIlogisticsManifest,
  getIlogisticsOrderLabel,
  getIlogisticsRuntimeConfig,
  pushIlogisticsOrder,
  trackIlogisticsOrder
} from '../services/ilogisticsService.js';
import { classifyShiprocketStatus } from '../webhooks/webhookController.js';
import { recordAuditLog } from '../services/auditService.js';
import { notifyShipmentUpdateWhatsApp } from '../services/whatsappService.js';
import { sendOrderStatusEmail } from '../services/emailService.js';
import {
  calculateShippingCharge,
  getShippingSettings,
  selectPreferredCourier,
  sortCouriersByRules
} from '../services/shippingRuleService.js';
import { env } from '../config/env.js';
import { buildPaginationMeta, parsePaginationParams } from '../utils/paginate.js';
import { emitAdminNotification } from '../services/adminNotificationService.js';

export const estimateShipping = asyncHandler(async (req, res) => {
  const { pincode = '', state = '', subtotal = 0, weightGrams = 300 } = req.query;
  const cleanPincode = String(pincode).trim();
  if (cleanPincode && !/^[1-9][0-9]{5}$/.test(cleanPincode)) {
    throw new AppError('Enter a valid 6-digit Indian pincode', 400, 'INVALID_PINCODE');
  }
  const rules = await getShippingSettings();
  const charge = await calculateShippingCharge({
    subtotal: Number(subtotal) || 0,
    totalWeightGrams: Number(weightGrams) || 300,
    state: String(state),
    pincode: cleanPincode
  });

  let couriers = [];
  let courierLive = false;
  const provider = env.activeShippingProvider;

  if (cleanPincode) {
    if (provider === 'ilogistics' && env.isIlogisticsConfigured) {
      try {
        const il = await checkIlogisticsRates({
          deliveryPincode: cleanPincode,
          weightGrams: Math.max(200, Number(weightGrams) || 300),
          orderAmount: Number(subtotal) || 500
        });
        const list = extractIlogisticsCouriers(il);
        courierLive = list.length > 0;
        couriers = list.slice(0, 8).map((c) => {
          const name = c.logistic_name || c.courier_name || c.name || 'Courier';
          const isSurface =
            /surface/i.test(String(name)) || /surface/i.test(String(c.service_type || c.mode || ''));
          return {
            courierCompanyId: c.logistic_id || c.courier_id || c.id || name,
            courierName: name,
            isSurface,
            rate: Number(c.rate ?? c.total_charges ?? c.freight_charge ?? c.charge ?? 0),
            etd: c.delivery_tat || c.estimated_delivery || c.etd || '',
            estimatedDays: c.estimated_delivery_days || c.delivery_tat || ''
          };
        });
      } catch {
        // Fallback cleanly to shipping rules if iLogistics rate check is unavailable
      }
    } else if (provider === 'shipmozo' && env.isShipmozoConfigured) {
      try {
        const sm = await checkShipmozoRates({
          deliveryPincode: cleanPincode,
          weightGrams: Math.max(200, Number(weightGrams) || 300),
          orderAmount: Number(subtotal) || 500
        });
        const list = extractShipmozoCouriers(sm);
        courierLive = list.length > 0;
        couriers = list.slice(0, 6).map((c) => ({
          courierCompanyId: c.courier_id || c.id,
          courierName: c.courier_name || c.name || 'Courier',
          isSurface: /surface/i.test(String(c.courier_name || c.mode || '')),
          rate: Number(c.total_charges || c.freight_charge || c.rate || 0),
          etd: c.estimated_delivery || c.etd || '',
          estimatedDays: c.estimated_delivery_days || ''
        }));
      } catch {
        // Fallback cleanly to shipping rules if Shipmozo profile is still verifying
      }
    } else if (provider === 'shiprocket' && env.isShiprocketConfigured) {
      try {
        const sr = await checkCourierServiceability({
          deliveryPostcode: cleanPincode,
          weightKg: Math.max(0.2, (Number(weightGrams) || 300) / 1000)
        });
        courierLive = true;
        couriers = (sr?.data?.available_courier_companies || []).slice(0, 4).map((c) => ({
          courierCompanyId: c.courier_company_id,
          courierName: c.courier_name,
          isSurface: Boolean(c.is_surface) || c.mode === 0 || /surface/i.test(String(c.courier_name || '')),
          rate: c.rate,
          etd: c.etd,
          estimatedDays: c.estimated_delivery_days
        }));
      } catch {
        // Fallback cleanly to rule calculation
      }
    }
  }

  couriers = sortCouriersByRules(couriers, rules);
  const recommendedCourier = selectPreferredCourier(couriers, rules, false);

  res.json({
    success: true,
    data: {
      shippingCharge: charge,
      freeShippingThreshold: rules.freeShippingThreshold,
      amountForFreeShipping:
        rules.freeShippingThreshold > 0
          ? Math.max(0, Number((rules.freeShippingThreshold - (Number(subtotal) || 0)).toFixed(2)))
          : 0,
      shippingProvider: provider,
      ilogisticsConfigured: env.isIlogisticsConfigured,
      shipmozoConfigured: env.isShipmozoConfigured,
      shiprocketConfigured: env.isShiprocketConfigured,
      shiprocketLive: courierLive,
      courierLive,
      autoAssignLowestCost: rules.autoAssignLowestCost !== false,
      courierAllocationMode: rules.courierAllocationMode || 'lowest_cost',
      recommendedCourier,
      estimatedDispatch: 'Within 24 business hours (IST)',
      estimatedDelivery: recommendedCourier?.etd || couriers[0]?.etd || '2–5 business days across India',
      couriers
    }
  });
});

export const checkServiceability = asyncHandler(async (req, res) => {
  const cleanPincode = String(req.query.pincode || '').trim();
  const weightKg = Number(req.query.weightKg) || 0.4;
  if (!cleanPincode) throw new AppError('Delivery pincode is required', 400, 'PINCODE_REQUIRED');
  if (!/^[1-9][0-9]{5}$/.test(cleanPincode)) {
    throw new AppError('Enter a valid 6-digit Indian pincode', 400, 'INVALID_PINCODE');
  }
  if (env.activeShippingProvider === 'ilogistics' && env.isIlogisticsConfigured) {
    const data = await checkIlogisticsRates({
      deliveryPincode: cleanPincode,
      weightGrams: Math.round(weightKg * 1000)
    });
    return res.json({ success: true, data });
  }
  if (env.activeShippingProvider === 'shipmozo' && env.isShipmozoConfigured) {
    const data = await checkShipmozoRates({
      deliveryPincode: cleanPincode,
      weightGrams: Math.round(weightKg * 1000)
    });
    return res.json({ success: true, data });
  }
  const data = await checkCourierServiceability({
    deliveryPostcode: cleanPincode,
    weightKg
  });
  res.json({ success: true, data });
});

export const getShipmozoStatusAdmin = asyncHandler(async (_req, res) => {
  const provider = env.activeShippingProvider;
  const [status, runtime] =
    provider === 'ilogistics'
      ? await Promise.all([getIlogisticsAccountStatus(), getIlogisticsRuntimeConfig()])
      : await Promise.all([getShipmozoAccountStatus(), getShipmozoRuntimeConfig()]);
  res.json({
    success: true,
    data: {
      provider,
      ...status,
      defaultWarehouseId: runtime.warehouseId,
      defaultReturnAddressId: runtime.returnAddressId || runtime.warehouseId || '',
      pickupPincode: runtime.pickupPincode
    }
  });
});

export const listShipmentsAdmin = asyncHandler(async (req, res) => {
  const {
    status = '',
    provider = '',
    courier = '',
    search = '',
    fromDate = '',
    toDate = '',
    pickupPending = ''
  } = req.query;

  const baseFilter = {};
  if (provider) {
    baseFilter.provider = String(provider).trim().toLowerCase();
  }
  if (courier) {
    const cleanCourier = String(courier).trim();
    if (cleanCourier === '__pending__') {
      baseFilter.courierName = { $in: ['', null] };
    } else {
      baseFilter.courierName = new RegExp(cleanCourier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
  }
  if (fromDate || toDate) {
    baseFilter.createdAt = {};
    if (fromDate) {
      baseFilter.createdAt.$gte = new Date(`${fromDate}T00:00:00.000+05:30`);
    }
    if (toDate) {
      baseFilter.createdAt.$lte = new Date(`${toDate}T23:59:59.999+05:30`);
    }
  }
  if (pickupPending === 'true') {
    baseFilter.isCancelled = { $ne: true };
    baseFilter.pickupScheduledDate = null;
    baseFilter.$and = [
      ...(baseFilter.$and || []),
      {
        $or: [
          { awbCode: { $ne: '' } },
          { ilogisticsRefNo: { $ne: '' } },
          { shipmozoOrderId: { $ne: '' } }
        ]
      }
    ];
  }
  if (search && String(search).trim()) {
    const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const matchingOrders = await Order.find({
      $or: [
        { orderNumber: regex },
        { customerEmail: regex },
        { customerPhone: regex },
        { 'shippingAddress.fullName': regex },
        { 'shippingAddress.city': regex },
        { 'shippingAddress.pincode': regex }
      ]
    }).distinct('_id');

    baseFilter.$and = [
      ...(baseFilter.$and || []),
      {
        $or: [
          { orderNumber: regex },
          { awbCode: regex },
          { ilogisticsRefNo: regex },
          { shipmozoOrderId: regex },
          { shiprocketOrderId: regex },
          { courierName: regex },
          ...(matchingOrders.length ? [{ order: { $in: matchingOrders } }] : [])
        ]
      }
    ];
  }

  const filter = { ...baseFilter };
  if (status) {
    const s = String(status).trim();
    if (/^cancel/i.test(s)) {
      filter.$and = [
        ...(filter.$and || []),
        { $or: [{ isCancelled: true }, { currentStatus: /cancel/i }] }
      ];
    } else if (/^rto$/i.test(s)) {
      filter.currentStatus = /rto|return/i;
    } else {
      filter.currentStatus = new RegExp(`^${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    }
  }

  const [statusAgg, courierNames, cancelledCount, pickupPendingCount] = await Promise.all([
    Shipment.aggregate([
      { $match: baseFilter },
      { $group: { _id: '$currentStatus', count: { $sum: 1 } } }
    ]),
    Shipment.distinct('courierName', { courierName: { $nin: ['', null] } }),
    Shipment.countDocuments({
      ...baseFilter,
      $or: [{ isCancelled: true }, { currentStatus: /cancel/i }]
    }),
    Shipment.countDocuments({
      ...baseFilter,
      isCancelled: { $ne: true },
      pickupScheduledDate: null,
      $or: [
        { awbCode: { $ne: '' } },
        { ilogisticsRefNo: { $ne: '' } },
        { shipmozoOrderId: { $ne: '' } }
      ]
    })
  ]);

  const statusCounts = {};
  let totalAll = 0;
  for (const row of statusAgg) {
    if (row._id) statusCounts[row._id] = row.count;
    totalAll += row.count;
  }
  statusCounts.Cancelled = cancelledCount;

  const metaPayload = {
    statusCounts,
    totalAll,
    pickupPendingCount,
    couriers: courierNames.filter(Boolean).sort((a, b) => a.localeCompare(b))
  };

  const { hasPagination, page, limit, skip } = parsePaginationParams(req.query, 10, 100);
  if (hasPagination) {
    const [shipments, total] = await Promise.all([
      Shipment.find(filter)
        .populate('order', 'orderNumber orderStatus paymentStatus totalAmount shippingAddress customerEmail customerPhone')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Shipment.countDocuments(filter)
    ]);
    return res.json({
      success: true,
      data: {
        items: shipments,
        pagination: buildPaginationMeta(page, limit, total),
        ...metaPayload
      }
    });
  }
  const shipments = await Shipment.find(filter)
    .populate('order', 'orderNumber orderStatus paymentStatus totalAmount shippingAddress customerEmail customerPhone')
    .sort({ createdAt: -1 })
    .limit(150)
    .lean();
  res.json({ success: true, data: shipments, ...metaPayload });
});

export const shipOrderNow = asyncHandler(async (req, res) => {
  const { courierId, weightKg: customWeightKg, dimensionsCm: customDimensions, warehouseId } = req.body || {};
  const order = await Order.findById(req.params.orderId);
  if (!order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  if (order.paymentStatus !== 'paid') {
    throw new AppError('Cannot create shipment for unpaid order', 400, 'ORDER_NOT_PAID');
  }
  if (['Cancelled', 'Failed', 'Refund Requested', 'Refunded', 'Delivered'].includes(order.orderStatus)) {
    throw new AppError(`Cannot create shipment when order status is ${order.orderStatus}`, 400, 'ORDER_NOT_SHIPPABLE');
  }

  const orderItems = await OrderItem.find({ order: order._id })
    .populate('variant')
    .populate('product', 'concentration')
    .lean();

  const calcWeightKg = Math.max(
    0.2,
    orderItems.reduce((sum, i) => sum + ((i.variant?.weightGrams || 250) * i.quantity) / 1000, 0)
  );
  const totalUnits = orderItems.reduce((sum, i) => sum + Number(i.quantity || 1), 0);
  const maxLength = Math.max(14, ...orderItems.map((i) => Number(i.variant?.dimensionsCm?.length || 12)));
  const maxBreadth = Math.max(10, ...orderItems.map((i) => Number(i.variant?.dimensionsCm?.width || 8)));
  const maxHeight = Math.max(16, ...orderItems.map((i) => Number(i.variant?.dimensionsCm?.height || 16)));
  const computedDimensions = {
    length: Number(customDimensions?.length) || maxLength,
    breadth: Number(customDimensions?.breadth) || Math.min(45, maxBreadth * Math.min(3, Math.ceil(totalUnits / 2))),
    height: Number(customDimensions?.height) || maxHeight
  };
  const finalWeightKg = Number(customWeightKg) > 0 ? Number(customWeightKg) : Number(calcWeightKg.toFixed(2));
  const containsAlcoholPerfume = orderItems.some(
    (i) => i.product?.concentration && i.product.concentration !== 'Attar / Perfume Oil'
  );

  const activeProvider =
    env.activeShippingProvider === 'shiprocket'
      ? 'shiprocket'
      : env.activeShippingProvider === 'shipmozo'
      ? 'shipmozo'
      : 'ilogistics';

  let shipment = await Shipment.findOne({ order: order._id });
  if (!shipment) {
    shipment = await Shipment.create({
      order: order._id,
      orderNumber: order.orderNumber,
      provider: activeProvider,
      weightKg: finalWeightKg,
      dimensionsCm: computedDimensions
    });
  } else if (shipment.isCancelled || !shipment.awbCode) {
    shipment.provider = activeProvider;
    shipment.weightKg = finalWeightKg;
    shipment.dimensionsCm = computedDimensions;
    if (shipment.isCancelled) {
      shipment.isCancelled = false;
      shipment.awbCode = '';
      shipment.ilogisticsRefNo = '';
      shipment.shipmozoOrderId = '';
      shipment.shiprocketOrderId = '';
      shipment.shiprocketShipmentId = '';
      shipment.courierCompanyId = undefined;
      shipment.courierName = '';
      shipment.labelUrl = '';
      shipment.manifestUrl = '';
      shipment.trackingUrl = '';
      shipment.pickupScheduledDate = null;
      shipment.deliveredAt = null;
      shipment.lastError = '';
      shipment.currentStatus = 'Pending';
    }
  }

  try {
    const shippingRules = await getShippingSettings();
    if (shipment.provider === 'ilogistics') {
      const runtimeCfg = await getIlogisticsRuntimeConfig();
      const targetWarehouseId = String(warehouseId || runtimeCfg.warehouseId || '').trim();
      if (targetWarehouseId) {
        shipment.ilogisticsWarehouseId = targetWarehouseId;
        if (!runtimeCfg.warehouseId) {
          await Setting.updateOne(
            { key: 'shipping' },
            {
              $set: {
                'value.ilogisticsWarehouseId': targetWarehouseId,
                'value.ilogisticsReturnAddressId': runtimeCfg.returnAddressId || targetWarehouseId
              }
            },
            { upsert: true }
          ).catch(() => {});
          invalidateCachePrefix('settings:');
        }
      }

      let selectedCourierName = String(req.body?.courierName || '').trim();
      let selectedCourierRate = 0;

      if (order.shippingAddress?.pincode) {
        try {
          const rates = await checkIlogisticsRates({
            pickupPincode: runtimeCfg.pickupPincode,
            deliveryPincode: order.shippingAddress.pincode,
            weightGrams: Math.round(shipment.weightKg * 1000),
            orderAmount: order.totalAmount
          });
          const avail = extractIlogisticsCouriers(rates).map((c) => {
            const name = c.logistic_name || c.courier_name || c.name || 'Courier';
            return {
              courierCompanyId: c.logistic_id || c.courier_id || c.id || name,
              courierName: name,
              isSurface: /surface/i.test(String(name)) || /surface/i.test(String(c.service_type || c.mode || '')),
              rate: Number(c.rate ?? c.total_charges ?? c.freight_charge ?? c.charge ?? 0),
              etd: c.delivery_tat || c.estimated_delivery || c.etd || ''
            };
          });
          if (courierId) {
            const chosen = avail.find(
              (c) => String(c.courierCompanyId || '').toLowerCase() === String(courierId).toLowerCase()
            );
            if (chosen) {
              selectedCourierName = chosen.courierName || selectedCourierName || String(courierId);
              selectedCourierRate = Number(chosen.rate || 0) || 0;
            } else if (!selectedCourierName) {
              selectedCourierName = String(courierId);
            }
          } else {
            const preferred = selectPreferredCourier(avail, shippingRules, containsAlcoholPerfume);
            if (preferred) {
              selectedCourierName = preferred.courierName || '';
              selectedCourierRate = Number(preferred.rate || 0) || 0;
            }
          }
        } catch {
          // Proceed with iLogistics automatic courier selection
        }
      }

      if (!shipment.awbCode) {
        const pushRes = await pushIlogisticsOrder({
          order,
          orderItems,
          weightKg: shipment.weightKg,
          dimensionsCm: shipment.dimensionsCm,
          warehouseId: targetWarehouseId,
          returnAddressId: req.body?.returnAddressId || runtimeCfg.returnAddressId,
          courierName: selectedCourierName
        });

        shipment.ilogisticsRefNo = pushRes.refNo || order.orderNumber;
        shipment.ilogisticsWarehouseId = pushRes.pickupWarehouseId || targetWarehouseId;
        shipment.awbCode = pushRes.awbNumber || '';
        shipment.courierName = pushRes.courierName || selectedCourierName || shipment.courierName || '';
        if (selectedCourierRate > 0) {
          shipment.courierRate = selectedCourierRate;
          if (!(order.shippingCostActual > 0)) {
            order.shippingCostActual = selectedCourierRate;
          }
        }
        shipment.currentStatus = shipment.awbCode ? 'AWB Generated' : 'Created on iLogistics';
        shipment.trackingUrl = shipment.awbCode
          ? `https://www.ithinklogistics.com/track-order?awb=${encodeURIComponent(shipment.awbCode)}`
          : '';
        shipment.lastError = '';
        shipment.trackingHistory.push({
          status: shipment.currentStatus,
          activity: `iLogistics AWB assigned: ${shipment.awbCode || 'Pending'} (${shipment.courierName || 'Auto'})`,
          date: new Date()
        });
        await shipment.save();
      }

      if (shipment.awbCode && !shipment.labelUrl) {
        try {
          const labelRes = await getIlogisticsOrderLabel({ awbNumber: shipment.awbCode });
          const labelUrl =
            labelRes?.file_name ||
            labelRes?.data?.file_name ||
            labelRes?.data?.label_url ||
            labelRes?.label_url ||
            '';
          if (labelUrl && typeof labelUrl === 'string' && labelUrl.startsWith('http')) {
            shipment.labelUrl = labelUrl;
            await shipment.save();
          }
        } catch {
          // Label can be fetched cleanly on demand via GET /shipments/:id/label
        }
      }
    } else if (shipment.provider === 'shipmozo') {
      const runtimeCfg = await getShipmozoRuntimeConfig();
      const targetWarehouseId = String(warehouseId || runtimeCfg.warehouseId || '').trim();
      if (targetWarehouseId) shipment.shipmozoWarehouseId = targetWarehouseId;

      if (!shipment.shipmozoOrderId) {
        const pushRes = await pushShipmozoOrder({
          order,
          orderItems,
          weightKg: shipment.weightKg,
          dimensionsCm: shipment.dimensionsCm,
          warehouseId: targetWarehouseId
        });
        const pushed = pushRes?.data || pushRes;
        shipment.shipmozoOrderId = String(pushed?.order_id || pushed?.reference_id || order.orderNumber);
        shipment.currentStatus = 'Created on Shipmozo';
        shipment.lastError = '';
        await shipment.save();
      }

      let selectedCourierId = courierId;
      let selectedCourierRate = 0;
      if (order.shippingAddress?.pincode) {
        try {
          const rates = await checkShipmozoRates({
            deliveryPincode: order.shippingAddress.pincode,
            weightGrams: Math.round(shipment.weightKg * 1000),
            orderAmount: order.totalAmount
          });
          const avail = extractShipmozoCouriers(rates).map((c) => ({
            courierCompanyId: c.courier_id || c.id,
            courierName: c.courier_name || c.name || 'Courier',
            isSurface: /surface/i.test(String(c.courier_name || c.mode || '')),
            rate: Number(c.total_charges || c.freight_charge || c.rate || 0) || 0,
            etd: c.estimated_delivery || c.etd || ''
          }));
          if (selectedCourierId) {
            const chosen = avail.find((c) => String(c.courierCompanyId) === String(selectedCourierId));
            selectedCourierRate = Number(chosen?.rate || 0) || 0;
          } else {
            const preferred = selectPreferredCourier(avail, shippingRules, containsAlcoholPerfume);
            if (preferred?.courierCompanyId) {
              selectedCourierId = preferred.courierCompanyId;
              selectedCourierRate = Number(preferred.rate || 0) || 0;
            }
          }
        } catch {
          // Proceed with Shipmozo auto courier assignment
        }
      }

      if (!shipment.awbCode) {
        const assignRes = await assignShipmozoCourier({
          orderId: shipment.shipmozoOrderId || order.orderNumber,
          courierId: selectedCourierId
        });
        const assignData = assignRes?.data || assignRes || {};
        shipment.awbCode = String(assignData.awb_number || assignData.awb || assignData.awb_code || '');
        if (assignData.courier_id) shipment.courierCompanyId = Number(assignData.courier_id) || undefined;
        shipment.courierName = String(assignData.courier_name || assignData.carrier_name || shipment.courierName || '');
        const realCourierCharge =
          Number(assignData.total_charges || assignData.freight_charge || assignData.shipping_charges || selectedCourierRate || 0) || 0;
        if (realCourierCharge > 0) {
          shipment.courierRate = realCourierCharge;
          if (!(order.shippingCostActual > 0)) {
            order.shippingCostActual = realCourierCharge;
          }
        }
        if (assignData.label_url || assignData.label) {
          shipment.labelUrl = String(assignData.label_url || assignData.label);
        }
        shipment.currentStatus = shipment.awbCode ? 'AWB Generated' : shipment.currentStatus;
        shipment.trackingUrl = shipment.awbCode
          ? `https://shipmozo.com/track/${encodeURIComponent(shipment.awbCode)}`
          : '';
        shipment.trackingHistory.push({
          status: shipment.currentStatus,
          activity: `Shipmozo AWB assigned: ${shipment.awbCode || 'Pending'} (${shipment.courierName || 'Auto'})`,
          date: new Date()
        });
        await shipment.save();
      }

      if (shipment.awbCode && !shipment.pickupScheduledDate) {
        try {
          await scheduleShipmozoPickup({
            orderId: shipment.shipmozoOrderId || order.orderNumber,
            awbNumber: shipment.awbCode
          });
          shipment.pickupScheduledDate = new Date();
          shipment.currentStatus = 'Ready to Ship';
          shipment.lastError = '';
          shipment.trackingHistory.push({
            status: 'Ready to Ship',
            activity: 'Shipmozo pickup scheduled with courier partner',
            date: new Date()
          });
          await shipment.save();
        } catch (pickupErr) {
          shipment.lastError = `Pickup scheduling pending: ${pickupErr?.message || 'Retry from Logistics'}`;
          await shipment.save();
        }
      }

      if (shipment.awbCode && !shipment.labelUrl) {
        try {
          const labelRes = await getShipmozoOrderLabel({
            awbNumber: shipment.awbCode,
            orderId: shipment.shipmozoOrderId || order.orderNumber
          });
          const labelUrl = labelRes?.data?.label_url || labelRes?.data?.label || labelRes?.label_url;
          if (labelUrl && typeof labelUrl === 'string' && labelUrl.startsWith('http')) {
            shipment.labelUrl = labelUrl;
            await shipment.save();
          }
        } catch {
          // Label can be downloaded cleanly on demand via GET /shipments/:id/label
        }
      }
    } else {
      // Legacy Shiprocket flow
      let selectedCourierId = courierId;
      if (!selectedCourierId && order.shippingAddress?.pincode) {
        try {
          const serviceRes = await checkCourierServiceability({
            deliveryPostcode: order.shippingAddress.pincode,
            weightKg: shipment.weightKg
          });
          const available = (serviceRes?.data?.available_courier_companies || []).map((c) => ({
            courierCompanyId: c.courier_company_id,
            courierName: c.courier_name,
            isSurface: Boolean(c.is_surface) || c.mode === 0 || /surface/i.test(String(c.courier_name || '')),
            rate: Number(c.rate || 0) || 0,
            etd: c.etd || ''
          }));
          const preferred = selectPreferredCourier(available, shippingRules, containsAlcoholPerfume);
          if (preferred?.courierCompanyId) {
            selectedCourierId = preferred.courierCompanyId;
          }
        } catch {
          // Fallback
        }
      }

      if (!shipment.shiprocketShipmentId) {
        const srOrder = await createShiprocketAdhocOrder({
          order,
          orderItems,
          weightKg: shipment.weightKg,
          dimensionsCm: shipment.dimensionsCm
        });
        shipment.shiprocketOrderId = String(srOrder.order_id || '');
        shipment.shiprocketShipmentId = String(srOrder.shipment_id || '');
        shipment.currentStatus = 'Created on Shiprocket';
        shipment.lastError = '';
        await shipment.save();
      }

      if (!shipment.awbCode && shipment.shiprocketShipmentId) {
        const awbRes = await generateShiprocketAwb({
          shipmentId: shipment.shiprocketShipmentId,
          courierId: selectedCourierId
        });
        const awbData = awbRes?.response?.data || awbRes?.data || {};
        shipment.awbCode = awbData.awb_code || '';
        shipment.courierCompanyId = awbData.courier_company_id;
        shipment.courierName = awbData.courier_name || '';
        shipment.currentStatus = shipment.awbCode ? 'AWB Generated' : shipment.currentStatus;
        shipment.trackingUrl = shipment.awbCode ? `https://shiprocket.co/tracking/${shipment.awbCode}` : '';
        shipment.trackingHistory.push({
          status: shipment.currentStatus,
          activity: `AWB assigned: ${shipment.awbCode} (${shipment.courierName})`,
          date: new Date()
        });
        await shipment.save();
      }

      if (shipment.awbCode && !shipment.pickupScheduledDate) {
        await scheduleShiprocketPickup({ shipmentId: shipment.shiprocketShipmentId }).catch(() => {});
        shipment.pickupScheduledDate = new Date();
        shipment.currentStatus = 'Ready to Ship';
        await shipment.save();
      }
    }

    const providerLabel =
      shipment.provider === 'ilogistics'
        ? 'iLogistics'
        : shipment.provider === 'shipmozo'
        ? 'Shipmozo'
        : 'Shiprocket';
    order.orderStatus = shipment.awbCode ? 'Ready to Ship' : 'Processing';
    order.statusHistory.push({
      status: order.orderStatus,
      note: `${providerLabel} shipment ${shipment.ilogisticsRefNo || shipment.shipmozoOrderId || shipment.shiprocketShipmentId || ''} | AWB: ${shipment.awbCode || 'Pending'}`,
      updatedBy: req.user._id,
      timestamp: new Date()
    });
    await order.save();

    if (shipment.awbCode) {
      await Promise.allSettled([
        notifyShipmentUpdateWhatsApp(order, shipment),
        sendOrderStatusEmail(order, {
          status: order.orderStatus,
          note: `Your fragrance parcel has been assigned courier ${shipment.courierName || 'partner'} (AWB: ${shipment.awbCode}).`,
          shipment,
          awaitDelivery: false
        })
      ]);
    }

    await recordAuditLog({
      req,
      action: 'SHIP_ORDER',
      resourceType: 'Shipment',
      resourceId: shipment._id,
      summary: `Created ${shipment.provider} shipment & AWB (${shipment.awbCode || 'Pending'}) for ${order.orderNumber}`
    });

    await emitAdminNotification({
      category: 'shipment',
      title: `Shipment Dispatched: ${order.orderNumber}`,
      message: `Partner: ${shipment.provider.toUpperCase()} • Courier: ${shipment.courierName || 'Assigned'} • AWB: ${shipment.awbCode || 'Pending'}`,
      link: '/astar-portal/logistics',
      metadata: { orderId: String(order._id), awbCode: shipment.awbCode, provider: shipment.provider }
    });

    res.json({ success: true, data: shipment });
  } catch (err) {
    shipment.retryCount += 1;
    shipment.lastError = err.message;
    shipment.nextRetryAt = new Date(Date.now() + 15 * 60 * 1000);
    await shipment.save();
    throw err;
  }
});

export const generateShippingDocs = asyncHandler(async (req, res) => {
  const shipment = await Shipment.findById(req.params.id);
  if (!shipment) throw new AppError('Shipment record not found', 404, 'SHIPMENT_NOT_FOUND');

  if (shipment.provider === 'ilogistics') {
    const labelRes = await getIlogisticsOrderLabel({ awbNumber: shipment.awbCode });
    const labelUrl =
      labelRes?.file_name || labelRes?.data?.file_name || labelRes?.data?.label_url || labelRes?.label_url || '';
    if (labelUrl && typeof labelUrl === 'string' && labelUrl.startsWith('http')) {
      shipment.labelUrl = labelUrl;
      await shipment.save();
    }
    return res.json({
      success: true,
      data: shipment,
      rawLabel: labelRes?.isBinaryPdf ? { binaryPdf: true } : labelRes?.data || labelRes
    });
  }

  if (shipment.provider === 'shipmozo') {
    const labelRes = await getShipmozoOrderLabel({
      awbNumber: shipment.awbCode,
      orderId: shipment.shipmozoOrderId || shipment.orderNumber
    });
    const labelUrl = labelRes?.data?.label_url || labelRes?.data?.label || labelRes?.label_url || '';
    if (labelUrl && typeof labelUrl === 'string' && labelUrl.startsWith('http')) {
      shipment.labelUrl = labelUrl;
      await shipment.save();
    }
    return res.json({ success: true, data: shipment, rawLabel: labelRes?.isBinaryPdf ? { binaryPdf: true } : labelRes?.data || labelRes });
  }

  if (!shipment.shiprocketShipmentId) {
    throw new AppError('Shiprocket shipment ID not found', 404, 'SHIPMENT_NOT_FOUND');
  }

  const [labelRes, manifestRes] = await Promise.all([
    generateShiprocketLabel({ shipmentId: shipment.shiprocketShipmentId }),
    generateShiprocketManifest({ shipmentId: shipment.shiprocketShipmentId }).catch(() => null)
  ]);

  shipment.labelUrl = labelRes?.label_url || shipment.labelUrl;
  shipment.manifestUrl = manifestRes?.manifest_url || shipment.manifestUrl;
  await shipment.save();

  res.json({ success: true, data: shipment });
});

export const downloadShipmentLabel = asyncHandler(async (req, res) => {
  const shipment = await Shipment.findById(req.params.id);
  if (!shipment) throw new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND');

  if (shipment.provider === 'ilogistics') {
    const labelRes = await getIlogisticsOrderLabel({ awbNumber: shipment.awbCode });
    if (labelRes?.isBinaryPdf && labelRes.buffer) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="iLogistics-Label-${shipment.orderNumber}.pdf"`);
      return res.send(labelRes.buffer);
    }
    const dataObj = labelRes?.data || labelRes || {};
    const labelUrl =
      labelRes?.file_name || dataObj.file_name || dataObj.label_url || dataObj.url || dataObj.label || shipment.labelUrl || '';
    const base64Pdf = dataObj.label_pdf || dataObj.pdf_base64 || dataObj.base64 || '';

    if (base64Pdf && typeof base64Pdf === 'string') {
      const cleanB64 = base64Pdf.replace(/^data:application\/pdf;base64,/, '');
      const buf = Buffer.from(cleanB64, 'base64');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="iLogistics-Label-${shipment.orderNumber}.pdf"`);
      return res.send(buf);
    }

    if (labelUrl && typeof labelUrl === 'string' && labelUrl.startsWith('http')) {
      shipment.labelUrl = labelUrl;
      await shipment.save();
      return res.json({ success: true, data: { labelUrl } });
    }

    throw new AppError('iLogistics did not return a downloadable label URL yet.', 502, 'ILOGISTICS_LABEL_UNAVAILABLE');
  }

  if (shipment.provider === 'shipmozo') {
    const labelRes = await getShipmozoOrderLabel({
      awbNumber: shipment.awbCode,
      orderId: shipment.shipmozoOrderId || shipment.orderNumber
    });

    if (labelRes?.isBinaryPdf && labelRes.buffer) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="Shipmozo-Label-${shipment.orderNumber}.pdf"`);
      return res.send(labelRes.buffer);
    }

    const dataObj = labelRes?.data || labelRes || {};
    const labelUrl = dataObj.label_url || dataObj.url || dataObj.label || shipment.labelUrl || '';
    const base64Pdf = dataObj.label_pdf || dataObj.pdf_base64 || dataObj.base64 || '';

    if (base64Pdf && typeof base64Pdf === 'string') {
      const cleanB64 = base64Pdf.replace(/^data:application\/pdf;base64,/, '');
      const buf = Buffer.from(cleanB64, 'base64');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="Shipmozo-Label-${shipment.orderNumber}.pdf"`);
      return res.send(buf);
    }

    if (labelUrl && typeof labelUrl === 'string' && labelUrl.startsWith('http')) {
      shipment.labelUrl = labelUrl;
      await shipment.save();
      return res.json({ success: true, data: { labelUrl } });
    }

    throw new AppError('Shipmozo did not return a downloadable label URL yet.', 502, 'SHIPMOZO_LABEL_UNAVAILABLE');
  }

  // Legacy Shiprocket label
  let url = shipment.labelUrl;
  if (!url && shipment.shiprocketShipmentId) {
    const labelRes = await generateShiprocketLabel({ shipmentId: shipment.shiprocketShipmentId });
    url = labelRes?.label_url || '';
    if (url) {
      shipment.labelUrl = url;
      await shipment.save();
    }
  }
  if (!url) throw new AppError('Shipping label URL not available yet', 404, 'LABEL_NOT_FOUND');
  return res.json({ success: true, data: { labelUrl: url } });
});

export const downloadShipmentManifest = asyncHandler(async (req, res) => {
  const shipment = await Shipment.findById(req.params.id);
  if (!shipment) throw new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND');

  if (shipment.provider === 'ilogistics') {
    const manifestRes = await getIlogisticsManifest({ awbNumber: shipment.awbCode });
    if (manifestRes?.isBinaryPdf && manifestRes.buffer) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="iLogistics-Manifest-${shipment.orderNumber}.pdf"`);
      return res.send(manifestRes.buffer);
    }
    const dataObj = manifestRes?.data || manifestRes || {};
    const manifestUrl =
      manifestRes?.file_name || dataObj.file_name || dataObj.manifest_url || dataObj.url || shipment.manifestUrl || '';
    const base64Pdf = dataObj.manifest_pdf || dataObj.pdf_base64 || dataObj.base64 || '';
    if (base64Pdf && typeof base64Pdf === 'string') {
      const buf = Buffer.from(base64Pdf.replace(/^data:application\/pdf;base64,/, ''), 'base64');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="iLogistics-Manifest-${shipment.orderNumber}.pdf"`);
      return res.send(buf);
    }
    if (manifestUrl && typeof manifestUrl === 'string' && manifestUrl.startsWith('http')) {
      shipment.manifestUrl = manifestUrl;
      await shipment.save();
      return res.json({ success: true, data: { manifestUrl } });
    }
    throw new AppError('iLogistics manifest is not available yet.', 502, 'ILOGISTICS_MANIFEST_UNAVAILABLE');
  }

  if (shipment.provider === 'shipmozo') {
    const manifestRes = await getShipmozoManifest({
      awbNumber: shipment.awbCode,
      orderId: shipment.shipmozoOrderId || shipment.orderNumber
    });
    if (manifestRes?.isBinaryPdf && manifestRes.buffer) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="Shipmozo-Manifest-${shipment.orderNumber}.pdf"`);
      return res.send(manifestRes.buffer);
    }
    const dataObj = manifestRes?.data || manifestRes || {};
    const manifestUrl = dataObj.manifest_url || dataObj.url || shipment.manifestUrl || '';
    const base64Pdf = dataObj.manifest_pdf || dataObj.pdf_base64 || dataObj.base64 || '';
    if (base64Pdf && typeof base64Pdf === 'string') {
      const buf = Buffer.from(base64Pdf.replace(/^data:application\/pdf;base64,/, ''), 'base64');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="Shipmozo-Manifest-${shipment.orderNumber}.pdf"`);
      return res.send(buf);
    }
    if (manifestUrl && typeof manifestUrl === 'string' && manifestUrl.startsWith('http')) {
      shipment.manifestUrl = manifestUrl;
      await shipment.save();
      return res.json({ success: true, data: { manifestUrl } });
    }
    throw new AppError('Shipmozo manifest is not available yet.', 502, 'SHIPMOZO_MANIFEST_UNAVAILABLE');
  }

  if (!shipment.manifestUrl) {
    throw new AppError('Manifest URL not available yet', 404, 'MANIFEST_NOT_FOUND');
  }
  return res.json({ success: true, data: { manifestUrl: shipment.manifestUrl } });
});

export const schedulePickupNow = asyncHandler(async (req, res) => {
  const shipment = await Shipment.findById(req.params.id);
  if (!shipment) throw new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND');
  if (shipment.isCancelled) {
    throw new AppError('Cannot schedule pickup for a cancelled shipment', 400, 'SHIPMENT_CANCELLED');
  }
  if (!shipment.awbCode && !shipment.ilogisticsRefNo && !shipment.shipmozoOrderId && !shipment.shiprocketShipmentId) {
    throw new AppError('Generate an AWB before scheduling courier pickup', 400, 'AWB_MISSING');
  }

  if (shipment.provider === 'ilogistics') {
    // iLogistics automatically schedules courier pickup when AWB is assigned via order/add.json; sync manifest if AWB present
    if (shipment.awbCode && !shipment.manifestUrl) {
      const manifestRes = await getIlogisticsManifest({ awbNumber: shipment.awbCode }).catch(() => null);
      const manifestUrl = manifestRes?.file_name || manifestRes?.data?.file_name || manifestRes?.data?.manifest_url;
      if (manifestUrl && typeof manifestUrl === 'string' && manifestUrl.startsWith('http')) {
        shipment.manifestUrl = manifestUrl;
      }
    }
  } else if (shipment.provider === 'shipmozo') {
    await scheduleShipmozoPickup({
      orderId: shipment.shipmozoOrderId || shipment.orderNumber,
      awbNumber: shipment.awbCode || ''
    });
  } else {
    if (!shipment.shiprocketShipmentId) {
      throw new AppError('Shiprocket shipment ID missing', 400, 'SHIPMENT_NOT_FOUND');
    }
    await scheduleShiprocketPickup({ shipmentId: shipment.shiprocketShipmentId });
  }

  shipment.pickupScheduledDate = new Date();
  if (!shipment.deliveredAt) {
    shipment.currentStatus = 'Ready to Ship';
  }
  shipment.lastError = '';
  shipment.trackingHistory.push({
    status: 'Ready to Ship',
    activity: `Pickup scheduled with ${shipment.courierName || shipment.provider}`,
    date: new Date()
  });
  await shipment.save();

  await Order.updateOne(
    { _id: shipment.order, orderStatus: { $in: ['Confirmed', 'Processing', 'Packed'] } },
    {
      $set: { orderStatus: 'Ready to Ship' },
      $push: {
        statusHistory: {
          status: 'Ready to Ship',
          note: `Courier pickup scheduled (AWB: ${shipment.awbCode || 'Pending'})`,
          updatedBy: req.user._id,
          timestamp: new Date()
        }
      }
    }
  );

  await recordAuditLog({
    req,
    action: 'SCHEDULE_PICKUP',
    resourceType: 'Shipment',
    resourceId: shipment._id,
    summary: `Scheduled courier pickup for ${shipment.orderNumber} (AWB: ${shipment.awbCode || 'N/A'})`
  });

  res.json({ success: true, data: shipment });
});

export function extractShipmozoTrackingPayload(trackRes, fallbackStatus = '') {
  const outer = trackRes?.data || trackRes || {};
  const t = outer?.tracking_data || outer;
  const currentStatus =
    t.current_status || t.status || t.shipment_status || t.tracking_status || fallbackStatus || '';
  const eddRaw = t.expected_delivery_date || t.edd || null;
  const scansRaw = Array.isArray(t.scans)
    ? t.scans
    : Array.isArray(t.tracking_history)
    ? t.tracking_history
    : Array.isArray(t.scan_detail)
    ? t.scan_detail
    : Array.isArray(t.history)
    ? t.history
    : null;
  return {
    currentStatus,
    estimatedDeliveryDate: eddRaw ? new Date(eddRaw) : null,
    deliveredAt: null,
    scans: scansRaw
      ? scansRaw.map((a) => ({
          status: a.status || a.activity || a.scan_status || '',
          location: a.location || a.city || '',
          activity: a.activity || a.remark || a.status || '',
          date: a.date || a.timestamp ? new Date(a.date || a.timestamp) : new Date()
        }))
      : null
  };
}

export async function applyCourierTrackingUpdate(
  shipment,
  { currentStatus, estimatedDeliveryDate = null, deliveredAt = null, scans = null, sourceLabel = 'Courier sync' } = {}
) {
  if (currentStatus) {
    shipment.currentStatus = String(currentStatus);
  }
  if (estimatedDeliveryDate) {
    shipment.estimatedDeliveryDate = estimatedDeliveryDate;
  }
  if (Array.isArray(scans)) {
    shipment.trackingHistory = scans;
  }

  const classification = classifyShiprocketStatus(shipment.currentStatus);
  if (classification.mappedOrderStatus === 'Delivered' || deliveredAt) {
    shipment.deliveredAt = deliveredAt || shipment.deliveredAt || new Date();
  }
  await shipment.save();

  if (classification.mappedOrderStatus) {
    const existingOrder = await Order.findById(shipment.order);
    if (
      existingOrder &&
      existingOrder.orderStatus !== classification.mappedOrderStatus &&
      !['Cancelled', 'Refunded'].includes(existingOrder.orderStatus)
    ) {
      existingOrder.orderStatus = classification.mappedOrderStatus;
      existingOrder.statusHistory.push({
        status: classification.mappedOrderStatus,
        note: `${sourceLabel}: ${shipment.currentStatus}`,
        timestamp: new Date()
      });
      await existingOrder.save();
      await Promise.allSettled([
        notifyShipmentUpdateWhatsApp(existingOrder, shipment),
        sendOrderStatusEmail(existingOrder, {
          status: classification.mappedOrderStatus,
          shipment,
          awaitDelivery: false
        })
      ]);
    }
  } else if (classification.isNegativeOutcome) {
    await Order.updateOne(
      { _id: shipment.order },
      {
        $push: {
          statusHistory: {
            status: shipment.currentStatus,
            note: `Courier exception (${classification.deliveryOutcome}): ${shipment.currentStatus}`,
            timestamp: new Date()
          }
        }
      }
    );
  }

  return shipment;
}

export function extractIlogisticsTrackingPayload(trackRes, awbNumber = '', fallbackStatus = '') {
  const dataNode = trackRes?.data;
  let t = null;
  if (dataNode && typeof dataNode === 'object') {
    if (Array.isArray(dataNode)) {
      t = dataNode[0] || null;
    } else if (awbNumber && dataNode[awbNumber]) {
      t = dataNode[awbNumber];
    } else if (dataNode.tracking_data) {
      t = dataNode.tracking_data;
    } else if (dataNode.current_status || dataNode.awb_no || dataNode.scan_details) {
      t = dataNode;
    } else {
      const firstVal = Object.values(dataNode).find((v) => v && typeof v === 'object');
      t = firstVal || null;
    }
  }
  t = t || trackRes || {};
  const currentStatus =
    t.current_status || t.status || t.last_scan_status || t.shipment_status || fallbackStatus || '';
  const eddRaw = t.expected_delivery_date || t.edd || t.promised_delivery_date || null;
  const scansRaw = Array.isArray(t.scan_details)
    ? t.scan_details
    : Array.isArray(t.scans)
    ? t.scans
    : Array.isArray(t.tracking_history)
    ? t.tracking_history
    : null;
  return {
    currentStatus,
    estimatedDeliveryDate: eddRaw && !Number.isNaN(new Date(eddRaw).getTime()) ? new Date(eddRaw) : null,
    deliveredAt: null,
    scans: scansRaw
      ? scansRaw.map((a) => ({
          status: a.status || a.scan_status || a.activity || '',
          location: a.location || a.city || a.scan_location || '',
          activity: a.remark || a.activity || a.status || '',
          date: a.date_time || a.date || a.timestamp ? new Date(a.date_time || a.date || a.timestamp) : new Date()
        }))
      : null
  };
}

export const syncShipmentTracking = asyncHandler(async (req, res) => {
  const shipment = await Shipment.findById(req.params.id);
  if (!shipment) throw new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND');
  if (!shipment.awbCode && !shipment.ilogisticsRefNo && !shipment.shipmozoOrderId && !shipment.shiprocketShipmentId) {
    throw new AppError('AWB or courier order reference not assigned yet', 400, 'AWB_MISSING');
  }

  if (shipment.provider === 'ilogistics') {
    const trackRes = await trackIlogisticsOrder({ awbNumber: shipment.awbCode });
    const parsed = extractIlogisticsTrackingPayload(trackRes, shipment.awbCode, shipment.currentStatus);
    await applyCourierTrackingUpdate(shipment, {
      ...parsed,
      sourceLabel: 'iLogistics sync'
    });
  } else if (shipment.provider === 'shipmozo') {
    const trackRes = await trackShipmozoOrder({
      awbNumber: shipment.awbCode,
      orderId: shipment.shipmozoOrderId || shipment.orderNumber
    });
    const parsed = extractShipmozoTrackingPayload(trackRes, shipment.currentStatus);
    await applyCourierTrackingUpdate(shipment, {
      ...parsed,
      sourceLabel: 'Shipmozo sync'
    });
  } else {
    if (!shipment.awbCode) {
      throw new AppError('AWB code not assigned yet', 400, 'AWB_MISSING');
    }
    const trackData = await trackShiprocketAwb(shipment.awbCode);
    const tracking = trackData?.tracking_data;
    const latest = tracking?.shipment_track?.[0];
    const scans = Array.isArray(tracking?.shipment_track_activities)
      ? tracking.shipment_track_activities.map((a) => ({
          status: a['sr-status-label'] || a.activity,
          location: a.location || '',
          activity: a.activity || '',
          date: a.date ? new Date(a.date) : new Date()
        }))
      : null;
    await applyCourierTrackingUpdate(shipment, {
      currentStatus: latest?.current_status || shipment.currentStatus,
      estimatedDeliveryDate: latest?.edd ? new Date(latest.edd) : shipment.estimatedDeliveryDate,
      deliveredAt: latest?.delivered_date ? new Date(latest.delivered_date) : null,
      scans,
      sourceLabel: 'Shiprocket sync'
    });
  }

  await emitAdminNotification({
    category: 'shipment',
    title: `Tracking Updated: ${shipment.orderNumber}`,
    message: `Status: ${shipment.currentStatus}${shipment.awbCode ? ` (AWB ${shipment.awbCode})` : ''}`,
    link: '/astar-portal/logistics',
    metadata: { shipmentId: String(shipment._id), currentStatus: shipment.currentStatus }
  });

  res.json({ success: true, data: shipment });
});

export const cancelShipment = asyncHandler(async (req, res) => {
  const shipment = await Shipment.findById(req.params.id);
  if (!shipment) throw new AppError('Shipment not found', 404, 'SHIPMENT_NOT_FOUND');

  if (shipment.provider === 'ilogistics') {
    await cancelIlogisticsOrder({ awbNumber: shipment.awbCode });
  } else if (shipment.provider === 'shipmozo') {
    await cancelShipmozoOrder({
      orderId: shipment.shipmozoOrderId || shipment.orderNumber,
      awbNumber: shipment.awbCode || ''
    });
  } else {
    if (!shipment.shiprocketOrderId) {
      throw new AppError('Shiprocket order ID missing', 404, 'SHIPMENT_NOT_FOUND');
    }
    await cancelShiprocketOrder([Number(shipment.shiprocketOrderId)]);
  }

  shipment.isCancelled = true;
  shipment.currentStatus = 'Cancelled';
  await shipment.save();

  await recordAuditLog({
    req,
    action: 'CANCEL_SHIPMENT',
    resourceType: 'Shipment',
    resourceId: shipment._id,
    summary: `Cancelled ${shipment.provider} shipment ${shipment.awbCode || shipment.shipmozoOrderId || shipment.shiprocketOrderId}`
  });

  res.json({ success: true, data: shipment });
});
