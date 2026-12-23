import { z } from 'zod';

export const cartItemInputSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().min(1),
  quantity: z.coerce.number().int().min(1).max(20)
});

export const applyCouponSchema = z.object({
  code: z.string().min(2).max(40)
});

export const checkoutQuoteSchema = z.object({
  items: z
    .array(
      z.object({
        variantId: z.string().min(1),
        quantity: z.coerce.number().int().min(1).max(20)
      })
    )
    .min(1),
  couponCode: z.string().optional().default(''),
  state: z.string().optional().default(''),
  pincode: z.string().optional().default('')
});

export const createCheckoutOrderSchema = z.object({
  items: z
    .array(
      z.object({
        variantId: z.string().min(1),
        quantity: z.coerce.number().int().min(1).max(20)
      })
    )
    .min(1),
  shippingAddress: z.object({
    fullName: z.string().min(2).max(120),
    phone: z.string().regex(/^[6-9]\d{9}$/, 'Valid 10-digit Indian mobile number required'),
    email: z.string().email(),
    line1: z.string().min(4).max(200),
    line2: z.string().max(200).optional().default(''),
    landmark: z.string().max(150).optional().default(''),
    city: z.string().min(2).max(100),
    state: z.string().min(2).max(100),
    pincode: z.string().regex(/^[1-9][0-9]{5}$/, 'Valid 6-digit Indian pincode required'),
    country: z.string().default('India')
  }),
  couponCode: z.string().optional().default(''),
  noReturnAcknowledged: z.literal(true, {
    error: 'You must acknowledge the No-Return Policy before placing your order.'
  }),
  idempotencyKey: z.string().min(8).max(120).optional()
});

export const verifyPaymentSchema = z.object({
  orderId: z.string().min(1),
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1)
});

export const retryOrderSchema = z.object({
  orderId: z.string().min(1)
});

export const recordPaymentFailureSchema = z.object({
  orderId: z.string().min(1),
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().optional().default(''),
  reason: z.string().max(500).optional().default('Payment failed at Razorpay gateway'),
  code: z.string().max(120).optional().default('')
});

export const orderStatusUpdateSchema = z.object({
  orderStatus: z.string().min(2),
  note: z.string().max(500).optional().default(''),
  processRefund: z.boolean().optional().default(false),
  refundAmountInr: z.coerce.number().positive().optional(),
  refundMode: z.enum(['razorpay', 'manual']).optional().default('razorpay'),
  manualReference: z.string().max(120).optional().default('')
});

export const complaintCreateSchema = z.object({
  orderNumber: z.string().min(3),
  customerName: z.string().min(2).max(120),
  customerEmail: z.string().email(),
  customerPhone: z.string().min(10).max(15),
  issueType: z.enum(['damaged_product', 'wrong_product', 'missing_product', 'manufacturing_defect']),
  affectedItemSku: z.string().optional().default(''),
  description: z.string().min(10).max(2000),
  images: z.array(z.string()).default([])
});

const couponBaseObject = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Coupon code must be at least 2 characters')
    .max(32, 'Coupon code cannot exceed 32 characters')
    .regex(/^[A-Za-z0-9_-]+$/, 'Coupon code can only contain letters, numbers, - and _'),
  description: z.string().trim().max(240).optional().default(''),
  type: z.enum(['percentage', 'fixed', 'free_shipping', 'brand', 'product']),
  value: z.coerce.number().min(0).default(0),
  maxDiscount: z
    .union([z.coerce.number().min(0), z.null(), z.literal('')])
    .optional()
    .transform((v) => (v === '' || v === null || v === undefined ? null : Number(v))),
  minOrderValue: z.coerce.number().min(0).optional().default(0),
  startDate: z.coerce.date().optional(),
  expiryDate: z.coerce.date(),
  usageLimit: z
    .union([z.coerce.number().int().min(1), z.null(), z.literal('')])
    .optional()
    .transform((v) => (v === '' || v === null || v === undefined ? null : Number(v))),
  perCustomerLimit: z
    .union([z.coerce.number().int().min(1), z.null(), z.literal('')])
    .optional()
    .transform((v) => (v === '' || v === null || v === undefined ? 1 : Number(v))),
  applicableBrands: z.array(z.string().min(1)).optional().default([]),
  applicableProducts: z.array(z.string().min(1)).optional().default([]),
  isPublic: z.boolean().optional().default(true),
  isActive: z.boolean().optional().default(true)
});

export const couponCreateSchema = couponBaseObject
  .refine((d) => !(['percentage', 'brand', 'product'].includes(d.type) && d.value > 100), {
    message: 'Percentage discount cannot exceed 100%',
    path: ['value']
  })
  .refine((d) => !d.startDate || d.expiryDate >= d.startDate, {
    message: 'Expiry date must be on or after start date',
    path: ['expiryDate']
  });

export const couponUpdateSchema = couponBaseObject
  .partial()
  .refine(
    (d) => !(d.type && ['percentage', 'brand', 'product'].includes(d.type) && typeof d.value === 'number' && d.value > 100),
    {
      message: 'Percentage discount cannot exceed 100%',
      path: ['value']
    }
  )
  .refine((d) => !(d.startDate && d.expiryDate && d.expiryDate < d.startDate), {
    message: 'Expiry date must be on or after start date',
    path: ['expiryDate']
  });
