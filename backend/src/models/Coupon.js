import mongoose from 'mongoose';

const couponSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    description: { type: String, default: '', trim: true, maxlength: 240 },
    type: {
      type: String,
      enum: ['percentage', 'fixed', 'free_shipping', 'brand', 'product'],
      required: true
    },
    value: { type: Number, required: true, min: 0 }, // % or flat INR (0 for free_shipping)
    maxDiscount: { type: Number, min: 0, default: null },
    minOrderValue: { type: Number, min: 0, default: 0 },
    minQuantity: { type: Number, min: 0, default: 0 }, // e.g., 2 = Buy any 2+ items
    applyPerSet: { type: Boolean, default: false }, // for fixed ₹ off, repeat per minQuantity set
    firstOrderOnly: { type: Boolean, default: false },
    applicableGenders: [{ type: String, enum: ['men', 'women', 'unisex'] }],
    startDate: { type: Date, required: true, default: Date.now },
    expiryDate: { type: Date, required: true, index: true },
    usageLimit: { type: Number, min: 1, default: null },
    perCustomerLimit: { type: Number, min: 1, default: 1 },
    usedCount: { type: Number, default: 0, min: 0 },
    totalDiscountGiven: { type: Number, default: 0, min: 0 },
    totalAttributedRevenue: { type: Number, default: 0, min: 0 },
    usageByCustomer: [
      {
        customerKey: { type: String, required: true }, // userId or lowercase email
        count: { type: Number, default: 1 }
      }
    ],
    applicableBrands: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Brand' }],
    applicableProducts: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
    isPublic: { type: Boolean, default: true, index: true },
    isActive: { type: Boolean, default: true, index: true }
  },
  { timestamps: true }
);

couponSchema.index({ isActive: 1, isPublic: 1, expiryDate: 1 });

export const Coupon = mongoose.model('Coupon', couponSchema);
