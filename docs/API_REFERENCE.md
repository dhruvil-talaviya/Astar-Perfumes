# Astar Perfumes — REST API Reference (`/api/v1`)

## Health
- `GET /api/v1/health` — Returns service status, timezone, and live integration configuration flags.

## Authentication & Account (`/api/v1/auth`)
- `POST /auth/register` — Register customer account, set HTTP-only refresh cookie.
- `POST /auth/login` — Authenticate and issue access token + refresh cookie.
- `POST /auth/google` — Verify Google OAuth ID token (`GOOGLE_CLIENT_ID`).
- `POST /auth/refresh` — Rotate refresh token (with reuse detection).
- `POST /auth/logout` — Revoke refresh token and clear cookie.
- `POST /auth/verify-email`, `POST /auth/forgot-password`, `POST /auth/reset-password`.
- `GET /auth/me`, `PATCH /auth/me`, `GET/POST/PATCH/DELETE /auth/addresses`.

## Catalog, Variants & Inventory
- `GET /brands`, `GET /brands/:slug`, `POST/PATCH/DELETE /brands`
- `GET /categories`, `POST/PATCH /categories`
- `GET /products` (filters: `brand`, `gender`, `fragranceFamily`, `size`, `minPrice`, `maxPrice`, `inStock`, `hasDiscount`, `isBestSeller`, `isNewArrival`, `search`, `sort`, `page`, `limit`)
- `GET /products/suggestions?q=...` — Live brand & perfume suggestions.
- `GET /products/:slug`, `POST/PATCH/DELETE /products`
- `GET /variants`, `POST /products/:productId/variants`, `PATCH/DELETE /variants/:id`
- `POST /products/:id/reviews`, `GET /reviews/admin`, `PATCH /reviews/:id/moderate`
- `GET /inventory`, `GET /inventory/alerts`, `GET /inventory/valuation`, `GET /inventory/movements`, `POST /inventory/adjust`

## Cart, Wishlist & Checkout
- `GET /cart`, `POST /cart/items`, `PATCH /cart/items/:variantId`, `DELETE /cart/items/:variantId`, `POST/DELETE /cart/coupon`
- `GET /wishlist`, `POST /wishlist/toggle`
- `POST /checkout/quote` — Server-side subtotal, coupon, shipping, GST, and stock validation.
- `POST /checkout/create-order` — Enforces `noReturnAcknowledged: true`, idempotency key, creates Razorpay order.
- `POST /checkout/verify-payment` — HMAC-SHA256 verification, atomic stock deduction, invoice/email/WhatsApp dispatch.
- `POST /checkout/reconcile/:paymentId` — Admin payment reconciliation against Razorpay API.

## Orders, Shiprocket & Webhooks
- `GET /orders/track?orderNumber=...&contact=...` — Public order & AWB tracking.
- `GET /orders/my`, `GET /orders/:id`, `GET /orders/:id/invoice` (PDF)
- `GET /orders/admin`, `PATCH /orders/:id/status`, `POST /orders/:id/notes`, `POST /orders/:id/refund`
- `GET /shipments/serviceability`, `GET /shipments`, `POST /shipments/orders/:orderId/ship`, `POST /shipments/:id/docs`, `POST /shipments/:id/sync`, `POST /shipments/:id/cancel`
- `POST /webhooks/razorpay` (raw JSON body HMAC verification), `POST /webhooks/shiprocket`, `GET/POST /webhooks/whatsapp`

## Suppliers, Purchases, Reports & Operations
- `GET/POST/PATCH /suppliers`, `GET /suppliers/:id`
- `GET/POST /purchases`, `POST /purchases/:id/receive`, `POST /purchases/:id/payment`
- `GET /reports/dashboard`, `GET /reports/timeline`, `GET /reports/detailed`
- `POST /ops/newsletter`, `POST /ops/contact`, `POST /ops/complaints`
- `GET/POST/PATCH /ops/coupons`, `GET/PATCH /ops/complaints`, `GET/POST /ops/expenses`, `GET/PUT /ops/tax-settings`, `GET/PUT /ops/settings/:key`, `GET /ops/customers`, `GET/POST /ops/staff`, `GET /ops/audit-logs`, `GET /ops/notifications`
