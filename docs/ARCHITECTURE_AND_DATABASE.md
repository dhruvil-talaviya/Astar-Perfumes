# Astar Perfumes — Architecture & Database Design

## 1. System Overview
Astar Perfumes is a multi-brand perfume retail e-commerce and ERP platform built with a decoupled monorepo:
- **Frontend (`/frontend`)**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Motion, React Hook Form, Zod.
- **Backend (`/backend`)**: Node.js, Express 5, MongoDB + Mongoose, JWT + HTTP-only Refresh Token rotation, Zod validation, PDFKit invoice generation.
- **Timezone**: `Asia/Kolkata` (`IST`) consistently enforced across order numbers, financial aggregations, and UI timestamps.

## 2. Core Data Models (`/backend/src/models`)
- **Identity & Access**: `User` (RBAC roles: `customer`, `super_admin`, `admin`, `inventory_manager`, `order_manager`, `accounts_manager`), `Address`, `Customer`, `AuditLog`.
- **Multi-Brand & Multi-Size Catalog**: `Brand`, `Category`, `Product`, `ProductVariant` (independent SKU, barcode, purchasePrice, sellingPrice, mrp, discountPercent, weightGrams, dimensionsCm, images, active status per size like 30ml/50ml/100ml/200ml).
- **Inventory & Procurement**: `Inventory` (1:1 per `ProductVariant`, never combined across sizes), `StockMovement` (immutable ledger), `Supplier`, `PurchaseOrder`, `PurchaseItem`.
- **Commerce & Payments**: `Cart`, `Wishlist`, `Coupon`, `Order`, `OrderItem` (stores `unitPurchaseCost` snapshot at time of sale for accurate historical P&L), `Payment` (Razorpay order/payment IDs, method, gateway fees, webhook event deduplication), `Shipment` (Shiprocket AWB, label, manifest, tracking history).
- **Operations & Policy**: `Complaint` (No-Return Policy exception claims), `Review`, `Expense`, `TaxSetting` (GST HSN `33030050`), `Setting`, `Notification`, `NewsletterSubscriber`.

## 3. Atomic Concurrency & Financial Integrity
- **Single-deduction lock**: `Order.findOneAndUpdate({ _id, inventoryDeducted: false }, { $set: { inventoryDeducted: true } })` guarantees duplicate Razorpay verification requests or concurrent webhooks never deduct inventory twice.
- **Zero-oversell protection**: `Inventory.findOneAndUpdate({ variant, quantityOnHand: { $gte: qty } }, { $inc: { quantityOnHand: -qty } })` with compensating rollback prevents negative stock under simultaneous purchases.
- **Profit Calculation**:
  - `Gross Profit = Net Sales - Cost of Goods Sold (Order.totalPurchaseCost)`
  - `Net Profit = Gross Profit - (Payment Gateway Fees + Packaging + Shipping Expenses + Operating Expenses)`
  - Failed, cancelled, and refunded orders are excluded from revenue.
