import { z } from 'zod';
import { CONCENTRATIONS, FRAGRANCE_FAMILIES } from '../models/Product.js';

export const brandSchema = z.object({
  name: z.string().min(1).max(120),
  slug: z.string().min(1).max(120).optional(),
  tagline: z.string().max(240).optional().default(''),
  description: z.string().max(3000).optional().default(''),
  logoUrl: z.string().optional().default(''),
  bannerUrl: z.string().optional().default(''),
  countryOfOrigin: z.string().optional().default(''),
  foundedYear: z.coerce.number().int().optional(),
  isFeatured: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
  displayOrder: z.coerce.number().int().optional().default(0),
  seoTitle: z.string().optional().default(''),
  seoDescription: z.string().optional().default('')
});

export const categorySchema = z.object({
  name: z.string().min(1).max(120),
  slug: z.string().min(1).max(120).optional(),
  description: z.string().optional().default(''),
  imageUrl: z.string().optional().default(''),
  isActive: z.boolean().optional().default(true),
  displayOrder: z.coerce.number().int().optional().default(0)
});

export const variantInputSchema = z.object({
  sizeLabel: z.string().min(1).max(40),
  sizeMl: z.coerce.number().positive(),
  sku: z.string().min(2).max(60),
  barcode: z.string().optional().default(''),
  purchasePrice: z.coerce.number().min(0),
  sellingPrice: z.coerce.number().min(0),
  mrp: z.coerce.number().min(0).optional(),
  autoActualPrice: z.boolean().optional(),
  stockQuantity: z.coerce.number().int().min(0).default(0),
  lowStockThreshold: z.coerce.number().int().min(0).default(5),
  weightGrams: z.coerce.number().positive().default(250),
  dimensionsCm: z
    .object({
      length: z.coerce.number().positive().default(12),
      width: z.coerce.number().positive().default(8),
      height: z.coerce.number().positive().default(16)
    })
    .optional(),
  images: z
    .array(
      z.object({
        url: z.string().min(1),
        alt: z.string().optional().default(''),
        publicId: z.string().optional().default('')
      })
    )
    .optional()
    .default([]),
  isActive: z.boolean().optional().default(true)
});

export const productSchema = z.object({
  name: z.string().min(2).max(180),
  slug: z.string().min(2).max(180).optional(),
  brand: z.string().min(1),
  supplier: z.string().optional().nullable(),
  category: z.string().optional().nullable(),
  gender: z.enum(['men', 'women', 'unisex']),
  fragranceFamily: z.enum(FRAGRANCE_FAMILIES),
  concentration: z.enum(CONCENTRATIONS).default('Eau de Parfum'),
  shortDescription: z.string().max(400).optional().default(''),
  description: z.string().min(10).max(6000),
  topNotes: z.array(z.string()).default([]),
  heartNotes: z.array(z.string()).default([]),
  baseNotes: z.array(z.string()).default([]),
  images: z
    .array(
      z.object({
        url: z.string().min(1),
        alt: z.string().optional().default(''),
        publicId: z.string().optional().default('')
      })
    )
    .default([]),
  videoUrl: z.string().optional().default(''),
  countryOfOrigin: z.string().optional().default('India'),
  manufacturerDetails: z.string().optional().default(''),
  ingredients: z.string().optional().default(''),
  specifications: z.record(z.string(), z.string()).optional().default({}),
  longevity: z.string().optional().default('8-10 Hours'),
  sillage: z.string().optional().default('Moderate to Strong'),
  occasion: z.array(z.string()).optional().default([]),
  isBestSeller: z.boolean().optional().default(false),
  isNewArrival: z.boolean().optional().default(false),
  isFeatured: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
  seoTitle: z.string().optional().default(''),
  seoDescription: z.string().optional().default(''),
  variants: z.array(variantInputSchema).optional()
});

export const stockAdjustmentSchema = z.object({
  variantId: z.string().min(1),
  quantityDelta: z.coerce.number().int().refine((n) => n !== 0, 'Quantity delta cannot be zero'),
  movementType: z.enum([
    'adjustment_in',
    'adjustment_out',
    'damaged_out',
    'replacement_out',
    'return_restock_in',
    'purchase_in'
  ]),
  reason: z.string().min(3).max(400),
  referenceNumber: z.string().optional().default('')
});

export const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().max(120).optional().default(''),
  comment: z.string().min(5).max(1500)
});
