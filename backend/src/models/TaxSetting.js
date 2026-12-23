import mongoose from 'mongoose';

const taxSettingSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, default: 'GST Standard Perfumes (18%)' },
    gstEnabled: { type: Boolean, default: true },
    hsnCode: { type: String, required: true, default: '33030050' },
    gstRate: { type: Number, required: true, default: 18, min: 0, max: 28 },
    cgstRate: { type: Number, default: 9 },
    sgstRate: { type: Number, default: 9 },
    igstRate: { type: Number, default: 18 },
    isInclusive: { type: Boolean, default: true },
    stateOfOrigin: { type: String, default: 'Maharashtra' },
    gstin: { type: String, uppercase: true, default: '' },
    legalBusinessName: { type: String, default: 'Astar Perfumes Retail Pvt. Ltd.' },
    businessAddress: { type: String, default: 'Mumbai, Maharashtra, India' },
    isDefault: { type: Boolean, default: true }
  },
  { timestamps: true }
);

export const TaxSetting = mongoose.model('TaxSetting', taxSettingSchema);
