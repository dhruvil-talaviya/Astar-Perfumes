import { Notification } from '../models/index.js';
import { logger } from '../config/logger.js';

/**
 * Emit a persistent in-app notification for the Astar Operations Console.
 * Never throws so core customer/webhook flows remain resilient.
 */
export async function emitAdminNotification({
  category = 'system',
  title,
  message,
  link = '/astar-portal',
  metadata = {}
}) {
  try {
    await Notification.create({
      channel: 'in_app',
      recipient: 'admin',
      category,
      subject: title,
      message,
      link,
      isRead: false,
      status: 'sent',
      metadata
    });
  } catch (err) {
    logger.error('Failed to emit admin notification', { category, title, error: err.message });
  }
}
