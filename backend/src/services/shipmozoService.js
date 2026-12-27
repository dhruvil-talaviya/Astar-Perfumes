import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { Setting } from '../models/index.js';
import { AppError } from '../utils/AppError.js';

function getShipmozoHeaders() {
  if (!env.isShipmozoConfigured) {
    throw new AppError(
      'Shipmozo credentials are not configured. Set SHIPMOZO_PUBLIC_KEY and SHIPMOZO_PRIVATE_KEY.',
      503,
      'SHIPMOZO_NOT_CONFIGURED'
    );
  }
  return {
    'public-key': env.SHIPMOZO_PUBLIC_KEY,
    'private-key': env.SHIPMOZO_PRIVATE_KEY,
    'Content-Type': 'application/json'
  };
}

export async function getShipmozoRuntimeConfig() {
  const shippingDoc = await Setting.findOne({ key: 'shipping' }).lean().catch(() => null);
  const val = shippingDoc?.value || {};
  return {
    warehouseId: String(val.shipmozoWarehouseId || env.SHIPMOZO_WAREHOUSE_ID || '').trim(),
    pickupPincode: String(val.pickupPincode || env.SHIPMOZO_PICKUP_PINCODE || '400001').trim()
  };
}

async function shipmozoRequest(path, { method = 'GET', query, body, rawBinary = false } = {}) {
  const base = env.SHIPMOZO_BASE_URL.replace(/\/+$/, '');
  const qs = query ? `?${new URLSearchParams(query).toString()}` : '';
  const url = `${base}${path}${qs}`;

  const res = await fetch(url, {
    method,
    headers: getShipmozoHeaders(),
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15000)
  });

  const contentType = String(res.headers.get('content-type') || '').toLowerCase();
  if (rawBinary && res.ok && (contentType.includes('application/pdf') || contentType.includes('octet-stream'))) {
    const buf = Buffer.from(await res.arrayBuffer());
    return { isBinaryPdf: true, buffer: buf, contentType };
  }

  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { rawText: text };
  }

  const failedResult = data?.result === '0' || data?.result === 0 || data?.success === false;
  if (!res.ok || failedResult) {
    const msg = data?.message || data?.error || `Shipmozo request failed (${res.status})`;
    const isKycPending = /under verification|kyc|not verified/i.test(String(msg));
    logger.warn('Shipmozo API rejected or errored', {
      path,
      status: res.status,
      result: data?.result,
      message: msg
    });
    throw new AppError(
      `Shipmozo: ${msg}`,
      isKycPending ? 409 : 502,
      isKycPending ? 'SHIPMOZO_KYC_PENDING' : 'SHIPMOZO_API_ERROR',
      data
    );
  }

  return data;
}

export async function getShipmozoWarehouses() {
  return shipmozoRequest('/get-warehouses', { method: 'GET' });
}

export async function getShipmozoAccountStatus() {
  if (!env.isShipmozoConfigured) {
    return {
      configured: false,
      verified: false,
      message: 'Shipmozo API keys not configured in environment.',
      warehouses: []
    };
  }
  const base = env.SHIPMOZO_BASE_URL.replace(/\/+$/, '');
  try {
    const res = await fetch(`${base}/get-warehouses`, {
      method: 'GET',
      headers: getShipmozoHeaders(),
      signal: AbortSignal.timeout(10000)
    });
    const data = await res.json().catch(() => ({}));
    const ok = res.ok && data?.result !== '0' && data?.result !== 0 && data?.success !== false;
    const warehouses = Array.isArray(data?.data) ? data.data : [];
    return {
      configured: true,
      verified: ok,
      message: data?.message || (ok ? 'Connected' : 'Verification pending'),
      warehouses
    };
  } catch (err) {
    return {
      configured: true,
      verified: false,
      message: err?.message || 'Unable to reach Shipmozo API',
      warehouses: []
    };
  }
}

export function extractShipmozoCouriers(ratesRes) {
  if (!ratesRes) return [];
  if (Array.isArray(ratesRes?.data)) return ratesRes.data;
  if (Array.isArray(ratesRes?.data?.available_couriers)) return ratesRes.data.available_couriers;
  if (Array.isArray(ratesRes?.data?.couriers)) return ratesRes.data.couriers;
  if (Array.isArray(ratesRes?.couriers)) return ratesRes.couriers;
  return [];
}

