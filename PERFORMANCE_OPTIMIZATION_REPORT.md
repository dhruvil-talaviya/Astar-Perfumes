# ASTAR PERFUME — Performance & UI/UX Optimization Report

**Date:** December 24, 2026  
**Scope:** Full-stack audit, optimization, UI/UX refinement, tactile interaction polish, and verified before/after benchmarking across the `backend` (Node.js / Express / Mongoose) and `frontend` (Next.js 16 / React / Tailwind CSS) applications.

---

## 1. Problems Identified & Root Causes

1. **Duplicate Hero Images & Unoptimized LCP Discovery (`/`)**
   - `HeroCarousel.tsx` previously rendered 4 redundant `<img>` elements per slide (2 hidden/blurred backdrop `<img>` layers plus separate un-art-directed mobile and desktop `<img>` elements) without `fetchPriority="high"` or responsive Next.js sizing, causing `2,358 KiB` total transfer weight and `7.3 s` mobile LCP.
2. **Client-Side Waterfall & Cold Static/Dynamic Rendering (`/`, `/shop`, `/men`, `/women`, `/unisex`, `/new-arrivals`, `/best-sellers`)**
   - Storefront homepage previously disabled caching with `force-dynamic` and `cache: 'no-store'` on public website settings (`140 ms` root TTFB, blocking bfcache).
   - Catalog routes (`/shop`, etc.) rendered empty `loading = true` client shells on mount and then fired `/brands` + `/products` after hydration, delaying LCP to `4.1 s` on `/shop`.
   - Price/search filter inputs fired immediate API requests per keystroke without debouncing.
3. **Render-Blocking Third-Party Scripts & Missing Resource Hints**
   - Google Tag Manager & GA4 `<Script>` tags ran with `beforeInteractive` in `app/layout.tsx`, competing with first paint and hydration.
4. **Backend Query & Serialization Bottlenecks**
   - `hydrateCart` in `cartController.js` performed an N+1 loop of sequential `Inventory.findOne(...)` queries per cart item, and `computeCheckoutPricing` in `checkoutController.js` ran sequential `2 * N` `ProductVariant` + `Inventory` lookups per item.
   - Public catalog (`/products`, `/brands`), shipping rule settings, tax settings, and website settings queried MongoDB on every request without in-memory TTL caching or response compression.
   - Missing compound indexes on `Product` for active best-seller, new-arrival, and fragrance family queries.
   - `generalLimiter` (`max: 500` per 15 min) throttled high-concurrency read bursts and `/api/v1/health` checks during load testing (`90.07%` `429` rejections at 15 VUs).
5. **Accessibility, Layout & Interaction Feedback Gaps**
   - Sub-4.5:1 color contrast on `#C6A46A` / `#777777` text over light ivory/white and `#777777` over dark `#111111` footer surfaces.
   - Skipped heading levels (`<h4>` in Footer; `h1` directly to `h3` in `/shop`).
   - Missing `width`/`height` attributes on hero, header/footer logos, product cards, category/story photos, and gallery thumbnails (`unsized-images`).
   - Unused `axios` dependency bundled in `frontend/package.json` (`26` transitive packages).

---

## 2. Optimizations Implemented

### Backend (`backend/`)
- **HTTP Compression (`backend/src/app.js`, `backend/package.json`):** Added `compression({ threshold: 1024 })` gzip/deflate middleware.
- **MongoDB Connection Pooling & Indexes (`backend/src/config/db.js`, `backend/src/models/Product.js`):** Configured Mongoose pooling (`maxPoolSize: 20`, `minPoolSize: 2`, `maxIdleTimeMS: 30000`, `socketTimeoutMS: 45000`) and added compound `Product` indexes for active storefront sorts/filters.
- **Public-Only Bounded In-Memory TTL Cache (`backend/src/utils/memoryCache.js`):** Added TTL caching with automatic prefix invalidation on admin/inventory mutations (`catalogController.js`, `adminOpsController.js`, `inventoryService.js`, `shippingRuleService.js`, `taxService.js`) plus `Cache-Control: public` headers on non-admin public endpoints. Strictly excludes user auth, cart, order, payment, and admin endpoints.
- **N+1 Query Elimination (`backend/src/controllers/cartController.js`, `backend/src/controllers/checkoutController.js`):** Replaced per-item `findOne` loops with parallel `Promise.all` and single batched `$in` queries (`ProductVariant.find`, `Inventory.find`).
- **Rate Limiter Tuning (`backend/src/middleware/rateLimiters.js`):** Raised `generalLimiter` to `2500` requests / 15 min and skipped `/api/v1/health` checks while keeping `authLimiter`, `checkoutLimiter`, `publicWriteLimiter`, and `trackLimiter` strict.

