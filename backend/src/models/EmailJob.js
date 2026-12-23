import mongoose from 'mongoose';

const attachmentSpecSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: ['none', 'order_invoice'], default: 'none' },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null },
    orderNumber: { type: String, default: '' }
  },
  { _id: false }
);

const emailJobSchema = new mongoose.Schema(
  {
    to: { type: String, required: true, lowercase: true, trim: true, index: true },
    replyTo: { type: String, trim: true, default: '' },
    subject: { type: String, required: true, trim: true },
    html: { type: String, required: true },
    text: { type: String, default: '' },
    templateName: { type: String, default: 'transactional', index: true },
    dedupeKey: { type: String, trim: true },
    attachmentSpec: { type: attachmentSpecSchema, default: () => ({ kind: 'none' }) },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    status: {
      type: String,
      enum: ['pending', 'processing', 'sent', 'failed'],
      default: 'pending',
      index: true
    },
    attempts: { type: Number, default: 0, min: 0 },
    maxAttempts: { type: Number, default: 3, min: 1 },
    nextRunAt: { type: Date, default: Date.now, index: true },
    lockedAt: { type: Date, default: null },
    lockedBy: { type: String, default: '' },
    leaseExpiresAt: { type: Date, default: null, index: true },
    quotaDateKey: { type: String, default: '' },
    quotaReserved: { type: Boolean, default: false },
    providerMessageId: { type: String, default: '' },
    lastError: { type: String, default: '' },
    sentAt: { type: Date, default: null },
    auditEvents: [
      {
        status: { type: String, required: true },
        message: { type: String, default: '' },
        attempt: { type: Number, default: 0 },
        at: { type: Date, default: Date.now }
      }
    ]
  },
  { timestamps: true }
);

emailJobSchema.index(
  { dedupeKey: 1 },
  {
    unique: true,
    partialFilterExpression: { dedupeKey: { $type: 'string', $gt: '' } }
  }
);
emailJobSchema.index({ status: 1, nextRunAt: 1 });
emailJobSchema.index({ status: 1, leaseExpiresAt: 1 });

export const EmailJob = mongoose.model('EmailJob', emailJobSchema);
