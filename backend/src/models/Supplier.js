import mongoose from 'mongoose';

const supplierSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    companyName: { type: String, required: true, trim: true },
    supplierType: { type: String, trim: true, default: 'Perfume Manufacturer / Supplier' },
    location: { type: String, trim: true, default: '' },
    contactPerson: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, lowercase: true, trim: true, default: '' },
    gstin: { type: String, uppercase: true, trim: true, default: '' },
    address: {
      line1: { type: String, default: '' },
      line2: { type: String, default: '' },
      city: { type: String, default: '' },
      state: { type: String, default: '' },
      pincode: { type: String, default: '' },
      country: { type: String, default: 'India' }
    },
    paymentTerms: { type: String, default: 'Net 15' },
    bankDetails: {
      accountName: { type: String, default: '' },
      accountNumber: { type: String, default: '' },
      ifscCode: { type: String, uppercase: true, default: '' },
      bankName: { type: String, default: '' },
      upiId: { type: String, default: '' }
    },
    brandsSupplied: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Brand' }],
    status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
    notes: { type: String, default: '' }
  },
  { timestamps: true }
);

supplierSchema.index({ companyName: 1, status: 1 });

export const Supplier = mongoose.model('Supplier', supplierSchema);
