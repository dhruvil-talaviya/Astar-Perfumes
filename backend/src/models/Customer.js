import mongoose from 'mongoose';

const customerSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', sparse: true, unique: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, trim: true, default: '' },
    isGuest: { type: Boolean, default: false },
    totalOrders: { type: Number, default: 0, min: 0 },
    totalSpent: { type: Number, default: 0, min: 0 },
    lastOrderAt: { type: Date },
    marketingOptIn: { type: Boolean, default: false },
    whatsappOptIn: { type: Boolean, default: false },
    tags: { type: [String], default: [] },
    notes: { type: String, default: '' }
  },
  { timestamps: true }
);

customerSchema.index({ totalSpent: -1 });

export const Customer = mongoose.model('Customer', customerSchema);
