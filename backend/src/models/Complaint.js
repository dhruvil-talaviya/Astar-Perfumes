import mongoose from 'mongoose';

const complaintSchema = new mongoose.Schema(
  {
    ticketNumber: { type: String, required: true, unique: true, index: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    orderNumber: { type: String, required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    customerName: { type: String, required: true },
    customerEmail: { type: String, required: true, lowercase: true },
    customerPhone: { type: String, required: true },
    issueType: {
      type: String,
      enum: ['damaged_product', 'wrong_product', 'missing_product', 'manufacturing_defect'],
      required: true
    },
    affectedItemSku: { type: String, default: '' },
    description: { type: String, required: true, maxlength: 2000 },
    images: { type: [String], default: [] },
    status: {
      type: String,
      enum: ['open', 'under_review', 'approved_replacement', 'approved_refund', 'rejected', 'resolved'],
      default: 'open',
      index: true
    },
    adminNotes: { type: String, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date }
  },
  { timestamps: true }
);

export const Complaint = mongoose.model('Complaint', complaintSchema);
