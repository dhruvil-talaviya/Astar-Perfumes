import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { Notification } from '../models/index.js';

function normalizeIndianPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export async function sendWhatsAppTemplate({
  phone,
  templateName,
  languageCode = 'en',
  bodyParams = [],
  fallbackText = '',
  metadata = {}
}) {
  const to = normalizeIndianPhone(phone);
  if (!to) return { sent: false, configured: env.isWhatsAppConfigured, error: 'Invalid phone' };

  if (!env.isWhatsAppConfigured) {
    await Notification.create({
      channel: 'whatsapp',
      recipient: to,
      templateName,
      message: fallbackText || `Template: ${templateName} (${bodyParams.join(', ')})`,
      status: 'skipped_unconfigured',
      metadata
    });
    logger.info('WhatsApp message skipped (WhatsApp Cloud API not configured)', { to, templateName });
    return { sent: false, configured: false };
  }

  const endpoint = `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
  const payload = {
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: {
      name: templateName,
      language: { code: languageCode },
      ...(bodyParams.length
        ? {
            components: [
              {
                type: 'body',
                parameters: bodyParams.map((text) => ({ type: 'text', text: String(text) }))
              }
            ]
          }
        : {})
    }
  };

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.error?.message || `WhatsApp API error ${response.status}`);
    }
    const providerMessageId = data?.messages?.[0]?.id || '';
    await Notification.create({
      channel: 'whatsapp',
      recipient: to,
      templateName,
      message: fallbackText || `Template ${templateName}`,
      status: 'sent',
      providerMessageId,
      metadata
    });
    return { sent: true, configured: true, providerMessageId };
  } catch (err) {
    await Notification.create({
      channel: 'whatsapp',
      recipient: to,
      templateName,
      message: fallbackText || `Template ${templateName}`,
      status: 'failed',
      error: err.message,
      metadata
    });
    logger.error('WhatsApp Cloud API failed', { to, templateName, error: err.message });
    return { sent: false, configured: true, error: err.message };
  }
}

export async function notifyOrderConfirmedWhatsApp(order) {
  return sendWhatsAppTemplate({
    phone: order.customerPhone,
    templateName: 'astar_order_confirmed',
    bodyParams: [order.shippingAddress.fullName, order.orderNumber, `₹${order.totalAmount.toFixed(2)}`],
    fallbackText: `Hi ${order.shippingAddress.fullName}, your Astar Perfumes order ${order.orderNumber} (₹${order.totalAmount}) is confirmed.`,
    metadata: { orderNumber: order.orderNumber }
  });
}

export async function notifyShipmentUpdateWhatsApp(order, shipment) {
  return sendWhatsAppTemplate({
    phone: order.customerPhone,
    templateName: 'astar_shipment_update',
    bodyParams: [
      order.shippingAddress.fullName,
      order.orderNumber,
      shipment.currentStatus,
      shipment.courierName || 'Courier Partner',
      shipment.awbCode || 'Pending'
    ],
    fallbackText: `Order ${order.orderNumber} status: ${shipment.currentStatus}. AWB: ${shipment.awbCode || 'N/A'}`,
    metadata: { orderNumber: order.orderNumber, awbCode: shipment.awbCode }
  });
}
