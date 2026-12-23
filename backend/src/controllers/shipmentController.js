import { Order, OrderItem, Shipment } from '../models/index.js';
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
import { recordAuditLog } from '../services/auditService.js';
import { notifyShipmentUpdateWhatsApp } from '../services/whatsappService.js';
import { sendOrderStatusEmail } from '../services/emailService.js';
import { calculateShippingCharge, getShippingSettings } from '../services/shippingRuleService.js';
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
  let shiprocketLive = false;
  if (env.isShiprocketConfigured && cleanPincode) {
    try {
      const sr = await checkCourierServiceability({
        deliveryPostcode: cleanPincode,
        weightKg: Math.max(0.2, (Number(weightGrams) || 300) / 1000)
      });
      shiprocketLive = true;
      couriers = (sr?.data?.available_courier_companies || []).slice(0, 4).map((c) => ({
        courierCompanyId: c.courier_company_id,
        courierName: c.courier_name,
        isSurface: Boolean(c.is_surface) || c.mode === 0 || /surface/i.test(String(c.courier_name || '')),
        rate: c.rate,
        etd: c.etd,
        estimatedDays: c.estimated_delivery_days
      }));
    } catch {
      // Fallback to rule calculation if Shiprocket API temporarily errors
    }
  }

  res.json({
    success: true,
    data: {
      shippingCharge: charge,
      freeShippingThreshold: rules.freeShippingThreshold,
      amountForFreeShipping:
        rules.freeShippingThreshold > 0
          ? Math.max(0, Number((rules.freeShippingThreshold - (Number(subtotal) || 0)).toFixed(2)))
          : 0,
      shiprocketConfigured: env.isShiprocketConfigured,
      shiprocketLive,
      estimatedDispatch: 'Within 24 business hours (IST)',
      estimatedDelivery: couriers[0]?.etd || '2–5 business days across India',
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
  const data = await checkCourierServiceability({
    deliveryPostcode: cleanPincode,
    weightKg
  });
  res.json({ success: true, data });
});

export const listShipmentsAdmin = asyncHandler(async (req, res) => {
  const { hasPagination, page, limit, skip } = parsePaginationParams(req.query, 20, 100);
  if (hasPagination) {
    const [shipments, total] = await Promise.all([
      Shipment.find()
        .populate('order', 'orderNumber orderStatus paymentStatus totalAmount shippingAddress')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Shipment.countDocuments()
    ]);
    return res.json({
      success: true,
      data: { items: shipments, pagination: buildPaginationMeta(page, limit, total) }
    });
  }
  const shipments = await Shipment.find()
    .populate('order', 'orderNumber orderStatus paymentStatus totalAmount shippingAddress')
    .sort({ createdAt: -1 })
    .limit(150)
    .lean();
  res.json({ success: true, data: shipments });
});

export const shipOrderNow = asyncHandler(async (req, res) => {
  const { courierId } = req.body || {};
  const order = await Order.findById(req.params.orderId);
  if (!order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  if (order.paymentStatus !== 'paid') {
    throw new AppError('Cannot create shipment for unpaid order', 400, 'ORDER_NOT_PAID');
  }

  const orderItems = await OrderItem.find({ order: order._id })
    .populate('variant')
    .populate('product', 'concentration')
    .lean();
  const totalWeightKg = Math.max(
    0.2,
    orderItems.reduce((sum, i) => sum + ((i.variant?.weightGrams || 250) * i.quantity) / 1000, 0)
  );
  const totalUnits = orderItems.reduce((sum, i) => sum + Number(i.quantity || 1), 0);
  const maxLength = Math.max(14, ...orderItems.map((i) => Number(i.variant?.dimensionsCm?.length || 12)));
  const maxBreadth = Math.max(10, ...orderItems.map((i) => Number(i.variant?.dimensionsCm?.width || 8)));
  const maxHeight = Math.max(16, ...orderItems.map((i) => Number(i.variant?.dimensionsCm?.height || 16)));
  const computedDimensions = {
    length: maxLength,
    breadth: Math.min(45, maxBreadth * Math.min(3, Math.ceil(totalUnits / 2))),
    height: maxHeight
  };
  const containsAlcoholPerfume = orderItems.some(
    (i) => i.product?.concentration && i.product.concentration !== 'Attar / Perfume Oil'
  );

  let shipment = await Shipment.findOne({ order: order._id });
  if (!shipment) {
    shipment = await Shipment.create({
      order: order._id,
      orderNumber: order.orderNumber,
      weightKg: Number(totalWeightKg.toFixed(2)),
      dimensionsCm: computedDimensions
    });
  } else if (!shipment.shiprocketShipmentId) {
    shipment.weightKg = Number(totalWeightKg.toFixed(2));
    shipment.dimensionsCm = computedDimensions;
  }

  let selectedCourierId = courierId;
  if (!selectedCourierId && containsAlcoholPerfume && order.shippingAddress?.pincode) {
    try {
      const serviceRes = await checkCourierServiceability({
        deliveryPostcode: order.shippingAddress.pincode,
        weightKg: shipment.weightKg
      });
      const available = serviceRes?.data?.available_courier_companies || [];
      const surfaceCourier = available.find(
        (c) => Boolean(c.is_surface) || c.mode === 0 || /surface/i.test(String(c.courier_name || ''))
      );
      if (surfaceCourier?.courier_company_id) {
        selectedCourierId = surfaceCourier.courier_company_id;
      }
    } catch {
      // Fallback to Shiprocket default courier selection if pre-check fails
    }
  }

  try {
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

    order.orderStatus = shipment.awbCode ? 'Ready to Ship' : 'Processing';
    order.statusHistory.push({
      status: order.orderStatus,
      note: `Shiprocket shipment ${shipment.shiprocketShipmentId} | AWB: ${shipment.awbCode || 'Pending'}`,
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
      summary: `Created Shiprocket shipment & AWB (${shipment.awbCode}) for ${order.orderNumber}`
    });

    await emitAdminNotification({
      category: 'shipment',
      title: `Shipment Dispatched: ${order.orderNumber}`,
      message: `Courier: ${shipment.courierName || 'Assigned'} • AWB: ${shipment.awbCode || 'Pending'}`,
      link: '/astar-portal/logistics',
      metadata: { orderId: String(order._id), awbCode: shipment.awbCode }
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
  if (!shipment?.shiprocketShipmentId) {
    throw new AppError('Shiprocket shipment ID not found', 404, 'SHIPMENT_NOT_FOUND');
  }

  const [labelRes, manifestRes] = await Promise.all([
    generateShiprocketLabel({ shipmentId: shipment.shiprocketShipmentId }),
    generateShiprocketManifest({ shipmentId: shipment.shiprocketShipmentId }).catch(() => null)
  ]);

  shipment.labelUrl = labelRes?.label_url || shipment.labelUrl;
  shipment.manifestUrl = manifestRes?.manifest_url || shipment.manifestUrl;
  await shipment.save();

  await emitAdminNotification({
    category: 'shipment',
    title: `Tracking Updated: ${shipment.orderNumber}`,
    message: `Status: ${shipment.currentStatus}${shipment.awbCode ? ` (AWB ${shipment.awbCode})` : ''}`,
    link: '/astar-portal/logistics',
    metadata: { shipmentId: String(shipment._id), currentStatus: shipment.currentStatus }
  });

  res.json({ success: true, data: shipment });
});

export const syncShipmentTracking = asyncHandler(async (req, res) => {
  const shipment = await Shipment.findById(req.params.id);
  if (!shipment?.awbCode) {
    throw new AppError('AWB code not assigned yet', 400, 'AWB_MISSING');
  }

  const trackData = await trackShiprocketAwb(shipment.awbCode);
  const tracking = trackData?.tracking_data;
  if (tracking?.shipment_track?.[0]) {
    const latest = tracking.shipment_track[0];
    shipment.currentStatus = latest.current_status || shipment.currentStatus;
    shipment.estimatedDeliveryDate = latest.edd ? new Date(latest.edd) : shipment.estimatedDeliveryDate;
    if (latest.delivered_date) shipment.deliveredAt = new Date(latest.delivered_date);
  }
  if (Array.isArray(tracking?.shipment_track_activities)) {
    shipment.trackingHistory = tracking.shipment_track_activities.map((a) => ({
      status: a['sr-status-label'] || a.activity,
      location: a.location || '',
      activity: a.activity || '',
      date: a.date ? new Date(a.date) : new Date()
    }));
  }
  await shipment.save();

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
  if (!shipment?.shiprocketOrderId) {
    throw new AppError('Shiprocket order ID missing', 404, 'SHIPMENT_NOT_FOUND');
  }
  await cancelShiprocketOrder([Number(shipment.shiprocketOrderId)]);
  shipment.isCancelled = true;
  shipment.currentStatus = 'Cancelled';
  await shipment.save();

  await recordAuditLog({
    req,
    action: 'CANCEL_SHIPMENT',
    resourceType: 'Shipment',
    resourceId: shipment._id,
    summary: `Cancelled shipment ${shipment.awbCode || shipment.shiprocketOrderId}`
  });

  res.json({ success: true, data: shipment });
});
