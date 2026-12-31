import mongoose from 'mongoose';

export const FRAGRANCE_FAMILIES = [
  'Woody',
  'Floral',
  'Oriental',
  'Fresh',
  'Citrus',
  'Aquatic',
  'Gourmand',
  'Spicy',
  'Amber',
  'Fougere',
  'Oud',
  'Musk'
];

export const CONCENTRATIONS = [
  'Parfum',
  'Extrait de Parfum',
  'Eau de Parfum',
  'Eau de Toilette',
  'Eau de Cologne',
  'Attar / Perfume Oil'
];

const imageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    alt: { type: String, default: '' },
    publicId: { type: String, default: '' }
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    brand: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand', required: true, index: true },
    supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', index: true, default: null },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', index: true },
    gender: { type: String, enum: ['men', 'women', 'unisex'], required: true, index: true },
    fragranceFamily: { type: String, enum: FRAGRANCE_FAMILIES, required: true, index: true },
    concentration: { type: String, enum: CONCENTRATIONS, default: 'Eau de Parfum' },
    shortDescription: { type: String, trim: true, default: '' },
    description: { type: String, required: true, trim: true },
    topNotes: { type: [String], default: [] },
    heartNotes: { type: [String], default: [] },
    baseNotes: { type: [String], default: [] },
    images: { type: [imageSchema], default: [] },
    videoUrl: { type: String, default: '' },
    countryOfOrigin: { type: String, trim: true, default: 'India' },
    manufacturerDetails: { type: String, trim: true, default: '' },
    ingredients: { type: String, trim: true, default: '' },
    specifications: { type: Map, of: String, default: {} },
    longevity: { type: String, default: '8-10 Hours' },
    sillage: { type: String, default: 'Moderate to Strong' },
    occasion: { type: [String], default: [] },
    isBestSeller: { type: Boolean, default: false, index: true },
    isNewArrival: { type: Boolean, default: false, index: true },
    isFeatured: { type: Boolean, default: false, index: true },
    isActive: { type: Boolean, default: true, index: true },
    minPrice: { type: Number, default: 0, index: true },
    maxPrice: { type: Number, default: 0 },
    averageRating: { type: Number, default: 0, min: 0, max: 5 },
    reviewCount: { type: Number, default: 0, min: 0 },
    totalSold: { type: Number, default: 0, min: 0, index: true },
    seoTitle: { type: String, default: '' },
    seoDescription: { type: String, default: '' }
  },
  { timestamps: true }
);

productSchema.index({ name: 'text', shortDescription: 'text', description: 'text', topNotes: 'text', heartNotes: 'text', baseNotes: 'text' });
productSchema.index({ isActive: 1, gender: 1, fragranceFamily: 1, minPrice: 1 });
productSchema.index({ brand: 1, isActive: 1 });
productSchema.index({ isActive: 1, totalSold: -1, isBestSeller: -1, createdAt: -1 });
productSchema.index({ isActive: 1, isNewArrival: -1, createdAt: -1 });

export const Product = mongoose.model('Product', productSchema);
