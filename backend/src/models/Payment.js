import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    orderNumber: { type: String, required: true, index: true },
    gateway: { type: String, default: 'razorpay' },
    mode: { type: String, enum: ['test', 'live'], default: 'test' },
    razorpayOrderId: { type: String, required: true, unique: true },
    razorpayPaymentId: { type: String, sparse: true, unique: true },
    razorpaySignature: { type: String, default: '' },
    method: { type: String, default: '' }, // upi, card, netbanking, wallet
    bank: { type: String, default: '' },
    wallet: { type: String, default: '' },
    vpa: { type: String, default: '' },
    email: { type: String, default: '' },
    contact: { type: String, default: '' },
    amount: { type: Number, required: true, min: 0 }, // INR
    amountPaise: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    gatewayFee: { type: Number, default: 0, min: 0 },
    gatewayTax: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['created', 'authorized', 'captured', 'failed', 'refunded', 'partially_refunded'],
      default: 'created',
      index: true
    },
    refundId: { type: String, default: '' },
    refundedAmount: { type: Number, default: 0, min: 0 },
    failureReason: { type: String, default: '' },
    reconciled: { type: Boolean, default: false, index: true },
    reconciledAt: { type: Date },
    processedEventIds: { type: [String], default: [] },
    webhookEvents: [
      {
        eventId: { type: String },
        event: { type: String },
        receivedAt: { type: Date, default: Date.now },
        payload: { type: mongoose.Schema.Types.Mixed }
      }
    ]
  },
  { timestamps: true }
);

export const Payment = mongoose.model('Payment', paymentSchema);
