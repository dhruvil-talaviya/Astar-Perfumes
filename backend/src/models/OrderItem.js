import mongoose from 'mongoose';

const orderItemSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    variant: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductVariant', required: true, index: true },
    brand: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand', required: true },
    productName: { type: String, required: true },
    brandName: { type: String, required: true },
    sizeLabel: { type: String, required: true },
    sku: { type: String, required: true },
    image: { type: String, default: '' },
    quantity: { type: Number, required: true, min: 1 },
    unitMrp: { type: Number, required: true, min: 0 },
    unitSellingPrice: { type: Number, required: true, min: 0 },
    unitPurchaseCost: { type: Number, required: true, min: 0 }, // Snapshot for accurate profit reporting
    discountAmount: { type: Number, default: 0, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
    linePurchaseCost: { type: Number, required: true, min: 0 }
  },
  { timestamps: true }
);

orderItemSchema.index({ product: 1, createdAt: -1 });
orderItemSchema.index({ brand: 1, createdAt: -1 });

export const OrderItem = mongoose.model('OrderItem', orderItemSchema);
