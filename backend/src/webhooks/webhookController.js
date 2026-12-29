import crypto from 'node:crypto';
import { EmailJob, NewsletterSubscriber, Notification, Order, OrderItem, Payment, Shipment } from '../models/index.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { verifyRazorpayWebhookSignature } from '../services/razorpayService.js';
import { finalizePaidOrder } from '../controllers/checkoutController.js';
import { restoreStockForOrder } from '../services/inventoryService.js';
import { sendOrderStatusEmail, sendRefundConfirmationEmail } from '../services/emailService.js';
import { notifyShipmentUpdateWhatsApp } from '../services/whatsappService.js';
import { emitAdminNotification } from '../services/adminNotificationService.js';

/**
 * Classifies raw Shiprocket webhook statuses explicitly without unsafe substring collisions
 * (e.g., "Undelivered" never maps to "Delivered").
 */
export function classifyShiprocketStatus(rawStatus) {
  const normalized = String(rawStatus || '')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');

  if (!normalized) {
    return { mappedOrderStatus: null, deliveryOutcome: 'unknown', isNegativeOutcome: false };
  }

  // Negative / failed delivery / RTO / return statuses MUST be matched before positive statuses
  if (
    normalized === 'undelivered' ||
    normalized === 'not delivered' ||
    normalized === 'delivery failed' ||
    normalized === 'delivery attempt failed' ||
    normalized === 'failed' ||
    normalized === 'ndr' ||
    normalized === 'lost' ||
    normalized === 'damaged' ||
    /\b(undelivered|not delivered|delivery failed|attempt failed|failed delivery|cancelled|canceled)\b/.test(normalized)
  ) {
    return { mappedOrderStatus: null, deliveryOutcome: 'delivery_failed', isNegativeOutcome: true };
  }

  if (
    normalized.startsWith('rto') ||
    normalized === 'return to origin' ||
    normalized === 'returned' ||
    normalized === 'return initiated' ||
    /\b(rto|return to origin|returned)\b/.test(normalized)
  ) {
    return { mappedOrderStatus: null, deliveryOutcome: 'rto', isNegativeOutcome: true };
  }

  if (normalized === 'out for delivery' || normalized === 'out_for_delivery') {
    return { mappedOrderStatus: 'Out for Delivery', deliveryOutcome: 'in_progress', isNegativeOutcome: false };
  }

  if (
    normalized === 'delivered' ||
    normalized === 'shipment delivered' ||
    normalized === 'order delivered'
  ) {
    return { mappedOrderStatus: 'Delivered', deliveryOutcome: 'delivered', isNegativeOutcome: false };
  }

  if (
    normalized === 'in transit' ||
    normalized === 'reached at destination hub' ||
    normalized === 'reached destination hub' ||
    normalized === 'dispatched'
  ) {
    return { mappedOrderStatus: 'In Transit', deliveryOutcome: 'in_progress', isNegativeOutcome: false };
  }

  if (
    normalized === 'shipped' ||
    normalized === 'picked up' ||
    normalized === 'pickup done' ||
    normalized === 'pickup completed'
  ) {
    return { mappedOrderStatus: 'Shipped', deliveryOutcome: 'in_progress', isNegativeOutcome: false };
  }

  return { mappedOrderStatus: null, deliveryOutcome: 'other', isNegativeOutcome: false };
}

