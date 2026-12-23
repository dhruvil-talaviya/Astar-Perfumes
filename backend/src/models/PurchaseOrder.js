import mongoose from 'mongoose';

const purchaseOrderSchema = new mongoose.Schema(
  {
    poNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    invoiceNumber: { type: String, trim: true, default: '' },
    purchaseDate: { type: Date, required: true, default: Date.now, index: true },
    supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
    items: [{ type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseItem' }],
    subtotal: { type: Number, required: true, min: 0, default: 0 },
    gstAmount: { type: Number, required: true, min: 0, default: 0 },
    additionalCosts: { type: Number, min: 0, default: 0 },
    totalAmount: { type: Number, required: true, min: 0, default: 0 },
    paidAmount: { type: Number, min: 0, default: 0 },
    outstandingAmount: { type: Number, min: 0, default: 0 },
    paymentStatus: { type: String, enum: ['unpaid', 'partial', 'paid'], default: 'unpaid', index: true },
    status: { type: String, enum: ['draft', 'ordered', 'received', 'cancelled'], default: 'draft', index: true },
    receivedAt: { type: Date },
    notes: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  },
  { timestamps: true }
);

purchaseOrderSchema.pre('save', function calcOutstanding() {
  this.outstandingAmount = Math.max(0, Number((this.totalAmount - this.paidAmount).toFixed(2)));
  if (this.paidAmount <= 0) {
    this.paymentStatus = 'unpaid';
  } else if (this.paidAmount >= this.totalAmount && this.totalAmount > 0) {
    this.paymentStatus = 'paid';
  } else {
    this.paymentStatus = 'partial';
  }
});

export const PurchaseOrder = mongoose.model('PurchaseOrder', purchaseOrderSchema);
