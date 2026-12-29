import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { Setting } from '../models/index.js';
import { AppError } from '../utils/AppError.js';

function formatIlogisticsDateTime(dateInput = new Date()) {
  const d = new Date(dateInput);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(d);
  const get = (type) => parts.find((p) => p.type === type)?.value || '00';
  return `${get('day')}-${get('month')}-${get('year')} ${get('hour')}:${get('minute')}:${get('second')}`;
}

function getIlogisticsAuth() {
  if (!env.isIlogisticsConfigured) {
    throw new AppError(
      'iLogistics credentials are not configured. Set ILOGISTICS_ACCESS_TOKEN and ILOGISTICS_SECRET_KEY.',
      503,
      'ILOGISTICS_NOT_CONFIGURED'
    );
  }
  return {
    access_token: env.ILOGISTICS_ACCESS_TOKEN,
    secret_key: env.ILOGISTICS_SECRET_KEY
  };
}

export async function getIlogisticsRuntimeConfig() {
  const shippingDoc = await Setting.findOne({ key: 'shipping' }).lean().catch(() => null);
  const val = shippingDoc?.value || {};
  const warehouseId = String(
    val.ilogisticsWarehouseId || val.shipmozoWarehouseId || env.ILOGISTICS_WAREHOUSE_ID || ''
  ).trim();
  const returnAddressId = String(
    val.ilogisticsReturnAddressId || env.ILOGISTICS_RETURN_ADDRESS_ID || warehouseId || ''
  ).trim();
  return {
    warehouseId,
    returnAddressId,
    pickupPincode: String(val.pickupPincode || env.ILOGISTICS_PICKUP_PINCODE || '395006').trim()
  };
}

async function ilogisticsRequest(path, payloadData = {}) {
  const auth = getIlogisticsAuth();
  const base = env.ILOGISTICS_BASE_URL.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${base}${cleanPath}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      data: {
        ...auth,
        ...payloadData
      }
    }),
    signal: AbortSignal.timeout(15000)
  });

  const contentType = String(res.headers.get('content-type') || '').toLowerCase();
  if (res.ok && (contentType.includes('application/pdf') || contentType.includes('octet-stream'))) {
    const buffer = Buffer.from(await res.arrayBuffer());
    return { isBinaryPdf: true, buffer, contentType };
  }

  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { rawText: text };
  }

  const isError =
    !res.ok ||
    String(data?.status || '').toLowerCase() === 'error' ||
    String(data?.status || '').toLowerCase() === 'fail';

  if (isError) {
    const detail =
      typeof data?.data === 'string'
        ? data.data
        : data?.html_message || data?.message || data?.error || `iLogistics request failed (${res.status})`;
    logger.warn('iLogistics API rejected or errored', {
      path: cleanPath,
      status: res.status,
      detail
    });
    throw new AppError(`iLogistics: ${detail}`, 502, 'ILOGISTICS_API_ERROR', data);
  }

  return data;
}

export function extractIlogisticsCouriers(ratesRes) {
  const rawList = Array.isArray(ratesRes?.data)
    ? ratesRes.data
    : Array.isArray(ratesRes?.data?.rates)
    ? ratesRes.data.rates
    : [];
  return rawList.filter((c) => c && (c.pickup !== 'N') && (c.prepaid !== 'N'));
}

export async function checkIlogisticsRates({
  pickupPincode,
  deliveryPincode,
  weightGrams = 400,
  orderAmount = 500,
  paymentType = 'PREPAID',
  lengthCm = 14,
  breadthCm = 10,
  heightCm = 18
}) {
  const cfg = await getIlogisticsRuntimeConfig();
  return ilogisticsRequest('/rate/check.json', {
    from_pincode: String(pickupPincode || cfg.pickupPincode || '395006'),
    to_pincode: String(deliveryPincode),
    shipping_length_cms: String(Math.round(lengthCm || 14)),
    shipping_width_cms: String(Math.round(breadthCm || 10)),
    shipping_height_cms: String(Math.round(heightCm || 18)),
    shipping_weight_kg: String(Math.max(0.2, Number((Number(weightGrams || 400) / 1000).toFixed(2)))),
    order_type: 'Forward',
    payment_method: paymentType === 'COD' ? 'COD' : 'Prepaid',
    product_mrp: String(Math.max(100, Math.round(Number(orderAmount || 500))))
  });
}

export async function getIlogisticsWarehouse(warehouseId) {
  if (!warehouseId) return null;
  return ilogisticsRequest('/warehouse/get.json', {
    warehouse_id: String(warehouseId).trim()
  });
}

