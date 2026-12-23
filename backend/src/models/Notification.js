import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    channel: { type: String, enum: ['email', 'whatsapp', 'in_app'], required: true, index: true },
    recipient: { type: String, required: true, index: true },
    category: {
      type: String,
      enum: ['order', 'shipment', 'customer', 'payment', 'review', 'complaint', 'system'],
      default: 'system',
      index: true
    },
    templateName: { type: String, default: '' },
    subject: { type: String, default: '' },
    message: { type: String, required: true },
    link: { type: String, default: '' },
    isRead: { type: Boolean, default: false, index: true },
    status: {
      type: String,
      enum: ['queued', 'sent', 'failed', 'skipped_unconfigured', 'bounced', 'complained'],
      default: 'queued',
      index: true
    },
    providerMessageId: { type: String, default: '', index: true },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    error: { type: String, default: '' }
  },
  { timestamps: true }
);

notificationSchema.index({ channel: 1, recipient: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ channel: 1, status: 1, createdAt: -1 });
notificationSchema.index({ channel: 1, 'metadata.dedupeKey': 1, status: 1 });

export const Notification = mongoose.model('Notification', notificationSchema);