export async function handleRazorpayWebhook(req, res) {
  try {
    const signature = req.headers['x-razorpay-signature'];
    const rawBody = req.body; // express.raw({ type: 'application/json' })

    if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
      return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
    }

    const payload = JSON.parse(rawBody.toString('utf8'));
    const event = payload.event;
    const eventId = req.headers['x-razorpay-event-id'] || `${event}_${payload.created_at}`;

    const paymentEntity = payload.payload?.payment?.entity;
    const rzpOrderId = paymentEntity?.order_id;
    if (!rzpOrderId) {
      return res.json({ success: true, ignored: true });
    }

    const existingPayment = await Payment.findOne({ razorpayOrderId: rzpOrderId });
    if (!existingPayment) {
      return res.json({ success: true, ignored: true });
    }

    if (event === 'payment.captured' || event === 'order.paid') {
      if (paymentEntity.order_id && paymentEntity.order_id !== existingPayment.razorpayOrderId) {
        return res.status(400).json({ success: false, message: 'Razorpay order mismatch in webhook' });
      }
      if (paymentEntity.amount !== undefined && Number(paymentEntity.amount) !== Number(existingPayment.amountPaise)) {
        logger.error('Razorpay webhook amount mismatch', {
          orderNumber: existingPayment.orderNumber,
          expectedPaise: existingPayment.amountPaise,
          receivedPaise: paymentEntity.amount
        });
        return res.status(400).json({ success: false, message: 'Payment amount mismatch' });
      }
      if (paymentEntity.currency && paymentEntity.currency !== 'INR') {
        return res.status(400).json({ success: false, message: 'Invalid currency in webhook' });
      }
    }

    // Atomic event deduplication guard across concurrent webhook deliveries
    const claimedPayment = await Payment.findOneAndUpdate(
      { razorpayOrderId: rzpOrderId, processedEventIds: { $ne: eventId } },
      {
        $addToSet: { processedEventIds: eventId },
        $push: {
          webhookEvents: {
            eventId,
            event,
            payload: { id: paymentEntity.id, status: paymentEntity.status }
          }
        }
      },
      { returnDocument: 'after' }
    );

    if (!claimedPayment) {
      return res.json({ success: true, duplicate: true });
    }

    if (event === 'payment.captured' || event === 'order.paid') {
      const gatewayFee = paymentEntity.fee ? Number((paymentEntity.fee / 100).toFixed(2)) : claimedPayment.gatewayFee;
      const gatewayTax = paymentEntity.tax ? Number((paymentEntity.tax / 100).toFixed(2)) : claimedPayment.gatewayTax;
      await Payment.updateOne(
        { _id: claimedPayment._id },
        {
          $set: {
            razorpayPaymentId: paymentEntity.id,
            method: paymentEntity.method || claimedPayment.method,
            gatewayFee,
            gatewayTax,
            status: 'captured',
            reconciled: true,
            reconciledAt: new Date()
          }
        }
      );

      await finalizePaidOrder(claimedPayment.order, {
        razorpayPaymentId: paymentEntity.id,
        gatewayFee
      });
    } else if (event === 'payment.failed') {
      const failureReason = paymentEntity.error_description || paymentEntity.error_reason || 'Payment failed';
      await Payment.updateOne(
        { _id: claimedPayment._id },
        {
          $set: {
            ...(paymentEntity.id ? { razorpayPaymentId: paymentEntity.id } : {}),
            status: 'failed',
            failureReason
          }
        }
      );

      await Order.findOneAndUpdate(
        { _id: claimedPayment.order, paymentStatus: 'pending' },
        {
          $set: {
            paymentStatus: 'failed',
            orderStatus: 'Failed',
            ...(paymentEntity.id ? { razorpayPaymentId: paymentEntity.id } : {})
          },
          $push: {
            statusHistory: {
              status: 'Failed',
              note: failureReason,
              timestamp: new Date()
            }
          }
        }
      );
    } else if (event === 'refund.processed') {
      const refundEntity = payload.payload?.refund?.entity;
      const refundInr = refundEntity?.amount ? Number((refundEntity.amount / 100).toFixed(2)) : claimedPayment.amount;
      const nextStatus = refundInr >= claimedPayment.amount ? 'refunded' : 'partially_refunded';
      const refundId = refundEntity?.id || claimedPayment.refundId;

      await Payment.updateOne(
        { _id: claimedPayment._id },
        {
          $set: {
            refundId,
            refundedAmount: refundInr,
            status: nextStatus
          }
        }
      );

      const orderDoc = await Order.findById(claimedPayment.order);
      if (orderDoc) {
        orderDoc.paymentStatus = nextStatus;
        if (nextStatus === 'refunded') {
          if (orderDoc.inventoryDeducted) {
            const items = await OrderItem.find({ order: orderDoc._id });
            await restoreStockForOrder(
              orderDoc,
              items,
              null,
              `Stock restored on Razorpay webhook refund (${refundId})`
            );
            orderDoc.inventoryDeducted = false;
          }
          orderDoc.orderStatus = 'Refunded';
        }
        orderDoc.statusHistory.push({
          status: orderDoc.orderStatus,
          note: `Razorpay refund webhook processed: ₹${refundInr} (${refundId || 'refund'})`,
          timestamp: new Date()
        });
        await orderDoc.save();
        await sendRefundConfirmationEmail(orderDoc, {
          refundAmount: refundInr,
          refundId: refundId || '',
          reason: 'Refund processed via payment gateway',
          awaitDelivery: false
        }).catch(() => {});
      }
    }

    res.json({ success: true });
  } catch (err) {
    logger.error('Razorpay webhook error', { error: err.message });
    res.status(500).json({ success: false, message: 'Webhook processing error' });
  }
}

