import { AuditLog } from '../models/index.js';
import { logger } from '../config/logger.js';

export async function recordAuditLog({
  req,
  actor,
  action,
  resourceType,
  resourceId = '',
  summary,
  before = null,
  after = null
}) {
  try {
    const user = actor || req?.user;
    await AuditLog.create({
      actor: user?._id || null,
      actorEmail: user?.email || 'system',
      actorRole: user?.role || 'system',
      action,
      resourceType,
      resourceId: String(resourceId || ''),
      summary,
      before,
      after,
      ipAddress: req?.ip || '',
      userAgent: req?.get?.('user-agent') || ''
    });
  } catch (err) {
    logger.warn('Failed to write audit log', { error: err.message, action, resourceType });
  }
}
