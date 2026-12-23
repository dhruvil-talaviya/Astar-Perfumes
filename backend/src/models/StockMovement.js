import mongoose from 'mongoose';

export const MOVEMENT_TYPES = [
  'initial_stock',
  'purchase_in',
  'order_out',
  'order_cancel_in',
  'adjustment_in',
  'adjustment_out',
  'damaged_out',
  'replacement_out',
  'return_restock_in'
];

const stockMovementSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    variant: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductVariant', required: true, index: true },
    inventory: { type: mongoose.Schema.Types.ObjectId, ref: 'Inventory', required: true },
    quantity: { type: Number, required: true }, // positive for stock in, negative for stock out
    previousStock: { type: Number, required: true },
    newStock: { type: Number, required: true },
    movementType: { type: String, enum: MOVEMENT_TYPES, required: true, index: true },
    referenceType: { type: String, enum: ['Order', 'PurchaseOrder', 'Complaint', 'Manual'], default: 'Manual' },
    referenceNumber: { type: String, default: '', index: true },
    referenceId: { type: mongoose.Schema.Types.ObjectId, default: null },
    unitCost: { type: Number, default: 0, min: 0 },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reason: { type: String, required: true, trim: true }
  },
  { timestamps: true }
);

stockMovementSchema.index({ variant: 1, createdAt: -1 });
stockMovementSchema.index({ createdAt: -1 });

export const StockMovement = mongoose.model('StockMovement', stockMovementSchema);