export async function handleShiprocketWebhook(req, res) {
  try {
    if (env.isProduction && !env.SHIPROCKET_WEBHOOK_TOKEN) {
      return res.status(503).json({ success: false, message: 'Shiprocket webhook verification token is not configured' });
    }
    if (env.SHIPROCKET_WEBHOOK_TOKEN) {
      const token = String(req.headers['x-api-key'] || '');
      const expectedBuf = Buffer.from(env.SHIPROCKET_WEBHOOK_TOKEN, 'utf8');
      const actualBuf = Buffer.from(token, 'utf8');
      if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
        return res.status(401).json({ success: false, message: 'Invalid Shiprocket webhook token' });
      }
    }

    const { awb, current_status: currentStatus, order_id: orderNumber, etd, scans } = req.body || {};
    const shipment = await Shipment.findOne({
      $or: [...(awb ? [{ awbCode: awb }] : []), ...(orderNumber ? [{ orderNumber }] : [])]
    });

    if (!shipment) return res.json({ success: true, ignored: true });

    shipment.currentStatus = currentStatus || shipment.currentStatus;
    if (etd) shipment.estimatedDeliveryDate = new Date(etd);
    if (Array.isArray(scans)) {
      shipment.trackingHistory = scans.map((s) => ({
        status: s['sr-status-label'] || s.activity,
        location: s.location || '',
        activity: s.activity || '',
        date: s.date ? new Date(s.date) : new Date()
      }));
    }

    const classification = classifyShiprocketStatus(currentStatus);
    if (classification.mappedOrderStatus === 'Delivered') {
      shipment.deliveredAt = new Date();
    }

    await shipment.save();

    if (classification.mappedOrderStatus) {
      const order = await Order.findByIdAndUpdate(
        shipment.order,
        {
          $set: { orderStatus: classification.mappedOrderStatus },
          $push: {
            statusHistory: {
              status: classification.mappedOrderStatus,
              note: `Shiprocket webhook: ${currentStatus}`,
              timestamp: new Date()
            }
          }
        },
        { returnDocument: 'after' }
      );
      if (order) {
        await Promise.allSettled([
          notifyShipmentUpdateWhatsApp(order, shipment),
          sendOrderStatusEmail(order, {
            status: classification.mappedOrderStatus,
            shipment,
            awaitDelivery: false
          })
        ]);
      }
    } else if (classification.isNegativeOutcome) {
      // Never map Undelivered/RTO/Failed to Delivered; log statusHistory & alert admin without false delivery email
      await Order.updateOne(
        { _id: shipment.order },
        {
          $push: {
            statusHistory: {
              status: shipment.currentStatus,
              note: `Courier exception (${classification.deliveryOutcome}): ${currentStatus}`,
              timestamp: new Date()
            }
          }
        }
      );
    }

    await emitAdminNotification({
      category: 'shipment',
      title: classification.isNegativeOutcome
        ? `Courier Delivery Alert: ${shipment.orderNumber}`
        : `Courier Webhook: ${shipment.orderNumber}`,
      message: `Live status updated to "${shipment.currentStatus}" (AWB: ${shipment.awbCode || 'N/A'})`,
      link: '/astar-portal/logistics',
      metadata: {
        orderNumber: shipment.orderNumber,
        currentStatus: shipment.currentStatus,
        deliveryOutcome: classification.deliveryOutcome
      }
    });

    res.json({ success: true });
  } catch (err) {
    logger.error('Shiprocket webhook error', { error: err.message });
    res.status(500).json({ success: false, message: 'Webhook processing error' });
  }
}

