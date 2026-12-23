import mongoose from 'mongoose';

export const ORDER_STATUSES = [
  'Pending Payment',
  'Confirmed',
  'Processing',
  'Packed',
  'Ready to Ship',
  'Shipped',
  'In Transit',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Failed',
  'Refund Requested',
  'Refunded'
];

export const ALLOWED_ORDER_TRANSITIONS = {
  'Pending Payment': ['Confirmed', 'Cancelled', 'Failed'],
  Confirmed: ['Processing', 'Packed', 'Cancelled', 'Refund Requested'],
  Processing: ['Packed', 'Ready to Ship', 'Cancelled', 'Refund Requested'],
  Packed: ['Ready to Ship', 'Shipped', 'Cancelled'],
  'Ready to Ship': ['Shipped', 'Cancelled'],
  Shipped: ['In Transit', 'Out for Delivery', 'Delivered', 'Refund Requested'],
  'In Transit': ['Out for Delivery', 'Delivered', 'Refund Requested'],
  'Out for Delivery': ['Delivered', 'Refund Requested'],
  Delivered: ['Refund Requested'],
  Cancelled: ['Refunded'],
  Failed: [],
  'Refund Requested': ['Refunded', 'Delivered'],
  Refunded: []
};

const addressSnapshotSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true },
    phone: { type: String, required: true },
    email: { type: String, default: '' },
    line1: { type: String, required: true },
    line2: { type: String, default: '' },
    landmark: { type: String, default: '' },
    city: { type: String, required: true },
    state: { type: String, required: true },
    pincode: { type: String, required: true },
    country: { type: String, default: 'India' }
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    cartSessionId: { type: String, default: '', index: true },
    customerEmail: { type: String, required: true, lowercase: true, trim: true, index: true },
    customerPhone: { type: String, required: true, trim: true },
    isGuest: { type: Boolean, default: false },
    shippingAddress: { type: addressSnapshotSchema, required: true },
    billingAddress: { type: addressSnapshotSchema },
    items: [{ type: mongoose.Schema.Types.ObjectId, ref: 'OrderItem' }],
    subtotal: { type: Number, required: true, min: 0 },
    discountAmount: { type: Number, default: 0, min: 0 },
    couponCode: { type: String, uppercase: true, default: '' },
    coupon: { type: mongoose.Schema.Types.ObjectId, ref: 'Coupon', default: null },
    shippingCharge: { type: Number, default: 0, min: 0 },
    gstEnabled: { type: Boolean, default: true },
    taxRate: { type: Number, default: 18, min: 0 },
    taxInclusive: { type: Boolean, default: true },
    taxAmount: { type: Number, default: 0, min: 0 },
    cgstAmount: { type: Number, default: 0, min: 0 },
    sgstAmount: { type: Number, default: 0, min: 0 },
    igstAmount: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    totalPurchaseCost: { type: Number, required: true, min: 0 }, // Snapshot sum of COGS
    packagingCost: { type: Number, default: 35, min: 0 },
    estimatedPaymentFee: { type: Number, default: 0, min: 0 },
    shippingCostActual: { type: Number, default: 0, min: 0 },
    paymentMethod: { type: String, enum: ['razorpay'], default: 'razorpay' },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'partially_refunded', 'refunded'],
      default: 'pending',
      index: true
    },
    orderStatus: { type: String, enum: ORDER_STATUSES, default: 'Pending Payment', index: true },
    noReturnAcknowledged: { type: Boolean, required: true, validate: [(v) => v === true, 'No-return policy must be acknowledged'] },
    noReturnAcknowledgedAt: { type: Date, required: true },
    inventoryDeducted: { type: Boolean, default: false },
    razorpayOrderId: { type: String, index: true, sparse: true },
    razorpayPaymentId: { type: String, index: true, sparse: true },
    idempotencyKey: { type: String, unique: true, sparse: true },
    statusHistory: [
      {
        status: { type: String, required: true },
        note: { type: String, default: '' },
        updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        timestamp: { type: Date, default: Date.now }
      }
    ],
    internalNotes: [
      {
        note: { type: String, required: true },
        author: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        authorName: { type: String, default: '' },
        createdAt: { type: Date, default: Date.now }
      }
    ],
    adminSeenAt: { type: Date, default: null, index: true },
    placedAt: { type: Date, default: Date.now, index: true }
  },
  { timestamps: true }
);

orderSchema.index({ createdAt: -1, paymentStatus: 1, orderStatus: 1 });

export const Order = mongoose.model('Order', orderSchema);
