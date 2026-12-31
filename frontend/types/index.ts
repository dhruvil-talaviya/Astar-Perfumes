export interface ImageAsset {
  url: string;
  alt?: string;
  publicId?: string;
}

export interface Brand {
  _id: string;
  name: string;
  slug: string;
  tagline?: string;
  description?: string;
  logoUrl?: string;
  bannerUrl?: string;
  countryOfOrigin?: string;
  foundedYear?: number;
  isFeatured?: boolean;
  isActive?: boolean;
  productCount?: number;
}

export interface ProductVariant {
  _id: string;
  sizeLabel: string;
  sizeMl: number;
  sku: string;
  barcode?: string;
  purchasePrice?: number;
  sellingPrice: number;
  mrp: number;
  discountPercent: number;
  stockQuantity: number;
  weightGrams?: number;
  dimensionsCm?: { length: number; width: number; height: number };
  images?: ImageAsset[];
  isActive: boolean;
}

export interface Product {
  _id: string;
  name: string;
  slug: string;
  brand: Brand;
  gender: 'men' | 'women' | 'unisex';
  fragranceFamily: string;
  concentration: string;
  shortDescription?: string;
  description: string;
  topNotes: string[];
  heartNotes: string[];
  baseNotes: string[];
  images: ImageAsset[];
  videoUrl?: string;
  countryOfOrigin?: string;
  manufacturerDetails?: string;
  ingredients?: string;
  specifications?: Record<string, string>;
  longevity?: string;
  sillage?: string;
  occasion?: string[];
  isBestSeller?: boolean;
  isNewArrival?: boolean;
  isFeatured?: boolean;
  minPrice: number;
  maxPrice: number;
  averageRating: number;
  reviewCount: number;
  variants: ProductVariant[];
}

export interface CartItem {
  product: {
    _id: string;
    name: string;
    slug: string;
    brand: { _id: string; name: string; slug: string };
    gender?: 'men' | 'women' | 'unisex';
    images: ImageAsset[];
    concentration: string;
  };
  variant: ProductVariant;
  quantity: number;
  lineTotal: number;
  inStock: boolean;
}

export interface AvailableCoupon {
  _id: string;
  code: string;
  description?: string;
  type: 'percentage' | 'fixed' | 'free_shipping' | 'brand' | 'product';
  value: number;
  maxDiscount?: number | null;
  minOrderValue: number;
  minQuantity?: number;
  applyPerSet?: boolean;
  firstOrderOnly?: boolean;
  applicableGenders?: string[];
  applicableBrandIds?: string[];
  applicableProductIds?: string[];
  conditionSummary?: string;
  expiryDate: string;
  scopeLabel?: string;
  eligible: boolean;
  potentialDiscount: number;
  reason?: string;
}

export interface CartState {
  items: CartItem[];
  couponCode: string;
  appliedCoupon?: {
    code: string;
    type: string;
    value: number;
    maxDiscount?: number | null;
    minOrderValue?: number;
    minQuantity?: number;
    applyPerSet?: boolean;
    firstOrderOnly?: boolean;
    applicableGenders?: string[];
    applicableBrandIds?: string[];
    applicableProductIds?: string[];
    description?: string;
  } | null;
  couponError?: string;
  availableCoupons?: AvailableCoupon[];
  subtotal: number;
  discountAmount: number;
  shippingDiscount?: number;
  shippingCharge: number;
  gstEnabled?: boolean;
  taxRate?: number;
  taxInclusive?: boolean;
  taxAmount?: number;
  totalAmount: number;
  totalWeightGrams: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: 'customer';
  avatar?: string;
  isEmailVerified?: boolean;
}

export interface Address {
  _id: string;
  label: 'Home' | 'Work' | 'Other';
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  isDefault: boolean;
}
