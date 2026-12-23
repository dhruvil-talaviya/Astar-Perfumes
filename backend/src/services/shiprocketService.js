import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/AppError.js';

let cachedToken = null;
let tokenExpiresAt = 0;

export async function getShiprocketToken(forceRefresh = false) {
  if (!env.isShiprocketConfigured) {
    throw new AppError(
      'Shiprocket credentials are not configured. Set SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD.',
      503,
      'SHIPROCKET_NOT_CONFIGURED'
    );
  }

  if (!forceRefresh && cachedToken && Date.now() < tokenExpiresAt) {
    return cachedToken;
  }

  const res = await fetch(`${env.SHIPROCKET_BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: env.SHIPROCKET_EMAIL,
      password: env.SHIPROCKET_PASSWORD
    })
  });
  const data = await res.json();
  if (!res.ok || !data?.token) {
    throw new AppError(data?.message || 'Shiprocket authentication failed', 502, 'SHIPROCKET_AUTH_ERROR');
  }

  cachedToken = data.token;
  // Shiprocket tokens last 10 days; cache for 9 days safely
  tokenExpiresAt = Date.now() + 9 * 24 * 60 * 60 * 1000;
  return cachedToken;
}

async function shiprocketRequest(path, { method = 'GET', body } = {}, retryAuth = true) {
  const token = await getShiprocketToken();
  const res = await fetch(`${env.SHIPROCKET_BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });

  if (res.status === 401 && retryAuth) {
    await getShiprocketToken(true);
    return shiprocketRequest(path, { method, body }, false);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    logger.error('Shiprocket API error', { path, status: res.status, data });
    throw new AppError(data?.message || `Shiprocket request failed (${res.status})`, 502, 'SHIPROCKET_API_ERROR', data);
  }
  return data;
}

export async function checkCourierServiceability({
  pickupPostcode = env.SHIPROCKET_PICKUP_PINCODE,
  deliveryPostcode,
  weightKg = 0.5,
  cod = 0
}) {
  const params = new URLSearchParams({
    pickup_postcode: String(pickupPostcode),
    delivery_postcode: String(deliveryPostcode),
    weight: String(weightKg),
    cod: String(cod)
  });
  return shiprocketRequest(`/courier/serviceability/?${params.toString()}`);
}

export async function createShiprocketAdhocOrder({ order, orderItems, weightKg = 0.4, dimensionsCm }) {
  const nameParts = String(order.shippingAddress.fullName || 'Customer').trim().split(/\s+/);
  const firstName = nameParts[0];
  const lastName = nameParts.slice(1).join(' ') || '.';

  const payload = {
    order_id: order.orderNumber,
    order_date: new Date(order.placedAt).toISOString().slice(0, 16).replace('T', ' '),
    pickup_location: env.SHIPROCKET_PICKUP_LOCATION,
    billing_customer_name: firstName,
    billing_last_name: lastName,
    billing_address: order.shippingAddress.line1,
    billing_address_2: order.shippingAddress.line2 || '',
    billing_city: order.shippingAddress.city,
    billing_pincode: order.shippingAddress.pincode,
    billing_state: order.shippingAddress.state,
    billing_country: order.shippingAddress.country || 'India',
    billing_email: order.customerEmail,
    billing_phone: order.customerPhone,
    shipping_is_billing: true,
    order_items: orderItems.map((item) => ({
      name: `${item.brandName} ${item.productName} (${item.sizeLabel})`,
      sku: item.sku,
      units: item.quantity,
      selling_price: item.unitSellingPrice,
      discount: item.discountAmount || 0,
      tax: order.gstEnabled ? Number(order.taxRate || 18) : 0,
      hsn: '33030050'
    })),
    payment_method: 'Prepaid',
    shipping_charges: order.shippingCharge || 0,
    total_discount: order.discountAmount || 0,
    sub_total: order.totalAmount,
    length: dimensionsCm?.length || 14,
    breadth: dimensionsCm?.breadth || 10,
    height: dimensionsCm?.height || 18,
    weight: weightKg
  };

  return shiprocketRequest('/orders/create/adhoc', { method: 'POST', body: payload });
}

export async function generateShiprocketAwb({ shipmentId, courierId }) {
  return shiprocketRequest('/courier/assign/awb', {
    method: 'POST',
    body: {
      shipment_id: shipmentId,
      ...(courierId ? { courier_id: courierId } : {})
    }
  });
}

export async function scheduleShiprocketPickup({ shipmentId }) {
  return shiprocketRequest('/courier/generate/pickup', {
    method: 'POST',
    body: { shipment_id: [shipmentId] }
  });
}

export async function generateShiprocketLabel({ shipmentId }) {
  return shiprocketRequest('/courier/generate/label', {
    method: 'POST',
    body: { shipment_id: [shipmentId] }
  });
}

export async function generateShiprocketManifest({ shipmentId }) {
  return shiprocketRequest('/manifests/generate', {
    method: 'POST',
    body: { shipment_id: [shipmentId] }
  });
}

export async function trackShiprocketAwb(awbCode) {
  return shiprocketRequest(`/courier/track/awb/${encodeURIComponent(awbCode)}`);
}

export async function cancelShiprocketOrder(shiprocketOrderIds = []) {
  return shiprocketRequest('/orders/cancel', {
    method: 'POST',
    body: { ids: shiprocketOrderIds }
  });
}
