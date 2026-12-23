# Integrations, Local Setup & Production Deployment Guide

## 1. Local Setup
1. Ensure MongoDB 7/8 is running on `mongodb://127.0.0.1:27017`.
2. Configure `/backend/.env` from `/backend/.env.example` and `/frontend/.env.local` from `/frontend/.env.example`.
3. Seed sample catalog (including DADA Perfumes 30ml/50ml/100ml/200ml variants, suppliers, coupons, and admin user):
   ```bash
   node scripts/seed.mjs
   ```
   - Default Super Admin: `admin@astarperfumes.com` / `Admin@Astar2026` (change immediately in production).
   - Default Customer: `customer@astarperfumes.com` / `Customer@2026`.
4. Run both servers:
   ```bash
   npm run dev
   ```

## 2. External Credentials Checklist
All integrations are production-wired and transparently check for credentials (returning `503 *_NOT_CONFIGURED` or logging `skipped_unconfigured` if omitted):
- **Razorpay**: Set `RAZORPAY_MODE=test|live`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and `NEXT_PUBLIC_RAZORPAY_KEY_ID`. Point Razorpay webhook to `https://api.astarperfumes.com/api/v1/webhooks/razorpay`.
- **Shiprocket**: Set `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, `SHIPROCKET_PICKUP_LOCATION`, `SHIPROCKET_PICKUP_PINCODE`, `SHIPROCKET_WEBHOOK_TOKEN`. Point Shiprocket webhook to `https://api.astarperfumes.com/api/v1/webhooks/shiprocket`.
- **WhatsApp Business Cloud API**: Set `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, and approve templates `astar_order_confirmed` and `astar_shipment_update`.
- **Google OAuth**: Set `GOOGLE_CLIENT_ID` and `NEXT_PUBLIC_GOOGLE_CLIENT_ID`.
- **SMTP Email**: Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`.
- **Cloudinary**: Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
- **Analytics**: Set `NEXT_PUBLIC_GA_MEASUREMENT_ID` and `NEXT_PUBLIC_META_PIXEL_ID`.

## 3. Production Deployment
- **Database (MongoDB Atlas)**: Enable Replica Set (default on Atlas), network IP allowlist for backend host, and automated daily snapshots (`mongodump` / Atlas Continuous Backup).
- **Backend (Render / Railway)**: Root directory `backend`, build command `npm install`, start command `npm start`, `NODE_ENV=production`, `COOKIE_SECURE=true`, `CORS_ORIGINS=https://astarperfumes.com`.
- **Frontend (Vercel)**: Root directory `frontend`, framework `Next.js`, set `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_SITE_URL`.
- **Legal Notice**: Review `/no-return-policy`, `/privacy-policy`, and `/terms` with Indian legal counsel before going live.
