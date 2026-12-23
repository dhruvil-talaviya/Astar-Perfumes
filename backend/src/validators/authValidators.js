import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().min(2).max(120).optional().or(z.literal('')),
  email: z.string().email(),
  phone: z.string().min(10).max(15).optional().or(z.literal('')),
  password: z.string().min(8).max(128)
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

export const googleAuthSchema = z.object({
  idToken: z.string().min(10)
});

export const forgotPasswordSchema = z.object({
  email: z.string().email('Enter a valid email address')
});

export const verifyResetOtpSchema = z.object({
  email: z.string().email('Enter your registered email address'),
  otp: z.string().regex(/^\d{4}$/, 'Enter the 4-digit OTP sent to your email')
});

export const resetPasswordSchema = z
  .object({
    email: z.string().email('Enter your registered email address'),
    otp: z.string().regex(/^\d{4}$/, 'Enter the 4-digit OTP sent to your email'),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
    confirmPassword: z.string().min(8, 'Confirm password must be at least 8 characters').max(128).optional()
  })
  .refine((data) => !data.confirmPassword || data.password === data.confirmPassword, {
    message: 'New password and confirm password do not match',
    path: ['confirmPassword']
  });

export const verifyEmailSchema = z.object({
  token: z.string().min(16)
});

export const updateProfileSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  phone: z.string().min(10).max(15).optional().or(z.literal(''))
});

export const addressSchema = z.object({
  label: z.enum(['Home', 'Work', 'Other']).default('Home'),
  fullName: z.string().min(2).max(120),
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  line1: z.string().min(4).max(200),
  line2: z.string().max(200).optional().default(''),
  landmark: z.string().max(150).optional().default(''),
  city: z.string().min(2).max(100),
  state: z.string().min(2).max(100),
  pincode: z.string().regex(/^[1-9][0-9]{5}$/, 'Enter a valid 6-digit Indian pincode'),
  country: z.string().default('India'),
  isDefault: z.boolean().optional().default(false)
});
