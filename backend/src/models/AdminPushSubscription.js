import mongoose from 'mongoose';

export const ADMIN_PUSH_CATEGORIES = ['order', 'payment', 'shipment', 'customer', 'review', 'complaint', 'system'];

const adminPushSubscriptionSchema = new mongoose.Schema(
  {
    adminUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AdminUser',
      required: true,
      index: true
    },
    endpoint: {
      type: String,
      required: true,
      trim: true
    },
    keys: {
      p256dh: { type: String, required: true, trim: true },
      auth: { type: String, required: true, trim: true }
    },
    deviceLabel: {
      type: String,
      default: 'Admin Device',
      trim: true,
      maxlength: 120
    },
    userAgent: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300
    },
    categories: {
      type: [String],
      enum: ADMIN_PUSH_CATEGORIES,
      default: ['order', 'payment']
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true
    },
    lastSuccessAt: {
      type: Date,
      default: null
    },
    lastError: {
      type: String,
      default: '',
      maxlength: 500
    }
  },
  { timestamps: true }
);

adminPushSubscriptionSchema.index({ adminUser: 1, endpoint: 1 }, { unique: true });
adminPushSubscriptionSchema.index({ isActive: 1, categories: 1 });

export const AdminPushSubscription = mongoose.model('AdminPushSubscription', adminPushSubscriptionSchema);
