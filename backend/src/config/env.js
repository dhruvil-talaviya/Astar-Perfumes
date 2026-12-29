import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5001),
  APP_NAME: z.string().default('Astar Perfumes'),
  TZ: z.string().default('Asia/Kolkata'),
  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/astar_perfumes'),
  FRONTEND_URL: z.string().default('http://localhost:3000'),
  BACKEND_URL: z.string().default('http://localhost:5001'),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),

  JWT_ACCESS_SECRET: z.string().min(16).default('dev_access_secret_change_in_production_12345'),
  JWT_REFRESH_SECRET: z.string().min(16).default('dev_refresh_secret_change_in_production_12345'),
  JWT_ADMIN_ACCESS_SECRET: z.string().min(16).default('dev_admin_access_secret_change_in_prod_98765'),
  JWT_ADMIN_REFRESH_SECRET: z.string().min(16).default('dev_admin_refresh_secret_change_in_prod_98765'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().positive().default(30),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  COOKIE_DOMAIN: z.string().optional().default(''),

  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(''),

  RAZORPAY_MODE: z.string().trim().pipe(z.enum(['test', 'live'])).default('test'),
  RAZORPAY_KEY_ID: z.string().trim().optional().default(''),
  RAZORPAY_KEY_SECRET: z.string().trim().optional().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().trim().optional().default(''),

  SHIPPING_PROVIDER: z.string().trim().pipe(z.enum(['ilogistics', 'shipmozo', 'shiprocket'])).default('ilogistics'),

  ILOGISTICS_ACCESS_TOKEN: z.string().trim().optional().default(''),
  ILOGISTICS_SECRET_KEY: z.string().trim().optional().default(''),
  ILOGISTICS_BASE_URL: z.string().trim().default('https://my.ithinklogistics.com/api_v3'),
  ILOGISTICS_WAREHOUSE_ID: z.string().trim().optional().default(''),
  ILOGISTICS_RETURN_ADDRESS_ID: z.string().trim().optional().default(''),
  ILOGISTICS_PICKUP_PINCODE: z.string().trim().default('395006'),
  ILOGISTICS_WEBHOOK_TOKEN: z.string().trim().optional().default(''),

  SHIPMOZO_PUBLIC_KEY: z.string().trim().optional().default(''),
  SHIPMOZO_PRIVATE_KEY: z.string().trim().optional().default(''),
  SHIPMOZO_BASE_URL: z.string().trim().default('https://shipping-api.com/app/api/v1'),
  SHIPMOZO_WAREHOUSE_ID: z.string().trim().optional().default(''),
  SHIPMOZO_PICKUP_PINCODE: z.string().trim().default('400001'),
  SHIPMOZO_WEBHOOK_TOKEN: z.string().trim().optional().default(''),

  SHIPROCKET_EMAIL: z.string().optional().default(''),
  SHIPROCKET_PASSWORD: z.string().optional().default(''),
  SHIPROCKET_BASE_URL: z.string().default('https://apiv2.shiprocket.in/v1/external'),
  SHIPROCKET_WEBHOOK_TOKEN: z.string().optional().default(''),
  SHIPROCKET_PICKUP_LOCATION: z.string().default('Primary'),
  SHIPROCKET_PICKUP_PINCODE: z.string().default('400001'),

  WHATSAPP_API_VERSION: z.string().default('v21.0'),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional().default(''),
  WHATSAPP_ACCESS_TOKEN: z.string().optional().default(''),
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: z.string().optional().default(''),
  WHATSAPP_BUSINESS_PHONE: z.string().optional().default('919999999999'),

  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  EMAIL_FROM: z.string().default('Astar Perfumes <orders@astarperfumes.com>'),
  EMAIL_REPLY_TO: z.string().optional().default(''),
  EMAIL_DAILY_LIMIT: z.coerce.number().int().positive().default(450),
  EMAIL_WEBHOOK_SECRET: z.string().optional().default(''),
  EMAIL_WORKER_INTERVAL_MS: z.coerce.number().int().positive().default(5000),
  EMAIL_JOB_LEASE_MS: z.coerce.number().int().positive().default(60000),

  CLOUDINARY_CLOUD_NAME: z.string().trim().optional().default(''),
  CLOUDINARY_API_KEY: z.string().trim().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().trim().optional().default(''),

  VAPID_PUBLIC_KEY: z.string().trim().optional().default(''),
  VAPID_PRIVATE_KEY: z.string().trim().optional().default(''),
  VAPID_SUBJECT: z.string().trim().optional().default('mailto:astarperfumes01@gmail.com')
});

