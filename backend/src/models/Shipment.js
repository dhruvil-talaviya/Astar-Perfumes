import mongoose from 'mongoose';

const shipmentSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, unique: true, index: true },
    orderNumber: { type: String, required: true, index: true },
    provider: { type: String, enum: ['ilogistics', 'shipmozo', 'shiprocket'], default: 'ilogistics' },
    ilogisticsRefNo: { type: String, default: '', index: true },
    ilogisticsWarehouseId: { type: String, default: '' },
    shipmozoOrderId: { type: String, default: '', index: true },
    shipmozoWarehouseId: { type: String, default: '' },
    shiprocketOrderId: { type: String, default: '', index: true },
    shiprocketShipmentId: { type: String, default: '', index: true },
    awbCode: { type: String, default: '', index: true },
    courierCompanyId: { type: Number },
    courierName: { type: String, default: '' },
    courierRate: { type: Number, default: 0 },
    weightKg: { type: Number, default: 0.3 },
    dimensionsCm: {
      length: { type: Number, default: 14 },
      breadth: { type: Number, default: 10 },
      height: { type: Number, default: 18 }
    },
    pickupScheduledDate: { type: Date },
    pickupToken: { type: String, default: '' },
    labelUrl: { type: String, default: '' },
    manifestUrl: { type: String, default: '' },
    invoiceUrl: { type: String, default: '' },
    trackingUrl: { type: String, default: '' },
    currentStatus: { type: String, default: 'Pending Creation', index: true },
    estimatedDeliveryDate: { type: Date },
    deliveredAt: { type: Date },
    trackingHistory: [
      {
        status: { type: String },
        location: { type: String, default: '' },
        activity: { type: String, default: '' },
        date: { type: Date, default: Date.now }
      }
    ],
    retryCount: { type: Number, default: 0 },
    nextRetryAt: { type: Date },
    lastError: { type: String, default: '' },
    isCancelled: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export const Shipment = mongoose.model('Shipment', shipmentSchema);
