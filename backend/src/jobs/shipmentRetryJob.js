import { Shipment } from '../models/index.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { trackShiprocketAwb } from '../services/shiprocketService.js';
import { processDueEmailJobs } from '../services/emailService.js';

let isDrainingEmails = false;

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
  if (!env.isShiprocketConfigured) return;
  try {
    const activeShipments = await Shipment.find({
      awbCode: { $ne: '' },
      isCancelled: false,
      deliveredAt: null
    }).limit(25);

    for (const s of activeShipments) {
      try {
        const res = await trackShiprocketAwb(s.awbCode);
        const latest = res?.tracking_data?.shipment_track?.[0];
        if (latest) {
          s.currentStatus = latest.current_status || s.currentStatus;
          if (latest.delivered_date) s.deliveredAt = new Date(latest.delivered_date);
          await s.save();
        }
      } catch (err) {
        logger.warn('Tracking sync failed for AWB', { awb: s.awbCode, error: err.message });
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

  const shipmentTimer = setInterval(runShipmentSyncJob, shipmentIntervalMs);
  const emailTimer = setInterval(runEmailOutboxTick, emailWorkerIntervalMs);

  // Kick off one non-blocking drain shortly after boot to recover any pending/abandoned jobs
  setTimeout(runEmailOutboxTick, 1500);

  return {
    stop() {
      clearInterval(shipmentTimer);
      clearInterval(emailTimer);
    }
  };
}