export async function handleShipmozoWebhook(req, res) {
  try {
    if (env.isProduction && !env.SHIPMOZO_WEBHOOK_TOKEN) {
      return res.status(503).json({ success: false, message: 'Shipmozo webhook verification token is not configured' });
    }
    if (env.SHIPMOZO_WEBHOOK_TOKEN) {
      const token = String(req.headers['x-webhook-token'] || req.headers['x-api-key'] || '');
      const expectedBuf = Buffer.from(env.SHIPMOZO_WEBHOOK_TOKEN, 'utf8');
      const actualBuf = Buffer.from(token, 'utf8');
      if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
        return res.status(401).json({ success: false, message: 'Invalid Shipmozo webhook token' });
      }
    }

    const body = req.body || {};
    const awb = body.awb_number || body.awb || body.tracking_number || '';
    const orderNumber = body.order_id || body.reference_id || '';
    const currentStatus = body.current_status || body.status || body.shipment_status || '';
    const etd = body.expected_delivery_date || body.edd || null;
    const scans = Array.isArray(body.scans)
      ? body.scans
      : Array.isArray(body.tracking_history)
      ? body.tracking_history
      : null;

    const shipment = await Shipment.findOne({
      $or: [
        ...(awb ? [{ awbCode: String(awb) }] : []),
        ...(orderNumber ? [{ shipmozoOrderId: String(orderNumber) }, { orderNumber: String(orderNumber) }] : [])
      ]
    });

    if (!shipment) return res.json({ success: true, ignored: true });

    shipment.currentStatus = currentStatus || shipment.currentStatus;
    if (etd) shipment.estimatedDeliveryDate = new Date(etd);
    if (scans) {
      shipment.trackingHistory = scans.map((s) => ({
        status: s.status || s.activity || '',
        location: s.location || s.city || '',
        activity: s.activity || s.remark || s.status || '',
        date: s.date || s.timestamp ? new Date(s.date || s.timestamp) : new Date()
      }));
    }

    const classification = classifyShiprocketStatus(currentStatus);
    if (classification.mappedOrderStatus === 'Delivered') {
      shipment.deliveredAt = new Date();
    }

    await shipment.save();

    if (classification.mappedOrderStatus) {
      const order = await Order.findByIdAndUpdate(
        shipment.order,
        {
          $set: { orderStatus: classification.mappedOrderStatus },
          $push: {
            statusHistory: {
              status: classification.mappedOrderStatus,
              note: `Shipmozo webhook: ${currentStatus}`,
              timestamp: new Date()
            }
          }
        },
        { returnDocument: 'after' }
      );
      if (order) {
        await Promise.allSettled([
          notifyShipmentUpdateWhatsApp(order, shipment),
          sendOrderStatusEmail(order, {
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
              note: `Courier exception (${classification.deliveryOutcome}): ${currentStatus}`,
              timestamp: new Date()
            }
          }
        }
      );
    }

    await emitAdminNotification({
      category: 'shipment',
      title: classification.isNegativeOutcome
        ? `Courier Delivery Alert: ${shipment.orderNumber}`
        : `Shipmozo Update: ${shipment.orderNumber}`,
      message: `Live status updated to "${shipment.currentStatus}" (AWB: ${shipment.awbCode || 'N/A'})`,
      link: '/astar-portal/logistics',
      metadata: {
        orderNumber: shipment.orderNumber,
        currentStatus: shipment.currentStatus,
        deliveryOutcome: classification.deliveryOutcome
      }
    });

    res.json({ success: true });
  } catch (err) {
    logger.error('Shipmozo webhook error', { error: err.message });
    res.status(500).json({ success: false, message: 'Webhook processing error' });
  }
}

export async function handleIlogisticsWebhook(req, res) {
  try {
    if (env.ILOGISTICS_WEBHOOK_TOKEN) {
      const token = String(req.headers['x-webhook-token'] || req.headers['x-api-key'] || req.query?.token || '');
      const expectedBuf = Buffer.from(env.ILOGISTICS_WEBHOOK_TOKEN, 'utf8');
      const actualBuf = Buffer.from(token, 'utf8');
      if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
        return res.status(401).json({ success: false, message: 'Invalid iLogistics webhook token' });
      }
    }

    const body = req.body || {};
    const awb = body.awb_no || body.awb_number || body.awb || body.waybill || '';
    const orderNumber = body.order_no || body.order_id || body.order || body.refnum || '';
    const currentStatus = body.current_status || body.status || body.shipment_status || body.last_scan || '';
    const etd = body.expected_delivery_date || body.edd || null;
    const scans = Array.isArray(body.scan_details)
      ? body.scan_details
      : Array.isArray(body.scans)
      ? body.scans
      : null;

    const shipment = await Shipment.findOne({
      $or: [
        ...(awb ? [{ awbCode: String(awb) }] : []),
        ...(orderNumber
          ? [{ ilogisticsRefNo: String(orderNumber) }, { orderNumber: String(orderNumber) }]
          : [])
      ]
    });

    if (!shipment) return res.json({ success: true, ignored: true });

    shipment.currentStatus = currentStatus || shipment.currentStatus;
    if (etd) shipment.estimatedDeliveryDate = new Date(etd);
    if (scans) {
      shipment.trackingHistory = scans.map((s) => ({
        status: s.status || s.scan_status || s.activity || '',
        location: s.location || s.scan_location || s.city || '',
        activity: s.remark || s.activity || s.status || '',
        date: s.scan_date_time || s.date || s.timestamp ? new Date(s.scan_date_time || s.date || s.timestamp) : new Date()
      }));
    }

    const classification = classifyShiprocketStatus(currentStatus);
    if (classification.mappedOrderStatus === 'Delivered') {
      shipment.deliveredAt = new Date();
    }

    await shipment.save();

    if (classification.mappedOrderStatus) {
      const order = await Order.findByIdAndUpdate(
        shipment.order,
        {
          $set: { orderStatus: classification.mappedOrderStatus },
          $push: {
            statusHistory: {
              status: classification.mappedOrderStatus,
              note: `iLogistics webhook: ${currentStatus}`,
              timestamp: new Date()
            }
          }
        },
        { returnDocument: 'after' }
      );
      if (order) {
        await Promise.allSettled([
          notifyShipmentUpdateWhatsApp(order, shipment),
          sendOrderStatusEmail(order, {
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
              note: `Courier exception (${classification.deliveryOutcome}): ${currentStatus}`,
              timestamp: new Date()
            }
          }
        }
      );
    }

    await emitAdminNotification({
      category: 'shipment',
      title: classification.isNegativeOutcome
        ? `Courier Delivery Alert: ${shipment.orderNumber}`
        : `iLogistics Update: ${shipment.orderNumber}`,
      message: `Live status updated to "${shipment.currentStatus}" (AWB: ${shipment.awbCode || 'N/A'})`,
      link: '/astar-portal/logistics',
      metadata: {
        orderNumber: shipment.orderNumber,
        currentStatus: shipment.currentStatus,
        deliveryOutcome: classification.deliveryOutcome
      }
    });

    res.json({ success: true });
  } catch (err) {
    logger.error('iLogistics webhook error', { error: err.message });
    res.status(500).json({ success: false, message: 'Webhook processing error' });
  }
}