export async function getIlogisticsAccountStatus() {
  if (!env.isIlogisticsConfigured) {
    return {
      configured: false,
      verified: false,
      message: 'iLogistics access token and secret key are not configured.',
      warehouses: []
    };
  }

  const runtime = await getIlogisticsRuntimeConfig();
  try {
    // Verify API token + secret using live rate check
    const rateRes = await checkIlogisticsRates({
      pickupPincode: runtime.pickupPincode || '395006',
      deliveryPincode: '400001',
      weightGrams: 500,
      orderAmount: 999
    });
    const couriers = extractIlogisticsCouriers(rateRes);
    const warehouses = [];
    let warehouseVerified = false;
    let warehouseNote = '';

    if (runtime.warehouseId) {
      try {
        const whRes = await getIlogisticsWarehouse(runtime.warehouseId);
        const rawWh = whRes?.data;
        if (Array.isArray(rawWh)) warehouses.push(...rawWh);
        else if (rawWh && typeof rawWh === 'object') warehouses.push(rawWh);
        warehouseVerified = warehouses.length > 0;
      } catch (whErr) {
        warehouseNote = whErr?.message || 'Invalid Warehouse ID';
      }
    }

    const message = !runtime.warehouseId
      ? `Connected (${couriers.length} couriers live) — Enter your iLogistics Pickup Warehouse ID below to book AWBs`
      : warehouseVerified
      ? `Connected & Warehouse #${runtime.warehouseId} Verified (${couriers.length} couriers live)`
      : `API Connected (${couriers.length} couriers live) • Warehouse note: ${warehouseNote}`;

    return {
      configured: true,
      verified: couriers.length > 0,
      warehouseVerified,
      message,
      warehouses
    };
  } catch (err) {
    return {
      configured: true,
      verified: false,
      message: err?.message || 'Unable to reach iLogistics API',
      warehouses: []
    };
  }
}

function normalizePreferredCourierSlug(nameOrId = '') {
  const s = String(nameOrId || '').trim().toLowerCase();
  if (!s) return '';
  if (s.includes('delhivery')) return 'delhivery';
  if (s.includes('bluedart') || s.includes('blue dart')) return 'bluedart';
  if (s.includes('xpressbees')) return 'xpressbees';
  if (s.includes('ecom')) return 'ecom';
  if (s.includes('ekart')) return 'ekart';
  if (s.includes('shadowfax')) return 'shadowfax';
  if (s.includes('maruti')) return 'maruti';
  if (s.includes('dtdc')) return 'dtdc';
  if (s.includes('amazon')) return 'amazon';
  if (s.includes('fedex')) return 'fedex';
  return s.replace(/\s+(surface|air|express)$/i, '').trim();
}