const DEV_JWT_DEFAULTS = new Set([
  'dev_access_secret_change_in_production_12345',
  'dev_refresh_secret_change_in_production_12345',
  'dev_admin_access_secret_change_in_prod_98765',
  'dev_admin_refresh_secret_change_in_prod_98765'
]);

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', z.flattenError(parsed.error).fieldErrors);
  process.exit(1);
}

if (parsed.data.NODE_ENV === 'production') {
  const jwtKeys = [
    'JWT_ACCESS_SECRET',
    'JWT_REFRESH_SECRET',
    'JWT_ADMIN_ACCESS_SECRET',
    'JWT_ADMIN_REFRESH_SECRET'
  ];
  const weakKeys = jwtKeys.filter((k) => DEV_JWT_DEFAULTS.has(parsed.data[k]));
  if (weakKeys.length) {
    console.error(`FATAL: Production requires dedicated strong random secrets for: ${weakKeys.join(', ')}`);
    process.exit(1);
  }
  if (parsed.data.RAZORPAY_MODE === 'live') {
    if (!parsed.data.RAZORPAY_KEY_ID.startsWith('rzp_live_') || !parsed.data.RAZORPAY_KEY_SECRET) {
      console.error('FATAL: RAZORPAY_MODE=live requires valid rzp_live_* RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET');
      process.exit(1);
    }
    if (!parsed.data.RAZORPAY_WEBHOOK_SECRET) {
      console.error('FATAL: RAZORPAY_MODE=live requires RAZORPAY_WEBHOOK_SECRET');
      process.exit(1);
    }
  }
}

export const env = {
  ...parsed.data,
  corsOriginList: parsed.data.CORS_ORIGINS.split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  isProduction: parsed.data.NODE_ENV === 'production',
  isRazorpayConfigured: Boolean(parsed.data.RAZORPAY_KEY_ID && parsed.data.RAZORPAY_KEY_SECRET),
  get isIlogisticsConfigured() {
    return Boolean(this.ILOGISTICS_ACCESS_TOKEN && this.ILOGISTICS_SECRET_KEY);
  },
  get isShipmozoConfigured() {
    return Boolean(this.SHIPMOZO_PUBLIC_KEY && this.SHIPMOZO_PRIVATE_KEY);
  },
  get isShiprocketConfigured() {
    return Boolean(this.SHIPROCKET_EMAIL && this.SHIPROCKET_PASSWORD);
  },
  get isShippingConfigured() {
    return this.isIlogisticsConfigured || this.isShipmozoConfigured || this.isShiprocketConfigured;
  },
  get activeShippingProvider() {
    if (this.SHIPPING_PROVIDER === 'ilogistics' && this.isIlogisticsConfigured) return 'ilogistics';
    if (this.SHIPPING_PROVIDER === 'shiprocket' && this.isShiprocketConfigured) return 'shiprocket';
    if (this.SHIPPING_PROVIDER === 'shipmozo' && this.isShipmozoConfigured) return 'shipmozo';
    if (this.isIlogisticsConfigured) return 'ilogistics';
    if (this.isShipmozoConfigured) return 'shipmozo';
    if (this.isShiprocketConfigured) return 'shiprocket';
    return parsed.data.SHIPPING_PROVIDER;
  },
  isWhatsAppConfigured: Boolean(parsed.data.WHATSAPP_PHONE_NUMBER_ID && parsed.data.WHATSAPP_ACCESS_TOKEN),
  isSmtpConfigured: Boolean(parsed.data.SMTP_HOST && parsed.data.SMTP_USER && parsed.data.SMTP_PASS),
  isCloudinaryConfigured: Boolean(
    parsed.data.CLOUDINARY_CLOUD_NAME && parsed.data.CLOUDINARY_API_KEY && parsed.data.CLOUDINARY_API_SECRET
  ),
  isGoogleOAuthConfigured: Boolean(parsed.data.GOOGLE_CLIENT_ID)
};

// Ensure Asia/Kolkata timezone globally for date operations
process.env.TZ = env.TZ;
