import mongoose from 'mongoose';

const imageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    alt: { type: String, default: '' },
    publicId: { type: String, default: '' }
  },
  { _id: false }
);

const productVariantSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    sizeLabel: { type: String, required: true, trim: true }, // e.g., 30ml, 50ml, 100ml, 200ml
    sizeMl: { type: Number, required: true, min: 1 },
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
    barcode: { type: String, trim: true, default: '' },
    purchasePrice: { type: Number, required: true, min: 0 },
    sellingPrice: { type: Number, required: true, min: 0, index: true },
    mrp: { type: Number, required: true, min: 0 },
    discountPercent: { type: Number, default: 0, min: 0, max: 100 },
    stockQuantity: { type: Number, default: 0, min: 0, index: true },
    lowStockThreshold: { type: Number, default: 5, min: 0 },
    weightGrams: { type: Number, required: true, min: 1, default: 250 },
    dimensionsCm: {
      length: { type: Number, default: 12 },
      width: { type: Number, default: 8 },
      height: { type: Number, default: 16 }
    },
    images: { type: [imageSchema], default: [] },
    isActive: { type: Boolean, default: true, index: true }
  },
  { timestamps: true }
);

productVariantSchema.index({ product: 1, sizeLabel: 1 }, { unique: true });
productVariantSchema.index({ isActive: 1, stockQuantity: 1 });

productVariantSchema.pre('save', function computeDiscount() {
  if (this.mrp > 0 && this.sellingPrice <= this.mrp) {
    this.discountPercent = Math.round(((this.mrp - this.sellingPrice) / this.mrp) * 100);
  } else {
    this.discountPercent = 0;
  }
});

export const ProductVariant = mongoose.model('ProductVariant', productVariantSchema);
