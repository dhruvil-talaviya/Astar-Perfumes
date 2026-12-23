import mongoose from 'mongoose';

const emailQuotaSchema = new mongoose.Schema(
  {
    dateKey: { type: String, required: true, unique: true, index: true },
    reservedCount: { type: Number, default: 0, min: 0 },
    sentCount: { type: Number, default: 0, min: 0 },
    rolledBackCount: { type: Number, default: 0, min: 0 }
  },
  { timestamps: true }
);

export const EmailQuota = mongoose.model('EmailQuota', emailQuotaSchema);