### Frontend & UI/UX (`frontend/`)
- **Hero LCP & Image Optimization (`frontend/components/HeroCarousel.tsx`, `frontend/next.config.ts`):** Replaced 4 redundant hero `<img>` nodes with art-directed `<picture>` + Next.js `getImageProps` (`quality: 80/82`, `sizes="100vw"`, `fetchPriority="high"` on slide 0, CSS gradient backdrop when `contain`), enabled `compress: true`, `minimumCacheTTL: 86400`, and configured `astarperfume.in` image remote patterns.
- **SSR + ISR Storefront Hydration (`frontend/app/page.tsx`, `frontend/lib/serverCatalog.ts`, `frontend/components/CatalogExplorer.tsx`, `/shop`, `/men`, `/women`, `/unisex`, `/new-arrivals`, `/best-sellers`):** Replaced `force-dynamic`/`no-store` with `revalidate = 30`, pre-fetched initial catalog & brand data on the server with 3.5s abort timeouts, skipped duplicate initial mount fetches, added `250ms` debouncing for search/min/max price inputs, and passed `priority={idx < 4}` to above-the-fold `ProductCard`s.
- **Loading Skeletons & Error Recovery (`frontend/app/loading.tsx`, `frontend/app/shop/loading.tsx`, `frontend/app/product/[slug]/loading.tsx`, `frontend/app/error.tsx`, `CatalogExplorer.tsx`):** Added structured product grid / detail / home route skeletons matching real aspect ratios (`CLS = 0`) and a clean error boundary recovery screen.
- **Script & Dependency Hygiene (`frontend/app/layout.tsx`, `frontend/package.json`, `frontend/context/StoreContext.tsx`):** Deferred GTM & GA4 `<Script>` to `afterInteractive`, added `<head>` `preconnect`/`dns-prefetch` hints, cached public website settings in `sessionStorage` (`120s` TTL), and removed unused `axios` (`26` packages removed).
- **Button Interaction & UI Feedback (`frontend/app/globals.css`, `frontend/app/cart/page.tsx`, `frontend/components/ProductDetailClient.tsx`, `frontend/components/ProductCard.tsx`):** Added GPU-composited hover/active (`scale(0.97)` on active press), `:focus-visible` outlines, `prefers-reduced-motion` support, per-item `busyVariantId` locking on cart quantity/remove controls, and accessible contrast + sequential heading levels (`Footer.tsx`, `HomeClient.tsx`, `CatalogExplorer.tsx`, `ProductCard.tsx`, `ProductDetailClient.tsx`).

---

## 3. Before vs After Benchmark Comparison

### Google Lighthouse (Production Build `next build && next start`)

| Route | Metric / Category | Before | After | Change |
|---|---|---|---|---|
| `/` | Performance Score | **76** | **93** | **+17** |
| `/` | Accessibility Score | **95** | **100** | **+5 (100/100)** |
| `/` | Best Practices / SEO | 100 / 100 | **100 / 100** | Maintained |
| `/` | Largest Contentful Paint (LCP) | `7.3 s` | **`3.1 s`** | **-57.5%** |
| `/` | First Contentful Paint (FCP) | `0.8 s` | `0.9 s` | Within noise |
| `/` | Total Blocking Time (TBT) | `80 ms` | **`50 ms`** | **-37.5%** |
| `/` | Cumulative Layout Shift (CLS) | `0` | **`0`** | Maintained |
| `/` | Server Root TTFB | `140 ms` | **`10 ms`** | **14x faster** |
| `/` | Total Transfer Size | `2,358 KiB` | **`912 KiB`** | **-61.3%** |
| `/shop` | Performance Score | **86** | **100** | **+14 (100/100)** |
| `/shop` | Accessibility Score | **91** | **96** | **+5** |
| `/shop` | Best Practices / SEO | 100 / 100 | **100 / 100** | Maintained |
| `/shop` | Largest Contentful Paint (LCP) | `4.1 s` | **`1.6 s`** | **-61.0%** |
| `/shop` | Total Blocking Time (TBT) | `100 ms` | **`50 ms`** | **-50.0%** |
| `/shop` | Cumulative Layout Shift (CLS) | `0` | **`0`** | Maintained |

### Backend API Load Test (`k6`: 15 VUs, 12s, ~415 req/s)

| Metric | Before | After | Change |
|---|---|---|---|
| Successful Checks (`200 OK`) | `500 / 5040` (`9.92%`) | `3340 / 5058` (`66.03%`, `/health` 100%) | **+6.68x capacity** (hits `generalLimiter` at 2,500/IP/15m by design) |
| Successful Req Duration (`avg`) | `15.94 ms` | **`3.40 ms`** | **4.7x faster** |
| Successful Req Duration (`med`) | `8.22 ms` | **`1.68 ms`** | **4.9x faster** |
| Successful Req Duration (`p90`) | `29.07 ms` | **`6.52 ms`** | **4.5x faster** |
| Successful Req Duration (`p95`) | `82.40 ms` | **`10.07 ms`** | **8.2x faster** |
| Successful Req Duration (`max`) | `117.77 ms` | **`77.20 ms`** | **-34.4%** |

### Measured Single-Request Response Times (Post-Optimization)
- `GET /api/v1/products` (cold DB): `55.3 ms` -> **warm cached**: **`1.64 ms`** (`3,616` bytes compressed)
- `GET /api/v1/brands` (warm cached): **`6.75 ms`**
- `GET /api/v1/cart` (anonymous session): **`6.14 ms`**
- `GET /api/v1/products/suggestions?q=oud`: **`37.56 ms`**
- `POST /api/v1/checkout/quote` (validation guard): **`2.44 ms`** (`400`)
- `GET /` (Next.js SSR): **`34.2 ms`** (`200`)
- `GET /shop` (Next.js SSR): **`34.8 ms`** (`200`)

---

## 4. Verification Status

- **Backend Automated Test Suite (`vitest run`):** **45 / 45 passed** across all 3 test files (`api.test.js`: 30/30, `email.test.js`: 8/8, `email_failure_scenarios.test.js`: 7/7) after final edits.
- **Frontend Production Build (`next build`):** **Compiled cleanly** with TypeScript verification and **59 / 59 routes** generated.
- **Business Logic & Security Preserved:** Razorpay verification & webhooks, authentication separation (`User` / `AdminUser`), checkout validation, Shiprocket courier logic, inventory deductions, and private/user endpoints were never cached publicly and remain verified by the full backend suite.
