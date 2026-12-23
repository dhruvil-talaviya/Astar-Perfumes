import mongoose from 'mongoose';

const inventorySchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    variant: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductVariant', required: true, unique: true },
    quantityOnHand: { type: Number, required: true, default: 0, min: 0 },
    quantityReserved: { type: Number, default: 0, min: 0 },
    lowStockThreshold: { type: Number, default: 5, min: 0 },
    reorderPoint: { type: Number, default: 10, min: 0 },
    warehouseLocation: { type: String, default: 'Main Vault - Mumbai' },
    lastRestockedAt: { type: Date }
  },
  { timestamps: true }
);

inventorySchema.index({ quantityOnHand: 1, lowStockThreshold: 1 });

export const Inventory = mongoose.model('Inventory', inventorySchema);