export async function pushIlogisticsOrder({
  order,
  orderItems = [],
  weightKg = 0.4,
  dimensionsCm,
  warehouseId,
  returnAddressId,
  courierName = ''
}) {
  const cfg = await getIlogisticsRuntimeConfig();
  const effectivePickupId = String(warehouseId || cfg.warehouseId || '').trim();
  const effectiveReturnId = String(returnAddressId || cfg.returnAddressId || effectivePickupId || '').trim();

  if (!effectivePickupId) {
    throw new AppError(
      'Enter your iLogistics Pickup Warehouse ID in Admin → Delivery Rules before booking an AWB.',
      400,
      'ILOGISTICS_WAREHOUSE_REQUIRED'
    );
  }

  const phone = String(order.customerPhone || order.shippingAddress?.phone || '').replace(/\D/g, '').slice(-10);
  const preferredLogistics = normalizePreferredCourierSlug(courierName);

  const shipmentPayload = {
    waybill: '',
    order: order.orderNumber,
    sub_order: '',
    order_date: formatIlogisticsDateTime(order.placedAt || Date.now()),
    total_amount: String(Number(order.totalAmount || 0).toFixed(2)),
    name: order.shippingAddress?.fullName || 'Customer',
    company_name: 'Customer',
    add: order.shippingAddress?.line1 || '',
    add2: order.shippingAddress?.line2 || order.shippingAddress?.landmark || '',
    add3: '',
    pin: String(order.shippingAddress?.pincode || ''),
    city: order.shippingAddress?.city || '',
    state: order.shippingAddress?.state || '',
    country: 'India',
    phone,
    alt_phone: '',
    email: order.customerEmail || '',
    is_billing_same_as_shipping: 'yes',
    billing_name: order.shippingAddress?.fullName || 'Customer',
    billing_company_name: 'Customer',
    billing_add: order.shippingAddress?.line1 || '',
    billing_add2: order.shippingAddress?.line2 || '',
    billing_add3: '',
    billing_pin: String(order.shippingAddress?.pincode || ''),
    billing_city: order.shippingAddress?.city || '',
    billing_state: order.shippingAddress?.state || '',
    billing_country: 'India',
    billing_phone: phone,
    billing_alt_phone: '',
    billing_email: order.customerEmail || '',
    shipping_mode: 'Surface',
    payment_mode: 'Prepaid',
    sub_total: String(Number(order.subtotal || order.totalAmount || 0).toFixed(2)),
    shipping_charges: String(Number(order.shippingCharge || 0).toFixed(2)),
    giftwrap_charges: '0.00',
    transaction_charges: '0.00',
    total_discount: String(Number(order.discountAmount || 0).toFixed(2)),
    first_attemp_discount: '0.00',
    cod_charges: '0.00',
    advance_amount: '0.00',
    cod_amount: '0.00',
    weight: String(Math.max(0.2, Number(weightKg || 0.4)).toFixed(2)),
    shipment_length: String(Math.round(dimensionsCm?.length || 14)),
    shipment_width: String(Math.round(dimensionsCm?.breadth || 10)),
    shipment_height: String(Math.round(dimensionsCm?.height || 18)),
    reseller_name: '',
    eway_bill_number: '',
    gst_number: '',
    what3words: '',
    return_address_id: String(effectiveReturnId || effectivePickupId),
    api_source: '0',
    store_id: '',
    products: orderItems.map((item) => ({
      product_name: `${item.brandName} ${item.productName} (${item.sizeLabel})`,
      product_sku: item.sku || String(item.variant?._id || item.variant || 'ASTAR-SKU'),
      product_quantity: String(Number(item.quantity || 1)),
      product_price: String(Number(item.unitSellingPrice || 0).toFixed(2)),
      product_tax_rate: String(order.gstEnabled ? Number(order.taxRate || 18) : 0),
      product_hsn_code: '33030050',
      product_discount: '0.00',
      product_img_url: item.imageUrl ? String(item.imageUrl) : ''
    }))
  };

  const res = await ilogisticsRequest('/order/add.json', {
    pickup_address_id: String(effectivePickupId),
    return_address_id: String(effectiveReturnId || effectivePickupId),
    ...(preferredLogistics ? { logistics: preferredLogistics } : {}),
    s_type: '',
    order_type: '',
    shipments: [shipmentPayload]
  });

  // iThink Logistics API v3 returns either data["1"] or data[0] or direct object
  const dataNode = res?.data;
  const entry =
    (dataNode && typeof dataNode === 'object' && !Array.isArray(dataNode)
      ? dataNode['1'] || dataNode['0'] || Object.values(dataNode)[0]
      : Array.isArray(dataNode)
      ? dataNode[0]
      : null) || {};

  if (String(entry?.status || '').toLowerCase() === 'error') {
    throw new AppError(`iLogistics: ${entry?.remark || entry?.message || 'Order creation failed'}`, 502, 'ILOGISTICS_API_ERROR', res);
  }

  return {
    raw: res,
    awbNumber: String(entry?.waybill || entry?.awb_no || entry?.awb || ''),
    refNo: String(entry?.refnum || entry?.ref_no || entry?.order || order.orderNumber),
    courierName: String(entry?.logistic_name || courierName || ''),
    pickupWarehouseId: effectivePickupId
  };
}

export async function getIlogisticsOrderLabel({ awbNumber, pageSize = 'A6' }) {
  if (!awbNumber) {
    throw new AppError('AWB number is required to fetch iLogistics shipping label.', 400, 'AWB_MISSING');
  }
  return ilogisticsRequest('/shipping/label.json', {
    awb_numbers: String(awbNumber),
    page_size: String(pageSize || 'A6'),
    display_cod_prepaid: '1',
    display_shipper_mobile: '1',
    display_shipper_address: '1'
  });
}

export async function getIlogisticsManifest({ awbNumber }) {
  if (!awbNumber) {
    throw new AppError('AWB number is required to fetch iLogistics manifest.', 400, 'AWB_MISSING');
  }
  return ilogisticsRequest('/shipping/manifest.json', {
    awb_numbers: String(awbNumber)
  });
}

export async function trackIlogisticsOrder({ awbNumber }) {
  if (!awbNumber) {
    throw new AppError('AWB number is required for iLogistics tracking.', 400, 'AWB_MISSING');
  }
  return ilogisticsRequest('/order/track.json', {
    awb_number_list: String(awbNumber)
  });
}

export async function cancelIlogisticsOrder({ awbNumber }) {
  if (!awbNumber) {
    throw new AppError('AWB number is required to cancel an iLogistics shipment.', 400, 'AWB_MISSING');
  }
  return ilogisticsRequest('/order/cancel.json', {
    awb_numbers: String(awbNumber)
  });
}
