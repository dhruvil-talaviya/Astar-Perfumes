import { Shipment } from '../models/index.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { trackShiprocketAwb } from '../services/shiprocketService.js';
import { trackShipmozoOrder } from '../services/shipmozoService.js';
import { processDueEmailJobs } from '../services/emailService.js';
import { reconcileExpiredPendingOrders } from '../controllers/checkoutController.js';

let isDrainingEmails = false;
let isReconcilingOrders = false;

export async function runPendingOrderExpiryTick() {
  if (isReconcilingOrders) return null;
  isReconcilingOrders = true;
  try {
    const result = await reconcileExpiredPendingOrders({ checkGateway: true, limit: 50 });
    if (result.expiredCount > 0 || result.recoveredCount > 0) {
      logger.info('Reconciled expired pending-payment orders', result);
    }
    return result;
  } catch (err) {
    logger.error('Pending order expiry job error', { error: err.message });
    return null;
  } finally {
    isReconcilingOrders = false;
  }
}

export async function runEmailOutboxTick() {
  if (isDrainingEmails) return [];
  isDrainingEmails = true;
  try {
    return await processDueEmailJobs({ limit: 15 });
  } catch (err) {
    logger.error('Email outbox worker error', { error: err.message });
    return [];
  } finally {
    isDrainingEmails = false;
  }
}

export async function runShipmentSyncJob() {
  if (!env.isShippingConfigured) return;
  try {
    const activeShipments = await Shipment.find({
      awbCode: { $ne: '' },
      isCancelled: false,
      deliveredAt: null
    }).limit(25);

    for (const s of activeShipments) {
      try {
        if (s.provider === 'shiprocket' && env.isShiprocketConfigured) {
          const res = await trackShiprocketAwb(s.awbCode);
          const latest = res?.tracking_data?.shipment_track?.[0];
          if (latest) {
            s.currentStatus = latest.current_status || s.currentStatus;
            if (latest.delivered_date) s.deliveredAt = new Date(latest.delivered_date);
            await s.save();
          }
        } else if (s.provider === 'shipmozo' && env.isShipmozoConfigured) {
          const res = await trackShipmozoOrder({ awbNumber: s.awbCode, orderId: s.shipmozoOrderId || s.orderNumber });
          const trackObj = res?.data || res;
          const latestStatus = trackObj?.current_status || trackObj?.status || trackObj?.shipment_status;
          if (latestStatus) {
            s.currentStatus = latestStatus;
            if (String(latestStatus).toLowerCase() === 'delivered') {
              s.deliveredAt = s.deliveredAt || new Date();
            }
            await s.save();
          }
        }
      } catch (err) {
        logger.warn('Tracking sync failed for AWB', { awb: s.awbCode, provider: s.provider, error: err.message });
      }
    }
  } catch (err) {
    logger.error('Shipment sync job error', { error: err.message });
  }
}

export function startBackgroundJobs() {
  if (env.NODE_ENV === 'test') return null;
  const shipmentIntervalMs = 30 * 60 * 1000;
  const emailWorkerIntervalMs = Number(env.EMAIL_WORKER_INTERVAL_MS || 5000);
  const orderExpiryIntervalMs = 30 * 1000;

  const shipmentTimer = setInterval(runShipmentSyncJob, shipmentIntervalMs);
  const emailTimer = setInterval(runEmailOutboxTick, emailWorkerIntervalMs);
  const orderExpiryTimer = setInterval(runPendingOrderExpiryTick, orderExpiryIntervalMs);

  // Kick off non-blocking recovery shortly after boot
  setTimeout(runEmailOutboxTick, 1500);
  setTimeout(runPendingOrderExpiryTick, 4000);

  return {
    stop() {
      clearInterval(shipmentTimer);
      clearInterval(emailTimer);
      clearInterval(orderExpiryTimer);
    }
  };
}