/**
 * ESP Bounce & Complaint Webhook Endpoint (Resend / Amazon SES / Postmark compatible).
 */
export async function handleEmailProviderWebhook(req, res) {
  try {
    if (env.isProduction && !env.EMAIL_WEBHOOK_SECRET) {
      return res.status(503).json({ success: false, message: 'Email webhook verification secret is not configured' });
    }
    if (env.EMAIL_WEBHOOK_SECRET) {
      const provided = String(req.headers['x-email-webhook-secret'] || '');
      const expectedBuf = Buffer.from(env.EMAIL_WEBHOOK_SECRET, 'utf8');
      const actualBuf = Buffer.from(provided, 'utf8');
      if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
        return res.status(401).json({ success: false, message: 'Invalid email webhook secret' });
      }
    }

    const { event, recipient, messageId = '', reason = '' } = req.body || {};
    const normalizedEvent = String(event || '').toLowerCase();
    const email = String(recipient || '').trim().toLowerCase();

    if (!normalizedEvent || !email) {
      return res.status(400).json({ success: false, message: 'event and recipient are required' });
    }

    const isBounce = normalizedEvent.includes('bounce');
    const isComplaint = normalizedEvent.includes('complain');

    if (isBounce || isComplaint) {
      const targetStatus = isComplaint ? 'complained' : 'bounced';
      if (messageId) {
        await Notification.updateMany(
          { channel: 'email', providerMessageId: messageId },
          { $set: { status: targetStatus, error: reason || normalizedEvent } }
        );
        await EmailJob.updateMany(
          { providerMessageId: messageId },
          {
            $set: { lastError: reason || normalizedEvent },
            $push: { auditEvents: { status: targetStatus, message: reason || normalizedEvent, attempt: 0 } }
          }
        );
      } else {
        await Notification.updateMany(
          { channel: 'email', recipient: email, status: 'sent' },
          { $set: { status: targetStatus, error: reason || normalizedEvent } }
        );
      }

      await NewsletterSubscriber.updateMany({ email }, { $set: { isSubscribed: false } });
      await emitAdminNotification({
        category: 'system',
        title: `Email ${isComplaint ? 'Spam Complaint' : 'Bounce'}: ${email}`,
        message: reason || `Provider reported ${normalizedEvent} for ${email}. Marketing subscription suppressed.`,
        link: '/astar-portal/marketing',
        metadata: { email, event: normalizedEvent, messageId }
      });
    }

    res.json({ success: true });
  } catch (err) {
    logger.error('Email provider webhook error', { error: err.message });
    res.status(500).json({ success: false, message: 'Email webhook error' });
  }
}

export async function verifyWhatsAppWebhook(req, res) {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  if (mode === 'subscribe' && token && token === env.WHATSAPP_WEBHOOK_VERIFY_TOKEN) {
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
}

export async function handleWhatsAppWebhook(req, res) {
  logger.info('WhatsApp webhook event received', { entries: req.body?.entry?.length || 0 });
  res.sendStatus(200);
}
