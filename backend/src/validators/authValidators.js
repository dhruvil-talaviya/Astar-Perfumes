import { z } from 'zod';

export const STRICT_EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
export const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
export const INDIAN_PINCODE_REGEX = /^[1-9][0-9]{5}$/;

export const strictEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(STRICT_EMAIL_REGEX, 'Enter a valid email address (e.g. name@domain.com)')
  .refine((v) => !v.includes('..'), 'Enter a valid email address');

export const strictPasswordSchema = z
  .string()
  .min(6, 'Password must be 6 to 10 characters')
  .max(10, 'Password must be 6 to 10 characters')
  .refine((v) => !/\s/.test(v), 'Password cannot contain spaces')
  .refine((v) => /[a-zA-Z]/.test(v), 'Password must include at least one letter')
  .refine((v) => /[0-9]/.test(v), 'Password must include at least one number')
  .refine((v) => /@/.test(v), 'Password must include @');

export const indianMobileSchema = z
  .string()
  .trim()
  .regex(INDIAN_MOBILE_REGEX, 'Enter a valid 10-digit Indian mobile number');

export const indianPincodeSchema = z
  .string()
  .trim()
  .regex(INDIAN_PINCODE_REGEX, 'Enter a valid 6-digit Indian pincode');

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(120).optional().or(z.literal('')),
  email: strictEmailSchema,
  phone: indianMobileSchema.optional().or(z.literal('')),
  password: strictPasswordSchema
});

export const loginSchema = z.object({
  email: strictEmailSchema,
  password: strictPasswordSchema
});

export const googleAuthSchema = z.object({
  idToken: z.string().min(10)
});

export const forgotPasswordSchema = z.object({
  email: strictEmailSchema
});

export const verifyResetOtpSchema = z.object({
  email: strictEmailSchema,
  otp: z.string().regex(/^\d{4}$/, 'Enter the 4-digit OTP sent to your email')
});

export const resetPasswordSchema = z
  .object({
    email: strictEmailSchema,
    otp: z.string().regex(/^\d{4}$/, 'Enter the 4-digit OTP sent to your email'),
    password: strictPasswordSchema,
    confirmPassword: strictPasswordSchema.optional()
  })
  .refine((data) => !data.confirmPassword || data.password === data.confirmPassword, {
    message: 'New password and confirm password do not match',
    path: ['confirmPassword']
  });

export const verifyEmailSchema = z.object({
  token: z.string().min(16)
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: indianMobileSchema.optional().or(z.literal(''))
});

export const addressSchema = z.object({
  label: z.enum(['Home', 'Work', 'Other']).default('Home'),
  fullName: z.string().trim().min(2).max(120),
  phone: indianMobileSchema,
  line1: z.string().trim().min(4).max(200),
  line2: z.string().trim().max(200).optional().default(''),
  landmark: z.string().trim().max(150).optional().default(''),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  pincode: indianPincodeSchema,
  country: z.string().default('India'),
  isDefault: z.boolean().optional().default(false)
});