export async function checkShipmozoRates({
  pickupPincode,
  deliveryPincode,
  weightGrams = 400,
  orderAmount = 500,
  paymentType = 'PREPAID',
  lengthCm = 14,
  breadthCm = 10,
  heightCm = 18
}) {
  const cfg = await getShipmozoRuntimeConfig();
  return shipmozoRequest('/rate-calculator', {
    method: 'POST',
    body: {
      order_id: `RATE-${Date.now()}`,
      pickup_pincode: Number(pickupPincode || cfg.pickupPincode || 400001),
      delivery_pincode: Number(deliveryPincode),
      payment_type: paymentType,
      shipment_type: 'FORWARD',
      order_amount: Number(orderAmount || 500),
      type_of_package: 'SPS',
      rov_type: 'ROV_OWNER',
      cod_amount: '',
      weight: Math.max(200, Math.round(Number(weightGrams) || 400)),
      dimensions: [
        {
          no_of_box: '1',
          length: String(Math.round(lengthCm || 14)),
          width: String(Math.round(breadthCm || 10)),
          height: String(Math.round(heightCm || 18))
        }
      ]
    }
  });
}

export async function pushShipmozoOrder({ order, orderItems = [], weightKg = 0.4, dimensionsCm, warehouseId }) {
  const cfg = await getShipmozoRuntimeConfig();
  const effectiveWarehouseId = String(warehouseId || cfg.warehouseId || '').trim();
  const weightGrams = Math.max(200, Math.round(Number(weightKg || 0.4) * 1000));

  const payload = {
    order_id: order.orderNumber,
    order_date: new Date(order.placedAt || Date.now()).toISOString().slice(0, 10),
    order_type: 'ESSENTIALS',
    consignee_name: order.shippingAddress.fullName || 'Customer',
    consignee_phone: Number(String(order.customerPhone || order.shippingAddress.phone || '').replace(/\D/g, '').slice(-10)),
    consignee_alternate_phone: '',
    consignee_email: order.customerEmail,
    consignee_address_line_one: order.shippingAddress.line1,
    consignee_address_line_two: order.shippingAddress.line2 || order.shippingAddress.landmark || '',
    consignee_pin_code: Number(order.shippingAddress.pincode),
    consignee_city: order.shippingAddress.city,
    consignee_state: order.shippingAddress.state,
    product_detail: orderItems.map((item) => ({
      name: `${item.brandName} ${item.productName} (${item.sizeLabel})`,
      sku_number: item.sku || String(item.variant?._id || item.variant || 'ASTAR-SKU'),
      quantity: Number(item.quantity || 1),
      unit_price: Number(item.unitSellingPrice || 0),
      discount: '',
      product_category: 'Perfume / Fragrance',
      hsn: '33030050',
      tax_rate: order.gstEnabled ? Number(order.taxRate || 18) : 0
    })),
    payment_type: 'PREPAID',
    cod_amount: '',
    shipping_charges: Number(order.shippingCharge || 0),
    total_amount: Number(order.totalAmount || 0),
    weight: weightGrams,
    length: Math.round(dimensionsCm?.length || 14),
    width: Math.round(dimensionsCm?.breadth || 10),
    height: Math.round(dimensionsCm?.height || 18),
    ...(effectiveWarehouseId ? { warehouse_id: effectiveWarehouseId } : {})
  };

  return shipmozoRequest('/push-order', { method: 'POST', body: payload });
}

export async function assignShipmozoCourier({ orderId, courierId }) {
  return shipmozoRequest('/assign-courier', {
    method: 'POST',
    body: {
      order_id: orderId,
      ...(courierId ? { courier_id: courierId } : {})
    }
  });
}

export async function scheduleShipmozoPickup({ orderId, awbNumber }) {
  return shipmozoRequest('/schedule-pickup', {
    method: 'POST',
    body: {
      ...(orderId ? { order_id: orderId } : {}),
      ...(awbNumber ? { awb_number: awbNumber } : {})
    }
  });
}

export async function getShipmozoOrderLabel({ awbNumber, orderId }) {
  const query = {};
  if (awbNumber) query.awb_number = awbNumber;
  if (orderId) query.order_id = orderId;
  return shipmozoRequest('/get-order-label', {
    method: 'GET',
    query,
    rawBinary: true
  });
}

export async function getShipmozoManifest({ awbNumber, orderId }) {
  const query = {};
  if (awbNumber) query.awb_number = awbNumber;
  if (orderId) query.order_id = orderId;
  return shipmozoRequest('/get-manifest', {
    method: 'GET',
    query,
    rawBinary: true
  });
}

export async function trackShipmozoOrder({ awbNumber, orderId }) {
  const query = {};
  if (awbNumber) query.awb_number = awbNumber;
  else if (orderId) query.order_id = orderId;
  return shipmozoRequest('/track-order', { method: 'GET', query });
}

export async function getShipmozoOrderDetail({ orderId }) {
  return shipmozoRequest('/get-order-detail', {
    method: 'GET',
    query: { order_id: orderId }
  });
}

export async function cancelShipmozoOrder({ orderId, awbNumber }) {
  return shipmozoRequest('/cancel-order', {
    method: 'POST',
    body: {
      ...(orderId ? { order_id: orderId } : {}),
      ...(awbNumber ? { awb_number: awbNumber } : {})
    }
  });
}
