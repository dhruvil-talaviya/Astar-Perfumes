import crypto from 'node:crypto';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Configure test env BEFORE importing app
process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_key_for_astar_123456';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_key_for_astar_123456';
process.env.RAZORPAY_KEY_ID = 'rzp_test_astar123';
process.env.RAZORPAY_KEY_SECRET = 'test_razorpay_secret_987654';
process.env.RAZORPAY_WEBHOOK_SECRET = 'test_webhook_secret_123456';
process.env.SMTP_PASS = '';

const { createApp } = await import('../src/app.js');
const {
  AdminUser,
  Brand,
  Cart,
  Coupon,
  Inventory,
  Order,
  OrderItem,
  Payment,
  Product,
  ProductVariant,
  Supplier,
  TaxSetting,
  User
} = await import('../src/models/index.js');
const { finalizePaidOrder, reconcileExpiredOrderIfNeeded, reconcileExpiredPendingOrders } = await import(
  '../src/controllers/checkoutController.js'
);
const { executeRazorpayRequest } = await import('../src/services/razorpayService.js');
const { emitAdminNotification } = await import('../src/services/adminNotificationService.js');
const { setWebPushTransportForTests } = await import('../src/services/webPushService.js');
const { AdminPushSubscription } = await import('../src/models/index.js');
const { errorHandler } = await import('../src/middleware/errorHandler.js');

let mongod;
let app;
let adminToken;
let customerToken;
let dadaBrand;
let dadaProduct;
let variant30;
let variant50;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  app = createApp();

  const adminHash = await AdminUser.hashPassword('Admin@123');
  await AdminUser.create({
    staffCode: 'ASTAR-TEST-1',
    name: 'Astar Admin',
    email: 'admin@astar.test',
    passwordHash: adminHash,
    role: 'admin'
  });

  const adminLogin = await request(app)
    .post('/api/v1/admin-auth/login')
    .send({ email: 'admin@astar.test', password: 'Admin@123' });
  adminToken = adminLogin.body.data.accessToken;

  const reg = await request(app)
    .post('/api/v1/auth/register')
    .send({ name: 'Test Customer', email: 'cust@astar.test', phone: '9876543210', password: 'User@1234' });
  customerToken = reg.body.data.accessToken;

  dadaBrand = await Brand.create({ name: 'DADA Perfumes', slug: 'dada-perfumes', isFeatured: true });

  const prodRes = await request(app)
    .post('/api/v1/products')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      name: 'DADA Noir Reserve',
      brand: String(dadaBrand._id),
      gender: 'men',
      fragranceFamily: 'Woody',
      description: 'Test DADA fragrance with separate 30ml and 50ml variants.',
      variants: [
        { sizeLabel: '30ml', sizeMl: 30, sku: 'DADA-30', purchasePrice: 150, sellingPrice: 299, mrp: 399, stockQuantity: 5 },
        { sizeLabel: '50ml', sizeMl: 50, sku: 'DADA-50', purchasePrice: 220, sellingPrice: 449, mrp: 599, stockQuantity: 10 }
      ]
    });
  dadaProduct = prodRes.body.data.product;
  variant30 = prodRes.body.data.variants.find((v) => v.sizeLabel === '30ml');
  variant50 = prodRes.body.data.variants.find((v) => v.sizeLabel === '50ml');

  await Coupon.create({
    code: 'DADA15',
    type: 'brand',
    value: 15,
    maxDiscount: 200,
    minOrderValue: 299,
    applicableBrands: [dadaBrand._id],
    expiryDate: new Date(Date.now() + 86400000),
    perCustomerLimit: 2
  });
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

describe('Astar Perfumes Core API & Edge Cases', () => {
  it('enforces isolation: rejects customer token (401) on admin routes and removes staff RBAC routes (404)', async () => {
    const custRes = await request(app)
      .get('/api/v1/reports/dashboard')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custRes.status).toBe(401);

    const staffRes = await request(app)
      .get('/api/v1/ops/staff')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(staffRes.status).toBe(404);
  });

  it('rotates refresh token via HTTP-only cookie and rejects reused refresh token', async () => {
    const agent = request.agent(app);
    const loginRes = await agent
      .post('/api/v1/auth/login')
      .send({ email: 'cust@astar.test', password: 'User@1234' });
    expect(loginRes.status).toBe(200);
    const firstCookies = loginRes.headers['set-cookie'];

    const refreshRes = await agent.post('/api/v1/auth/refresh');
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toBeTruthy();

    // Replay old cookie -> should trigger reuse detection & reject 401
    const replayRes = await request(app).post('/api/v1/auth/refresh').set('Cookie', firstCookies);
    expect(replayRes.status).toBe(401);
  });

  it('maintains separate pricing and inventory per size variant (30ml vs 50ml)', async () => {
    const res = await request(app).get('/api/v1/products/dada-noir-reserve');
    expect(res.status).toBe(200);
    expect(res.body.data.variants).toHaveLength(2);
    const v30 = res.body.data.variants.find((v) => v.sizeLabel === '30ml');
    const v50 = res.body.data.variants.find((v) => v.sizeLabel === '50ml');
    expect(v30.sellingPrice).toBe(299);
    expect(v30.stockQuantity).toBe(5);
    expect(v50.sellingPrice).toBe(449);
    expect(v50.stockQuantity).toBe(10);
    // Purchase price must not leak to public shopper
    expect(v30.purchasePrice).toBeUndefined();
  });

  it('calculates checkout quote accurately on backend and validates coupons', async () => {
    const quoteRes = await request(app)
      .post('/api/v1/checkout/quote')
      .send({
        items: [{ variantId: String(variant50._id), quantity: 2 }],
        couponCode: 'DADA15',
        state: 'Maharashtra',
        pincode: '400001'
      });
    expect(quoteRes.status).toBe(200);
    expect(quoteRes.body.data.subtotal).toBe(898);
    expect(quoteRes.body.data.discountAmount).toBe(134.7);
    expect(quoteRes.body.data.shippingCharge).toBe(100);
  });

  it('blocks checkout when stock is insufficient and requires No-Return Policy acknowledgment', async () => {
    const noAck = await request(app)
      .post('/api/v1/checkout/create-order')
      .send({
        items: [{ variantId: String(variant30._id), quantity: 1 }],
        shippingAddress: {
          fullName: 'Ananya',
          phone: '9876543210',
          email: 'cust@astar.test',
          line1: '101 Marine Drive',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400001'
        },
        noReturnAcknowledged: false
      });
    expect(noAck.status).toBe(400);

    const outOfStock = await request(app)
      .post('/api/v1/checkout/create-order')
      .send({
        items: [{ variantId: String(variant30._id), quantity: 10 }],
        shippingAddress: {
          fullName: 'Ananya',
          phone: '9876543210',
          email: 'cust@astar.test',
          line1: '101 Marine Drive',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400001'
        },
        noReturnAcknowledged: true
      });
    expect(outOfStock.status).toBe(409);
  });

  it('verifies Razorpay signature, rejects invalid signatures, and deducts inventory exactly once on duplicate verify/webhook', async () => {
    const rzpOrderId = 'order_test_99001';
    const rzpPaymentId = 'pay_test_99001';

    const order = await Order.create({
      orderNumber: 'AST-TEST-0001',
      customerEmail: 'cust@astar.test',
      customerPhone: '9876543210',
      isGuest: true,
      shippingAddress: {
        fullName: 'Test Buyer',
        phone: '9876543210',
        email: 'cust@astart.test',
        line1: 'Bandra West',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400050'
      },
      subtotal: 598,
      discountAmount: 0,
      shippingCharge: 79,
      taxAmount: 103.27,
      totalAmount: 677,
      totalPurchaseCost: 300, // 2 * 150
      noReturnAcknowledged: true,
      noReturnAcknowledgedAt: new Date(),
      razorpayOrderId: rzpOrderId
    });

    const item = await OrderItem.create({
      order: order._id,
      product: dadaProduct._id,
      variant: variant30._id,
      brand: dadaBrand._id,
      productName: 'DADA Noir Reserve',
      brandName: 'DADA Perfumes',
      sizeLabel: '30ml',
      sku: 'DADA-30',
      quantity: 2,
      unitMrp: 399,
      unitSellingPrice: 299,
      unitPurchaseCost: 150,
      lineTotal: 598,
      linePurchaseCost: 300
    });
    order.items = [item._id];
    await order.save();

    await Payment.create({
      order: order._id,
      orderNumber: order.orderNumber,
      razorpayOrderId: rzpOrderId,
      amount: 677,
      amountPaise: 67700
    });

    // 1. Reject bad signature
    const badVerify = await request(app).post('/api/v1/checkout/verify-payment').send({
      orderId: String(order._id),
      razorpayOrderId: rzpOrderId,
      razorpayPaymentId: rzpPaymentId,
      razorpaySignature: 'invalid_sig'
    });
    expect(badVerify.status).toBe(400);

    // Reset order status after failed attempt for valid signature check
    await Order.findByIdAndUpdate(order._id, { paymentStatus: 'pending', orderStatus: 'Pending Payment' });

    // 2. Valid HMAC-SHA256 signature verification
    const validSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${rzpOrderId}|${rzpPaymentId}`)
      .digest('hex');

    const goodVerify = await request(app).post('/api/v1/checkout/verify-payment').send({
      orderId: String(order._id),
      razorpayOrderId: rzpOrderId,
      razorpayPaymentId: rzpPaymentId,
      razorpaySignature: validSig
    });
    expect(goodVerify.status).toBe(200);
    expect(goodVerify.body.data.order.orderStatus).toBe('Confirmed');

    // 3. Duplicate verification must NOT deduct stock again
    const dupVerify = await request(app).post('/api/v1/checkout/verify-payment').send({
      orderId: String(order._id),
      razorpayOrderId: rzpOrderId,
      razorpayPaymentId: rzpPaymentId,
      razorpaySignature: validSig
    });
    expect(dupVerify.status).toBe(200);
    expect(dupVerify.body.data.alreadyProcessed).toBe(true);

    // 4. Duplicate webhook must be idempotent
    const webhookBody = JSON.stringify({
      event: 'payment.captured',
      created_at: Math.floor(Date.now() / 1000),
      payload: { payment: { entity: { id: rzpPaymentId, order_id: rzpOrderId, method: 'upi', fee: 1500, tax: 270, status: 'captured' } } }
    });
    const webhookSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(webhookBody)
      .digest('hex');

    const whRes = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', webhookSig)
      .set('x-razorpay-event-id', 'evt_1')
      .send(webhookBody);
    expect(whRes.status).toBe(200);

    // Stock of 30ml started at 5; 2 units ordered -> must be exactly 3
    const inv = await Inventory.findOne({ variant: variant30._id });
    expect(inv.quantityOnHand).toBe(3);
  });

  it('prevents overselling under simultaneous finalizePaidOrder calls', async () => {
    // Remaining stock for 30ml is 3. Launch two concurrent orders of 2 units each.
    const makeOrder = async (num) => {
      const o = await Order.create({
        orderNumber: num,
        customerEmail: 'cust@astar.test',
        customerPhone: '9876543210',
        isGuest: true,
        shippingAddress: {
          fullName: 'Concurrent User',
          phone: '9876543210',
          email: 'cust@astar.test',
          line1: 'Colaba',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400001'
        },
        subtotal: 598,
        shippingCharge: 0,
        taxAmount: 91,
        totalAmount: 598,
        totalPurchaseCost: 300,
        noReturnAcknowledged: true,
        noReturnAcknowledgedAt: new Date()
      });
      const oi = await OrderItem.create({
        order: o._id,
        product: dadaProduct._id,
        variant: variant30._id,
        brand: dadaBrand._id,
        productName: 'DADA Noir Reserve',
        brandName: 'DADA Perfumes',
        sizeLabel: '30ml',
        sku: 'DADA-30',
        quantity: 2,
        unitMrp: 399,
        unitSellingPrice: 299,
        unitPurchaseCost: 150,
        lineTotal: 598,
        linePurchaseCost: 300
      });
      o.items = [oi._id];
      await o.save();
      return o;
    };

    const [o1, o2] = await Promise.all([makeOrder('AST-CONC-1'), makeOrder('AST-CONC-2')]);
    const [r1, r2] = await Promise.all([finalizePaidOrder(o1._id), finalizePaidOrder(o2._id)]);

    const confirmedCount = [r1, r2].filter((r) => !r.stockConflict).length;
    const conflictCount = [r1, r2].filter((r) => r.stockConflict).length;
    expect(confirmedCount).toBe(1);
    expect(conflictCount).toBe(1);

    const inv = await Inventory.findOne({ variant: variant30._id });
    expect(inv.quantityOnHand).toBe(1); // 3 - 2 = 1, never negative!
  });

  it('increases stock automatically when a supplier purchase order is received and updates P&L accurately', async () => {
    const supRes = await request(app)
      .post('/api/v1/suppliers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'DADA Wholesale', companyName: 'DADA Dist Pvt Ltd', phone: '9820001111' });
    expect(supRes.status).toBe(201);

    const poRes = await request(app)
      .post('/api/v1/purchases')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        supplierId: supRes.body.data._id,
        invoiceNumber: 'INV-DADA-01',
        markReceived: false,
        items: [{ variantId: String(variant30._id), quantity: 10, unitCost: 150, gstPercent: 18 }]
      });
    expect(poRes.status).toBe(201);

    const receiveRes = await request(app)
      .post(`/api/v1/purchases/${poRes.body.data._id}/receive`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(receiveRes.status).toBe(200);

    const invAfterPo = await Inventory.findOne({ variant: variant30._id });
    expect(invAfterPo.quantityOnHand).toBe(11); // 1 + 10

    const reportRes = await request(app)
      .get('/api/v1/reports/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(reportRes.status).toBe(200);
    // 2 confirmed orders (each 598 net sales + 300 COGS) -> Net sales >= 1196, Gross profit >= 596
    expect(reportRes.body.data.kpis.totalOrders).toBe(2);
    expect(reportRes.body.data.kpis.grossProfit).toBeGreaterThan(0);
  });

  it('keeps AdminUser and customer User 100% isolated across auth endpoints', async () => {
    const emailOnlyReg = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'emailonly@astar.test', password: 'User@1234' });
    expect(emailOnlyReg.status).toBe(201);
    expect(emailOnlyReg.body.data.user.name).toBe('emailonly');

    // Customer cannot log into admin-auth
    const custAdminAttempt = await request(app)
      .post('/api/v1/admin-auth/login')
      .send({ email: 'emailonly@astar.test', password: 'User@1234' });
    expect(custAdminAttempt.status).toBe(401);

    // Admin cannot log into customer auth
    const adminCustAttempt = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@astar.test', password: 'Admin@123' });
    expect(adminCustAttempt.status).toBe(401);

    // Admin logs into admin-auth cleanly
    const adminLoginRes = await request(app)
      .post('/api/v1/admin-auth/login')
      .send({ email: 'admin@astar.test', password: 'Admin@123' });
    expect(adminLoginRes.status).toBe(200);
    expect(adminLoginRes.body.data.admin.role).toBe('admin');
  });

  it('estimates shipping rules cleanly by subtotal, weight, and pincode', async () => {
    const est = await request(app).get('/api/v1/shipments/estimate?pincode=400001&weightGrams=300&subtotal=499');
    expect(est.status).toBe(200);
    expect(est.body.data.shippingCharge).toBe(100);
    expect(est.body.data.freeShippingThreshold).toBe(0);

    // Admin can customize parcel shipping price anytime and see immediate updates
    const updateShip = await request(app)
      .put('/api/v1/ops/settings/shipping')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        standardCharge: 120,
        freeShippingThreshold: 1499,
        weightSurchargePer500g: 0,
        remoteZoneSurcharge: 0
      });
    expect(updateShip.status).toBe(200);

    const estBelow = await request(app).get('/api/v1/shipments/estimate?pincode=400001&weightGrams=300&subtotal=999');
    expect(estBelow.body.data.shippingCharge).toBe(120);

    const estAbove = await request(app).get('/api/v1/shipments/estimate?pincode=400001&weightGrams=300&subtotal=1600');
    expect(estAbove.body.data.shippingCharge).toBe(0);

    // Restore default ₹100 flat parcel shipping so subsequent tests remain consistent
    await request(app)
      .put('/api/v1/ops/settings/shipping')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ standardCharge: 100, freeShippingThreshold: 0, weightSurchargePer500g: 0, remoteZoneSurcharge: 0 });
  });

  it('allows customer to submit a No-Return exception complaint and admin to review it', async () => {
    const cmpRes = await request(app).post('/api/v1/ops/complaints').send({
      orderNumber: 'AST-TEST-0001',
      customerName: 'Test Buyer',
      customerEmail: 'cust@astar.test',
      customerPhone: '9876543210',
      issueType: 'damaged_product',
      description: 'Outer bottle atomizer leaked during transit.'
    });
    expect(cmpRes.status).toBe(201);

    const revRes = await request(app)
      .patch(`/api/v1/ops/complaints/${cmpRes.body.data._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'approved_replacement', adminNotes: 'Approved replacement dispatch' });
    expect(revRes.status).toBe(200);
    expect(revRes.body.data.status).toBe('approved_replacement');
  });

  it('clears both guest session cart and user cart when paid order finalizes', async () => {
    const guestSession = 'guest_clear_test_123';
    const addCartRes = await request(app)
      .post('/api/v1/cart/items')
      .set('x-cart-session', guestSession)
      .send({ productId: String(dadaProduct._id), variantId: String(variant50._id), quantity: 1 });
    expect(addCartRes.status).toBe(200);
    expect(addCartRes.body.data.items.length).toBe(1);

    const guestOrder = await Order.create({
      orderNumber: 'AST-GUEST-CLR-1',
      cartSessionId: guestSession,
      customerEmail: 'guestclr@astar.test',
      customerPhone: '9876543210',
      isGuest: true,
      shippingAddress: {
        fullName: 'Guest Clear',
        phone: '9876543210',
        line1: '101 Marine Drive',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400001'
      },
      subtotal: 449,
      shippingCharge: 79,
      totalAmount: 528,
      totalPurchaseCost: 220,
      noReturnAcknowledged: true,
      noReturnAcknowledgedAt: new Date()
    });
    const guestItem = await OrderItem.create({
      order: guestOrder._id,
      product: dadaProduct._id,
      variant: variant50._id,
      brand: dadaBrand._id,
      productName: dadaProduct.name,
      brandName: dadaBrand.name,
      sizeLabel: '50ml',
      sku: 'DADA-50',
      quantity: 1,
      unitMrp: 599,
      unitSellingPrice: 449,
      unitPurchaseCost: 220,
      lineTotal: 449,
      linePurchaseCost: 220
    });
    guestOrder.items = [guestItem._id];
    await guestOrder.save();

    await finalizePaidOrder(guestOrder._id, { razorpayPaymentId: 'pay_guest_clear_1' });

    const cartAfter = await Cart.findOne({ sessionId: guestSession }).lean();
    expect(cartAfter.items.length).toBe(0);
    expect(cartAfter.couponCode).toBe('');
  });

  it('merges guest cart on email-only registration and lets the new user complete an order', async () => {
    const guestSession = 'guest_merge_order_1';
    const addRes = await request(app)
      .post('/api/v1/cart/items')
      .set('x-cart-session', guestSession)
      .send({ productId: String(dadaProduct._id), variantId: String(variant50._id), quantity: 1 });
    expect(addRes.status).toBe(200);

    // Email + password only registration (no name/phone needed)
    const regRes = await request(app)
      .post('/api/v1/auth/register')
      .set('x-cart-session', guestSession)
      .send({ email: 'newbuyer@astar.test', password: 'NewUs@123' });
    expect(regRes.status).toBe(201);
    const token = regRes.body.data.accessToken;
    expect(token).toBeTruthy();

    // Merged cart is immediately visible to the new account
    const myCartRes = await request(app)
      .get('/api/v1/cart')
      .set('Authorization', `Bearer ${token}`);
    expect(myCartRes.status).toBe(200);
    expect(myCartRes.body.data.items.length).toBe(1);
    expect(String(myCartRes.body.data.items[0].variant._id)).toBe(String(variant50._id));

    // Create & finalize an order as that newly registered user
    const quoteRes = await request(app)
      .post('/api/v1/checkout/quote')
      .set('Authorization', `Bearer ${token}`)
      .send({
        items: [{ variantId: String(variant50._id), quantity: 1 }],
        state: 'Maharashtra',
        pincode: '400001'
      });
    expect(quoteRes.status).toBe(200);

    const newOrder = await Order.create({
      orderNumber: 'AST-NEW-ACCT-1',
      user: regRes.body.data.user.id,
      customerEmail: 'newbuyer@astar.test',
      customerPhone: '9876543210',
      isGuest: false,
      shippingAddress: {
        fullName: 'New Buyer',
        phone: '9876543210',
        line1: '202 Colaba Causeway',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400001'
      },
      subtotal: 449,
      shippingCharge: 79,
      totalAmount: 528,
      totalPurchaseCost: 220,
      noReturnAcknowledged: true,
      noReturnAcknowledgedAt: new Date()
    });
    const newItem = await OrderItem.create({
      order: newOrder._id,
      product: dadaProduct._id,
      variant: variant50._id,
      brand: dadaBrand._id,
      productName: dadaProduct.name,
      brandName: dadaBrand.name,
      sizeLabel: '50ml',
      sku: 'DADA-50',
      quantity: 1,
      unitMrp: 599,
      unitSellingPrice: 449,
      unitPurchaseCost: 220,
      lineTotal: 449,
      linePurchaseCost: 220
    });
    newOrder.items = [newItem._id];
    await newOrder.save();

    await finalizePaidOrder(newOrder._id, { razorpayPaymentId: 'pay_new_acct_1' }, regRes.body.data.user.id);

    const myOrdersRes = await request(app)
      .get('/api/v1/orders/my')
      .set('Authorization', `Bearer ${token}`);
    expect(myOrdersRes.status).toBe(200);
    expect(myOrdersRes.body.data.some((o) => o.orderNumber === 'AST-NEW-ACCT-1')).toBe(true);

    const cartAfter = await request(app)
      .get('/api/v1/cart')
      .set('Authorization', `Bearer ${token}`);
    expect(cartAfter.body.data.items.length).toBe(0);
  });

  it('marks order and payment as failed on payment-failed without deducting inventory, and preserves paid orders', async () => {
    const invBefore = await Inventory.findOne({ variant: variant50._id }).lean();

    const failOrder = await Order.create({
      orderNumber: 'AST-FAIL-TEST-1',
      customerEmail: 'failtest@astar.test',
      customerPhone: '9876543210',
      isGuest: true,
      shippingAddress: {
        fullName: 'Fail Test',
        phone: '9876543210',
        line1: '10 Linking Road',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400050'
      },
      subtotal: 449,
      shippingCharge: 79,
      totalAmount: 528,
      totalPurchaseCost: 220,
      razorpayOrderId: 'order_fail_test_1',
      noReturnAcknowledged: true,
      noReturnAcknowledgedAt: new Date()
    });
    await Payment.create({
      order: failOrder._id,
      orderNumber: failOrder.orderNumber,
      razorpayOrderId: 'order_fail_test_1',
      amount: 528,
      amountPaise: 52800,
      status: 'created'
    });

    const failRes = await request(app)
      .post('/api/v1/checkout/payment-failed')
      .send({
        orderId: String(failOrder._id),
        razorpayOrderId: 'order_fail_test_1',
        razorpayPaymentId: 'pay_failed_1',
        reason: 'Authentication failed / bank declined',
        code: 'BAD_REQUEST_ERROR'
      });
    expect(failRes.status).toBe(200);
    expect(failRes.body.data.order.paymentStatus).toBe('failed');
    expect(failRes.body.data.order.orderStatus).toBe('Failed');

    const payDoc = await Payment.findOne({ razorpayOrderId: 'order_fail_test_1' }).lean();
    expect(payDoc.status).toBe('failed');
    expect(payDoc.failureReason).toContain('Authentication failed');

    const invAfter = await Inventory.findOne({ variant: variant50._id }).lean();
    expect(invAfter.quantityOnHand).toBe(invBefore.quantityOnHand);
  });

  it('supports paginated admin list queries while preserving legacy array mode when ?page is omitted', async () => {
    const paginatedVars = await request(app)
      .get('/api/v1/variants?page=1&limit=1')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(paginatedVars.status).toBe(200);
    expect(paginatedVars.body.data.items.length).toBe(1);
    expect(paginatedVars.body.data.pagination.page).toBe(1);
    expect(paginatedVars.body.data.pagination.total).toBeGreaterThanOrEqual(2);
    expect(paginatedVars.body.data.pagination.totalPages).toBeGreaterThanOrEqual(2);

    const legacyVars = await request(app)
      .get('/api/v1/variants')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(legacyVars.status).toBe(200);
    expect(Array.isArray(legacyVars.body.data)).toBe(true);

    const ordersPage = await request(app)
      .get('/api/v1/orders/admin?page=1&limit=2')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(ordersPage.status).toBe(200);
    expect(ordersPage.body.data.pagination.limit).toBe(2);
  });

  it('rotates admin refresh token atomically without VersionError 500 under concurrent requests', async () => {
    const agent = request.agent(app);
    const loginRes = await agent
      .post('/api/v1/admin-auth/login')
      .send({ email: 'admin@astar.test', password: 'Admin@123' });
    expect(loginRes.status).toBe(200);
    const adminCookies = loginRes.headers['set-cookie'];

    const [r1, r2] = await Promise.all([
      request(app).post('/api/v1/admin-auth/refresh').set('Cookie', adminCookies),
      request(app).post('/api/v1/admin-auth/refresh').set('Cookie', adminCookies)
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 401]);
  });

  it('respects GST enable/disable toggle & inclusive/exclusive math on checkout quotes and reports', async () => {
    // 1. Disable GST
    const disableRes = await request(app)
      .put('/api/v1/ops/tax-settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ gstEnabled: false, gstRate: 18, isInclusive: true });
    expect(disableRes.status).toBe(200);
    expect(disableRes.body.data.gstEnabled).toBe(false);

    const noGstQuote = await request(app)
      .post('/api/v1/checkout/quote')
      .send({ items: [{ variantId: String(variant50._id), quantity: 1 }], state: 'Maharashtra', pincode: '400001' });
    expect(noGstQuote.status).toBe(200);
    expect(noGstQuote.body.data.gstEnabled).toBe(false);
    expect(noGstQuote.body.data.taxAmount).toBe(0);
    expect(noGstQuote.body.data.totalAmount).toBe(549); // 449 + 100 shipping

    // 2. Enable Exclusive 18% GST
    const exclRes = await request(app)
      .put('/api/v1/ops/tax-settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ gstEnabled: true, gstRate: 18, isInclusive: false, stateOfOrigin: 'Maharashtra' });
    expect(exclRes.status).toBe(200);

    const exclQuote = await request(app)
      .post('/api/v1/checkout/quote')
      .send({ items: [{ variantId: String(variant50._id), quantity: 1 }], state: 'Maharashtra', pincode: '400001' });
    expect(exclQuote.status).toBe(200);
    expect(exclQuote.body.data.gstEnabled).toBe(true);
    expect(exclQuote.body.data.taxInclusive).toBe(false);
    expect(exclQuote.body.data.taxAmount).toBe(98.82); // 18% of 549 (449 + 100 shipping)
    expect(exclQuote.body.data.totalAmount).toBe(647.82); // 549 + 98.82

    // Restore default inclusive 18%
    await TaxSetting.findOneAndUpdate({ isDefault: true }, { gstEnabled: true, gstRate: 18, isInclusive: true });

    // Verify Dashboard grossProfit === Timeline grossProfit sum (shipping excluded consistently)
    const [dashRes, tlRes] = await Promise.all([
      request(app).get('/api/v1/reports/dashboard').set('Authorization', `Bearer ${adminToken}`),
      request(app).get('/api/v1/reports/timeline?period=daily').set('Authorization', `Bearer ${adminToken}`)
    ]);
    expect(dashRes.status).toBe(200);
    expect(tlRes.status).toBe(200);
    const timelineGrossProfitSum = Number(
      tlRes.body.data.reduce((s, r) => s + r.grossProfit, 0).toFixed(2)
    );
    expect(dashRes.body.data.kpis.grossProfit).toBe(timelineGrossProfitSum);
  });

  it('returns full customer details and complete purchase history with accurate paid spend', async () => {
    const listRes = await request(app)
      .get('/api/v1/ops/customers?page=1&limit=10')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    const cust = listRes.body.data.items.find((c) => c.email === 'newbuyer@astar.test');
    expect(cust).toBeTruthy();

    const detailRes = await request(app)
      .get(`/api/v1/ops/customers/${cust._id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.stats.paidOrders).toBe(1);
    expect(detailRes.body.data.stats.totalUnitsPurchased).toBe(1);
    expect(detailRes.body.data.orders.length).toBe(1);
    expect(detailRes.body.data.orders[0].orderNumber).toBe('AST-NEW-ACCT-1');

    // Also verify PDF invoice downloads cleanly
    const invPdfRes = await request(app)
      .get(`/api/v1/orders/${detailRes.body.data.orders[0]._id}/invoice`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invPdfRes.status).toBe(200);
    expect(invPdfRes.headers['content-type']).toContain('application/pdf');
    expect(invPdfRes.body.subarray(0, 4).toString()).toBe('%PDF');
  });

  it('supports full Add, Edit, and Delete CRUD across Suppliers, Purchases, Brands, Categories, and Products', async () => {
    // 1. Brand CRUD
    const brCreate = await request(app)
      .post('/api/v1/brands')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Atelier Test House', countryOfOrigin: 'France' });
    expect(brCreate.status).toBe(201);
    const brId = brCreate.body.data._id;

    const brUpdate = await request(app)
      .patch(`/api/v1/brands/${brId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ tagline: 'Grasse Botanicals' });
    expect(brUpdate.status).toBe(200);
    expect(brUpdate.body.data.tagline).toBe('Grasse Botanicals');

    // 2. Category CRUD
    const catCreate = await request(app)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Limited Extraits', description: 'Small batch' });
    expect(catCreate.status).toBe(201);
    const catId = catCreate.body.data._id;

    const catUpdate = await request(app)
      .patch(`/api/v1/categories/${catId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ description: 'Updated batch info' });
    expect(catUpdate.status).toBe(200);
    expect(catUpdate.body.data.description).toBe('Updated batch info');

    // 3. Product CRUD (create, edit, then delete unused product)
    const prodCreate = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'CRUD Test Parfum',
        brand: brId,
        category: catId,
        gender: 'unisex',
        fragranceFamily: 'Amber',
        description: 'CRUD test product description',
        variants: [{ sizeLabel: '50ml', sizeMl: 50, sku: 'CRUD-50', purchasePrice: 200, sellingPrice: 599, mrp: 799, stockQuantity: 5 }]
      });
    expect(prodCreate.status).toBe(201);
    const pId = prodCreate.body.data.product._id;
    const vId = prodCreate.body.data.variants[0]._id;

    const prodUpdate = await request(app)
      .patch(`/api/v1/products/${pId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ shortDescription: 'Edited tagline' });
    expect(prodUpdate.status).toBe(200);

    // 4. Supplier + Purchase CRUD (with stock increase and stock reversal on delete)
    const supCreate = await request(app)
      .post('/api/v1/suppliers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Vikram', companyName: 'Aroma Traders', phone: '9876500001' });
    expect(supCreate.status).toBe(201);
    const supId = supCreate.body.data._id;

    const supUpdate = await request(app)
      .patch(`/api/v1/suppliers/${supId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ paymentTerms: 'Net 30' });
    expect(supUpdate.status).toBe(200);

    const poCreate = await request(app)
      .post('/api/v1/purchases')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        supplierId: supId,
        invoiceNumber: 'INV-CRUD-1',
        markReceived: true,
        items: [{ variantId: vId, quantity: 4, unitCost: 200, gstPercent: 18 }]
      });
    expect(poCreate.status).toBe(201);
    const poId = poCreate.body.data._id;

    const invAfterPo = await Inventory.findOne({ variant: vId }).lean();
    expect(invAfterPo.quantityOnHand).toBe(9); // 5 opening + 4 purchase

    const poUpdate = await request(app)
      .patch(`/api/v1/purchases/${poId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ paidAmount: 500, invoiceNumber: 'INV-CRUD-1B' });
    expect(poUpdate.status).toBe(200);
    expect(poUpdate.body.data.paymentStatus).toBe('partial');

    const poDelete = await request(app)
      .delete(`/api/v1/purchases/${poId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(poDelete.status).toBe(200);

    const invAfterDeletePo = await Inventory.findOne({ variant: vId }).lean();
    expect(invAfterDeletePo.quantityOnHand).toBe(5); // Reversed back to 5

    // Delete Supplier, Product, Category, Brand cleanly
    expect((await request(app).delete(`/api/v1/suppliers/${supId}`).set('Authorization', `Bearer ${adminToken}`)).status).toBe(200);
    expect((await request(app).delete(`/api/v1/products/${pId}`).set('Authorization', `Bearer ${adminToken}`)).status).toBe(200);
    expect((await request(app).delete(`/api/v1/categories/${catId}`).set('Authorization', `Bearer ${adminToken}`)).status).toBe(200);
    expect((await request(app).delete(`/api/v1/brands/${brId}`).set('Authorization', `Bearer ${adminToken}`)).status).toBe(200);
  });

  it('caps saved customer addresses at 3 and permits adding again after deleting one', async () => {
    const sampleAddr = (n) => ({
      label: n === 1 ? 'Home' : n === 2 ? 'Work' : 'Other',
      fullName: 'Customer Limit Test',
      phone: '9876543210',
      line1: `${n}0 Luxury Lane`,
      city: 'Surat',
      state: 'Gujarat',
      pincode: '395007'
    });

    const a1 = await request(app).post('/api/v1/auth/addresses').set('Authorization', `Bearer ${customerToken}`).send(sampleAddr(1));
    const a2 = await request(app).post('/api/v1/auth/addresses').set('Authorization', `Bearer ${customerToken}`).send(sampleAddr(2));
    const a3 = await request(app).post('/api/v1/auth/addresses').set('Authorization', `Bearer ${customerToken}`).send(sampleAddr(3));
    expect(a1.status).toBe(201);
    expect(a2.status).toBe(201);
    expect(a3.status).toBe(201);

    // 4th address must fail until one is deleted
    const a4 = await request(app).post('/api/v1/auth/addresses').set('Authorization', `Bearer ${customerToken}`).send(sampleAddr(4));
    expect(a4.status).toBe(400);
    expect(a4.body.code).toBe('ADDRESS_LIMIT_REACHED');

    // Delete 1st address (default) -> 2nd/3rd inherits default -> adding 4th now succeeds
    const delRes = await request(app)
      .delete(`/api/v1/auth/addresses/${a1.body.data._id}`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(delRes.status).toBe(200);

    const a4Retry = await request(app).post('/api/v1/auth/addresses').set('Authorization', `Bearer ${customerToken}`).send(sampleAddr(4));
    expect(a4Retry.status).toBe(201);
  });

  it('tracks admin notifications across activities, date/status filters, and order unread red marks', async () => {
    const todayIST = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

    // Admin orders query supports date range, unreadOnly, and returns statusCounts + unreadCount
    const listRes = await request(app)
      .get(`/api/v1/orders/admin?fromDate=${todayIST}&toDate=${todayIST}&unreadOnly=true&page=1&limit=10`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.unreadCount).toBeGreaterThanOrEqual(1);
    const firstOrder = listRes.body.data.items[0];
    expect(firstOrder.adminSeenAt).toBeNull();

    // Mark single order seen -> adminSeenAt is set and unreadCount decreases
    const markRes = await request(app)
      .patch(`/api/v1/orders/${firstOrder._id}/mark-seen`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(markRes.status).toBe(200);
    expect(markRes.body.data.order.adminSeenAt).toBeTruthy();

    // Notification Center lists activity categories and allows marking all read
    const notifRes = await request(app)
      .get('/api/v1/ops/notifications?channel=in_app&page=1&limit=20')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data.items.length).toBeGreaterThanOrEqual(1);
    const categories = new Set(notifRes.body.data.items.map((n) => n.category));
    expect(categories.has('order') || categories.has('payment') || categories.has('complaint')).toBe(true);

    const readAllRes = await request(app)
      .post('/api/v1/ops/notifications/read-all')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(readAllRes.status).toBe(200);
    expect(readAllRes.body.data.unreadCount).toBe(0);
  });

  it('generates compact unique 6-digit random order IDs formatted as AST-XXXXXX', async () => {
    const { generateOrderNumber } = await import('../src/controllers/checkoutController.js');
    const generated = new Set();
    for (let i = 0; i < 10; i += 1) {
      const id = await generateOrderNumber();
      expect(id).toMatch(/^AST-\d{6}$/);
      generated.add(id);
    }
    expect(generated.size).toBe(10);
  });

  it('supports order cancellation with stock restoration and refund processing', async () => {
    const prodDoc = await Product.findById(variant50.product).lean();
    const invBefore = (await Inventory.findOne({ variant: variant50._id }).lean()).quantityOnHand;
    const cancelOrder = await Order.create({
      orderNumber: 'AST-884422',
      customerEmail: 'cust@astar.test',
      customerPhone: '9876543210',
      shippingAddress: {
        fullName: 'Ananya',
        phone: '9876543210',
        email: 'cust@astar.test',
        line1: '101 Marine Drive',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400001'
      },
      subtotal: 449,
      shippingCharge: 79,
      taxAmount: 80.69,
      totalAmount: 528,
      totalPurchaseCost: 220,
      paymentStatus: 'pending',
      orderStatus: 'Pending Payment',
      razorpayOrderId: 'order_cancel_refund_1',
      noReturnAcknowledged: true,
      noReturnAcknowledgedAt: new Date()
    });
    const item = await OrderItem.create({
      order: cancelOrder._id,
      product: prodDoc._id,
      variant: variant50._id,
      brand: prodDoc.brand,
      productName: prodDoc.name,
      brandName: 'DADA Perfumes',
      sizeLabel: variant50.sizeLabel,
      sku: variant50.sku,
      quantity: 1,
      unitMrp: variant50.mrp,
      unitSellingPrice: variant50.sellingPrice,
      unitPurchaseCost: variant50.purchasePrice,
      lineTotal: 449,
      linePurchaseCost: 220
    });
    cancelOrder.items = [item._id];
    await cancelOrder.save();
    await Payment.create({
      order: cancelOrder._id,
      orderNumber: cancelOrder.orderNumber,
      razorpayOrderId: 'order_cancel_refund_1',
      amount: 528,
      amountPaise: 52800,
      email: 'cust@astar.test',
      contact: '9876543210',
      status: 'created'
    });

    await finalizePaidOrder(cancelOrder._id, { razorpayPaymentId: 'pay_cancel_refund_1' });
    const invAfterPaid = (await Inventory.findOne({ variant: variant50._id }).lean()).quantityOnHand;
    expect(invAfterPaid).toBe(invBefore - 1);

    // Step 1: Admin cancels order only (stock restored, payment remains paid)
    const cancelRes = await request(app)
      .patch(`/api/v1/orders/${cancelOrder._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orderStatus: 'Cancelled', note: 'Customer requested cancellation', processRefund: false });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.orderStatus).toBe('Cancelled');
    expect(cancelRes.body.data.paymentStatus).toBe('paid');

    const invAfterCancel = (await Inventory.findOne({ variant: variant50._id }).lean()).quantityOnHand;
    expect(invAfterCancel).toBe(invBefore);

    // Step 2: Admin processes full refund for the cancelled paid order
    const refundRes = await request(app)
      .post(`/api/v1/orders/${cancelOrder._id}/refund`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        amountInr: 528,
        reason: 'Customer cancellation full refund',
        refundMode: 'manual',
        manualReference: 'rfnd_test_manual_884422'
      });
    expect(refundRes.status).toBe(200);
    expect(refundRes.body.data.order.orderStatus).toBe('Refunded');
    expect(refundRes.body.data.order.paymentStatus).toBe('refunded');
    expect(refundRes.body.data.payment.refundedAmount).toBe(528);

    // Attempting duplicate refund returns 400 ORDER_NOT_PAID
    const dupRefund = await request(app)
      .post(`/api/v1/orders/${cancelOrder._id}/refund`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amountInr: 100, reason: 'Duplicate check', refundMode: 'manual' });
    expect(dupRefund.status).toBe(400);
  });

  it('recovers cleanly from payment failure to confirmed order when retry attempt succeeds', async () => {
    const prodDoc = await Product.findById(variant50.product).lean();
    const invBefore = (await Inventory.findOne({ variant: variant50._id }).lean()).quantityOnHand;
    const retryOrder = await Order.create({
      orderNumber: 'AST-551199',
      customerEmail: 'cust@astar.test',
      customerPhone: '9876543210',
      shippingAddress: {
        fullName: 'Ananya',
        phone: '9876543210',
        email: 'cust@astar.test',
        line1: '101 Marine Drive',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400001'
      },
      subtotal: 449,
      shippingCharge: 79,
      taxAmount: 80.69,
      totalAmount: 528,
      totalPurchaseCost: 220,
      paymentStatus: 'pending',
      orderStatus: 'Pending Payment',
      razorpayOrderId: 'order_retry_recover_1',
      noReturnAcknowledged: true,
      noReturnAcknowledgedAt: new Date()
    });
    const item = await OrderItem.create({
      order: retryOrder._id,
      product: prodDoc._id,
      variant: variant50._id,
      brand: prodDoc.brand,
      productName: prodDoc.name,
      brandName: 'DADA Perfumes',
      sizeLabel: variant50.sizeLabel,
      sku: variant50.sku,
      quantity: 1,
      unitMrp: variant50.mrp,
      unitSellingPrice: variant50.sellingPrice,
      unitPurchaseCost: variant50.purchasePrice,
      lineTotal: 449,
      linePurchaseCost: 220
    });
    retryOrder.items = [item._id];
    await retryOrder.save();
    await Payment.create({
      order: retryOrder._id,
      orderNumber: retryOrder.orderNumber,
      razorpayOrderId: 'order_retry_recover_1',
      amount: 528,
      amountPaise: 52800,
      email: 'cust@astar.test',
      contact: '9876543210',
      status: 'created'
    });

    // Attempt 1 fails -> marked Failed without touching stock
    const failRes = await request(app).post('/api/v1/checkout/payment-failed').send({
      orderId: String(retryOrder._id),
      razorpayOrderId: 'order_retry_recover_1',
      razorpayPaymentId: 'pay_failed_attempt_1',
      reason: 'Declined by your bank',
      code: 'BAD_REQUEST_ERROR'
    });
    expect(failRes.status).toBe(200);
    expect(failRes.body.data.order.orderStatus).toBe('Failed');
    expect((await Inventory.findOne({ variant: variant50._id }).lean()).quantityOnHand).toBe(invBefore);

    // Attempt 2 succeeds on the same order -> verify-payment recovers it cleanly to Confirmed
    const payId2 = 'pay_retry_success_2';
    const sig = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`order_retry_recover_1|${payId2}`)
      .digest('hex');

    const verifyRes = await request(app).post('/api/v1/checkout/verify-payment').send({
      orderId: String(retryOrder._id),
      razorpayOrderId: 'order_retry_recover_1',
      razorpayPaymentId: payId2,
      razorpaySignature: sig
    });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.order.orderStatus).toBe('Confirmed');
    expect(verifyRes.body.data.order.paymentStatus).toBe('paid');
    expect((await Inventory.findOne({ variant: variant50._id }).lean()).quantityOnHand).toBe(invBefore - 1);

    // Retrying an already paid order via retry-order must be rejected cleanly
    const retryAfterPaid = await request(app)
      .post('/api/v1/checkout/retry-order')
      .send({ orderId: String(retryOrder._id) });
    expect(retryAfterPaid.status).toBe(400);
    expect(retryAfterPaid.body.code).toBe('ORDER_ALREADY_PAID');

    // Old unpaid order outside the 5-minute retry window must be rejected and auto-marked Failed
    const expiredOrder = await Order.create({
      orderNumber: 'AST-551100',
      customerEmail: 'cust@astar.test',
      customerPhone: '9876543210',
      shippingAddress: {
        fullName: 'Ananya',
        phone: '9876543210',
        email: 'cust@astar.test',
        line1: '101 Marine Drive',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400001'
      },
      subtotal: 449,
      shippingCharge: 79,
      totalAmount: 528,
      totalPurchaseCost: 220,
      paymentStatus: 'pending',
      orderStatus: 'Pending Payment',
      noReturnAcknowledged: true,
      noReturnAcknowledgedAt: new Date(Date.now() - 6 * 60 * 1000),
      placedAt: new Date(Date.now() - 6 * 60 * 1000)
    });
    await Payment.create({
      order: expiredOrder._id,
      orderNumber: expiredOrder.orderNumber,
      razorpayOrderId: 'order_expired_unpaid_1',
      amount: 528,
      amountPaise: 52800,
      email: 'cust@astar.test',
      contact: '9876543210',
      status: 'created'
    });
    const expiredRes = await request(app)
      .post('/api/v1/checkout/retry-order')
      .send({ orderId: String(expiredOrder._id) });
    expect(expiredRes.status).toBe(400);
    expect(expiredRes.body.code).toBe('RETRY_WINDOW_EXPIRED');

    const refreshedExpired = await Order.findById(expiredOrder._id).lean();
    expect(refreshedExpired.orderStatus).toBe('Failed');
    expect(refreshedExpired.paymentStatus).toBe('failed');
    const refreshedPayment = await Payment.findOne({ order: expiredOrder._id }).lean();
    expect(refreshedPayment.status).toBe('failed');

    // Old order older than 5 minutes whose payment WAS captured must recover to Confirmed instead of failing
    const invBeforeRecovery = (await Inventory.findOne({ variant: variant50._id }).lean()).quantityOnHand;
    const recoveredOrder = await Order.create({
      orderNumber: 'AST-551101',
      customerEmail: 'cust@astar.test',
      customerPhone: '9876543210',
      shippingAddress: {
        fullName: 'Ananya',
        phone: '9876543210',
        email: 'cust@astar.test',
        line1: '101 Marine Drive',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400001'
      },
      subtotal: 449,
      shippingCharge: 79,
      totalAmount: 528,
      totalPurchaseCost: 220,
      paymentStatus: 'pending',
      orderStatus: 'Pending Payment',
      razorpayOrderId: 'order_captured_recover_1',
      noReturnAcknowledged: true,
      noReturnAcknowledgedAt: new Date(Date.now() - 6 * 60 * 1000),
      placedAt: new Date(Date.now() - 6 * 60 * 1000)
    });
    const recItem = await OrderItem.create({
      order: recoveredOrder._id,
      product: dadaProduct._id,
      variant: variant50._id,
      brand: dadaBrand._id,
      productName: dadaProduct.name,
      brandName: dadaBrand.name,
      sizeLabel: variant50.sizeLabel,
      sku: variant50.sku,
      quantity: 1,
      unitMrp: variant50.mrp,
      unitSellingPrice: variant50.sellingPrice,
      unitPurchaseCost: variant50.purchasePrice,
      lineTotal: 449,
      linePurchaseCost: 220
    });
    recoveredOrder.items = [recItem._id];
    await recoveredOrder.save();
    await Payment.create({
      order: recoveredOrder._id,
      orderNumber: recoveredOrder.orderNumber,
      razorpayOrderId: 'order_captured_recover_1',
      razorpayPaymentId: 'pay_captured_late_1',
      amount: 528,
      amountPaise: 52800,
      email: 'cust@astar.test',
      contact: '9876543210',
      status: 'captured'
    });

    const batchReconcile = await reconcileExpiredPendingOrders({ checkGateway: false, limit: 20 });
    expect(batchReconcile.recoveredCount).toBeGreaterThanOrEqual(1);
    const refreshedRecovered = await Order.findById(recoveredOrder._id).lean();
    expect(refreshedRecovered.orderStatus).toBe('Confirmed');
    expect(refreshedRecovered.paymentStatus).toBe('paid');
    expect((await Inventory.findOne({ variant: variant50._id }).lean()).quantityOnHand).toBe(invBeforeRecovery - 1);

    // Fresh order still inside the 5-minute window remains active until 5 minutes pass
    const activePendingOrder = await Order.create({
      orderNumber: 'AST-551102',
      customerEmail: 'cust@astar.test',
      customerPhone: '9876543210',
      shippingAddress: {
        fullName: 'Ananya',
        phone: '9876543210',
        email: 'cust@astar.test',
        line1: '101 Marine Drive',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400001'
      },
      subtotal: 449,
      shippingCharge: 79,
      totalAmount: 528,
      totalPurchaseCost: 220,
      paymentStatus: 'pending',
      orderStatus: 'Pending Payment',
      noReturnAcknowledged: true,
      noReturnAcknowledgedAt: new Date(),
      placedAt: new Date()
    });
    const activeCheck = await reconcileExpiredOrderIfNeeded(activePendingOrder._id, { checkGateway: false });
    expect(activeCheck.status).toBe('active');
    expect((await Order.findById(activePendingOrder._id).lean()).orderStatus).toBe('Pending Payment');
  });

  it('sends 4-digit OTP for password reset, attaches PDF invoice on order confirmation, and resets password securely', async () => {
    const { Notification } = await import('../src/models/index.js');

    // Unregistered email returns 404 before advancing to OTP step
    const unknownForgot = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'not-registered@astar.test' });
    expect(unknownForgot.status).toBe(404);
    expect(unknownForgot.body.code).toBe('EMAIL_NOT_FOUND');

    // Request 4-digit OTP for registered customer
    const forgotRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'cust@astar.test' });
    expect(forgotRes.status).toBe(200);

    const otpLog = await Notification.findOne({
      channel: 'email',
      recipient: 'cust@astar.test',
      templateName: 'password_reset_otp'
    })
      .sort({ createdAt: -1 })
      .lean();
    expect(otpLog).toBeTruthy();
    const match = otpLog.subject.match(/\b(\d{4})\b/);
    expect(match).toBeTruthy();
    const otpCode = match[1];
    const wrongOtp = otpCode === '1234' ? '5678' : '1234';

    // Step 2: verify-reset-otp rejects wrong OTP and accepts valid OTP
    const badVerify = await request(app).post('/api/v1/auth/verify-reset-otp').send({
      email: 'cust@astar.test',
      otp: wrongOtp
    });
    expect(badVerify.status).toBe(400);
    expect(badVerify.body.code).toBe('INVALID_RESET_OTP');

    const goodVerify = await request(app).post('/api/v1/auth/verify-reset-otp').send({
      email: 'cust@astar.test',
      otp: otpCode
    });
    expect(goodVerify.status).toBe(200);

    // Step 3: wrong OTP or mismatched confirmPassword fails
    const badOtp = await request(app).post('/api/v1/auth/reset-password').send({
      email: 'cust@astar.test',
      otp: wrongOtp,
      password: 'NewPs@2026',
      confirmPassword: 'NewPs@2026'
    });
    expect(badOtp.status).toBe(400);
    expect(badOtp.body.code).toBe('INVALID_RESET_OTP');

    const mismatchConfirm = await request(app).post('/api/v1/auth/reset-password').send({
      email: 'cust@astar.test',
      otp: otpCode,
      password: 'NewPs@2026',
      confirmPassword: 'DiffP@2026'
    });
    expect(mismatchConfirm.status).toBe(400);

    // Valid 4-digit OTP + matching confirmPassword succeeds and lets user log in with new password
    const resetRes = await request(app).post('/api/v1/auth/reset-password').send({
      email: 'cust@astar.test',
      otp: otpCode,
      password: 'NewPs@2026',
      confirmPassword: 'NewPs@2026'
    });
    expect(resetRes.status).toBe(200);

    const loginNew = await request(app).post('/api/v1/auth/login').send({
      email: 'cust@astar.test',
      password: 'NewPs@2026'
    });
    expect(loginNew.status).toBe(200);

    // Order confirmation notification includes attached PDF invoice metadata
    const confEmailLog = await Notification.findOne({
      channel: 'email',
      templateName: 'order_confirmation'
    })
      .sort({ createdAt: -1 })
      .lean();
    expect(confEmailLog).toBeTruthy();
    expect(confEmailLog.metadata.hasInvoicePdf).toBe(true);
    expect(confEmailLog.metadata.invoiceFilename).toMatch(/^ASTAR-Invoice-.*\.pdf$/);
  });

  it('guides Google-registered users cleanly on email/password register or login, then allows password login once OTP-set', async () => {
    const { User, Notification } = await import('../src/models/index.js');

    const googleUser = await User.create({
      name: 'Google Patron',
      email: 'googlepatron@astar.test',
      googleId: 'google-sub-9991',
      isEmailVerified: true,
      role: 'customer'
    });
    expect(googleUser._id).toBeTruthy();

    // Re-registering same Google email returns EMAIL_EXISTS_GOOGLE
    const dupReg = await request(app).post('/api/v1/auth/register').send({
      email: 'googlepatron@astar.test',
      password: 'Pass@1234'
    });
    expect(dupReg.status).toBe(409);
    expect(dupReg.body.code).toBe('EMAIL_EXISTS_GOOGLE');

    // Logging in with email+password before setting password returns GOOGLE_AUTH_REQUIRED
    const pwdAttempt = await request(app).post('/api/v1/auth/login').send({
      email: 'googlepatron@astar.test',
      password: 'Pass@1234'
    });
    expect(pwdAttempt.status).toBe(400);
    expect(pwdAttempt.body.code).toBe('GOOGLE_AUTH_REQUIRED');

    // After setting a password via 4-digit OTP, password login works
    await request(app).post('/api/v1/auth/forgot-password').send({ email: 'googlepatron@astar.test' });
    const otpLog = await Notification.findOne({
      channel: 'email',
      recipient: 'googlepatron@astar.test',
      templateName: 'password_reset_otp'
    })
      .sort({ createdAt: -1 })
      .lean();
    const otpCode = otpLog.subject.match(/\b(\d{4})\b/)[1];
    const setRes = await request(app).post('/api/v1/auth/reset-password').send({
      email: 'googlepatron@astar.test',
      otp: otpCode,
      password: 'GglPs@2026',
      confirmPassword: 'GglPs@2026'
    });
    expect(setRes.status).toBe(200);

    const pwdLoginNow = await request(app).post('/api/v1/auth/login').send({
      email: 'googlepatron@astar.test',
      password: 'GglPs@2026'
    });
    expect(pwdLoginNow.status).toBe(200);
  });

  it('supports full backend coupon CRUD, validates cart coupons strictly, discovers eligible offers, and enforces per-customer limits', async () => {
    const expiry = new Date(Date.now() + 30 * 86400000).toISOString();

    // Admin creates a scoped/fixed coupon and duplicate code is rejected cleanly
    const createdRes = await request(app)
      .post('/api/v1/ops/coupons')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'ROYAL200',
        description: 'Flat ₹200 off orders above ₹400',
        type: 'fixed',
        value: 200,
        minOrderValue: 400,
        perCustomerLimit: 1,
        expiryDate: expiry,
        isPublic: true,
        isActive: true
      });
    expect(createdRes.status).toBe(201);
    const couponId = createdRes.body.data._id;

    const dupCodeRes = await request(app)
      .post('/api/v1/ops/coupons')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'royal200',
        type: 'fixed',
        value: 100,
        expiryDate: expiry
      });
    expect(dupCodeRes.status).toBe(409);
    expect(dupCodeRes.body.code).toBe('COUPON_EXISTS');

    const badPctRes = await request(app)
      .post('/api/v1/ops/coupons')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'BADPCT',
        type: 'percentage',
        value: 150,
        expiryDate: expiry
      });
    expect(badPctRes.status).toBe(400);

    // Ensure customer adds an item to cart and cannot apply an invalid/nonexistent coupon silently
    const sessionHeader = 'coupon_test_sess_1';
    await request(app)
      .post('/api/v1/cart/items')
      .set('x-cart-session', sessionHeader)
      .send({ productId: String(dadaProduct._id), variantId: String(variant50._id), quantity: 1 });

    const badCartCoupon = await request(app)
      .post('/api/v1/cart/coupon')
      .set('x-cart-session', sessionHeader)
      .send({ code: 'DOESNOTEXIST' });
    expect(badCartCoupon.status).toBe(400);
    expect(badCartCoupon.body.code).toBe('INVALID_COUPON');

    // Public discovery lists ROYAL200 as eligible for ₹449 variant50 cart
    const discoverRes = await request(app)
      .get('/api/v1/cart/coupons')
      .set('x-cart-session', sessionHeader);
    expect(discoverRes.status).toBe(200);
    const royalOffer = discoverRes.body.data.find((c) => c.code === 'ROYAL200');
    expect(royalOffer).toBeTruthy();
    expect(royalOffer.eligible).toBe(true);
    expect(royalOffer.potentialDiscount).toBe(200);

    // Applying valid coupon updates discountAmount accurately
    const applyRes = await request(app)
      .post('/api/v1/cart/coupon')
      .set('x-cart-session', sessionHeader)
      .send({ code: 'ROYAL200' });
    expect(applyRes.status).toBe(200);
    expect(applyRes.body.data.discountAmount).toBe(200);

    // Quote confirms ROYAL200 discount accurately, then finalizePaidOrder records redemption & per-customer limit
    const quoteRes = await request(app)
      .post('/api/v1/checkout/quote')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        items: [{ variantId: String(variant50._id), quantity: 1 }],
        couponCode: 'ROYAL200',
        state: 'Maharashtra',
        pincode: '400050'
      });
    expect(quoteRes.status).toBe(200);
    expect(quoteRes.body.data.discountAmount).toBe(200);

    const custUser = await User.findOne({ email: 'cust@astar.test' }).lean();
    const ord = await Order.create({
      orderNumber: `AST-CPN-${Date.now().toString().slice(-4)}`,
      user: custUser._id,
      customerEmail: 'cust@astar.test',
      customerPhone: '9876543210',
      isGuest: false,
      shippingAddress: {
        fullName: 'Coupon Tester',
        phone: '9876543210',
        email: 'cust@astar.test',
        line1: '10 Linking Road',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400050',
        country: 'India'
      },
      subtotal: quoteRes.body.data.subtotal,
      discountAmount: quoteRes.body.data.discountAmount,
      shippingCharge: quoteRes.body.data.shippingCharge,
      taxAmount: quoteRes.body.data.taxAmount,
      totalAmount: quoteRes.body.data.totalAmount,
      totalPurchaseCost: 220,
      couponCode: 'ROYAL200',
      coupon: couponId,
      noReturnAcknowledged: true,
      noReturnAcknowledgedAt: new Date(),
      razorpayOrderId: `order_cpn_${Date.now()}`
    });
    const ordItem = await OrderItem.create({
      order: ord._id,
      product: dadaProduct._id,
      variant: variant50._id,
      brand: dadaBrand._id,
      productName: 'DADA Noir Reserve',
      brandName: 'DADA Perfumes',
      sizeLabel: '50ml',
      sku: variant50.sku,
      quantity: 1,
      unitMrp: variant50.mrp,
      unitSellingPrice: variant50.sellingPrice,
      unitPurchaseCost: variant50.purchasePrice,
      lineTotal: variant50.sellingPrice,
      linePurchaseCost: variant50.purchasePrice
    });
    ord.items = [ordItem._id];
    await ord.save();

    await finalizePaidOrder(ord._id, {
      razorpayOrderId: ord.razorpayOrderId,
      razorpayPaymentId: `pay_cpn_${Date.now()}`,
      method: 'upi'
    });

    const updatedCoupon = await Coupon.findById(couponId).lean();
    expect(updatedCoupon.usedCount).toBe(1);
    expect(updatedCoupon.totalDiscountGiven).toBe(200);

    // Second attempt with same customer hits COUPON_CUSTOMER_LIMIT
    const limitRes = await request(app)
      .post('/api/v1/checkout/quote')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        items: [{ variantId: String(variant50._id), quantity: 1 }],
        couponCode: 'ROYAL200',
        state: 'Maharashtra',
        pincode: '400050'
      });
    expect(limitRes.status).toBe(400);
    expect(limitRes.body.code).toBe('COUPON_CUSTOMER_LIMIT');

    // Admin update & delete coupon works cleanly
    const patchRes = await request(app)
      .patch(`/api/v1/ops/coupons/${couponId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.isActive).toBe(false);

    const delRes = await request(app)
      .delete(`/api/v1/ops/coupons/${couponId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);

    // Regression: coupons never auto-apply, and stale coupons auto-clear when cart conditions no longer match
    const minCouponRes = await request(app)
      .post('/api/v1/ops/coupons')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'MIN800',
        description: 'Flat ₹150 off above ₹800',
        type: 'fixed',
        value: 150,
        minOrderValue: 800,
        expiryDate: expiry,
        isPublic: true,
        isActive: true
      });
    expect(minCouponRes.status).toBe(201);
    const minCouponId = minCouponRes.body.data._id;

    const cleanSess = 'coupon_autoclear_sess_1';
    const addOneRes = await request(app)
      .post('/api/v1/cart/items')
      .set('x-cart-session', cleanSess)
      .send({ productId: String(dadaProduct._id), variantId: String(variant50._id), quantity: 1 });
    expect(addOneRes.status).toBe(200);
    expect(addOneRes.body.data.couponCode).toBe('');
    expect(addOneRes.body.data.appliedCoupon).toBeNull();

    // Below ₹800 cannot apply MIN800
    const failMinRes = await request(app)
      .post('/api/v1/cart/coupon')
      .set('x-cart-session', cleanSess)
      .send({ code: 'MIN800' });
    expect(failMinRes.status).toBe(400);
    expect(failMinRes.body.code).toBe('INVALID_COUPON');
    expect(failMinRes.body.message).toMatch(/Minimum order value/i);

    // Increase qty to 2 (₹898 >= ₹800) and apply MIN800
    await request(app)
      .patch(`/api/v1/cart/items/${variant50._id}`)
      .set('x-cart-session', cleanSess)
      .send({ quantity: 2 });
    const applyMinRes = await request(app)
      .post('/api/v1/cart/coupon')
      .set('x-cart-session', cleanSess)
      .send({ code: 'MIN800' });
    expect(applyMinRes.status).toBe(200);
    expect(applyMinRes.body.data.couponCode).toBe('MIN800');
    expect(applyMinRes.body.data.discountAmount).toBe(150);

    // Lower qty back to 1 (₹449 < ₹800): cart automatically clears MIN800 so checkout never fails with stale coupon error
    const dropQtyRes = await request(app)
      .patch(`/api/v1/cart/items/${variant50._id}`)
      .set('x-cart-session', cleanSess)
      .send({ quantity: 1 });
    expect(dropQtyRes.status).toBe(200);
    expect(dropQtyRes.body.data.couponCode).toBe('');
    expect(dropQtyRes.body.data.appliedCoupon).toBeNull();
    expect(dropQtyRes.body.data.discountAmount).toBe(0);

    await request(app).delete(`/api/v1/ops/coupons/${minCouponId}`).set('Authorization', `Bearer ${adminToken}`);
  });

  it('enforces pre-launch security: blocks query NoSQL injection, unauth retry IDOR, webhook amount tampering, and strips customer COGS', async () => {
    // 1. Strip $ne NoSQL operator from query parameters
    const nosqlRes = await request(app)
      .get('/api/v1/orders/admin?status[$ne]=Confirmed')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(nosqlRes.status).toBe(200);

    // 2. Customer order endpoints hide internal COGS, margins, internalNotes, and item SKUs
    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${customerToken}`);
    const custUserId = meRes.body.data.user.id;

    const custOrder = await Order.create({
      orderNumber: `AST-SEC-${Date.now().toString().slice(-6)}`,
      user: custUserId,
      customerEmail: 'cust@astar.test',
      customerPhone: '9876543210',
      isGuest: false,
      shippingAddress: {
        fullName: 'Audit Customer',
        phone: '9876543210',
        email: 'cust@astar.test',
        line1: '10 Linking Road',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400050'
      },
      subtotal: 449,
      shippingCharge: 100,
      taxAmount: 83.85,
      totalAmount: 549,
      totalPurchaseCost: 220,
      packagingCost: 35,
      estimatedPaymentFee: 12.96,
      razorpayOrderId: `order_sec_${Date.now()}`,
      paymentStatus: 'failed',
      orderStatus: 'Failed',
      noReturnAcknowledged: true,
      noReturnAcknowledgedAt: new Date(),
      internalNotes: [{ note: 'Secret margin check note', authorName: 'Admin' }]
    });
    const secItem = await OrderItem.create({
      order: custOrder._id,
      product: dadaProduct._id,
      variant: variant50._id,
      brand: dadaBrand._id,
      productName: 'DADA Noir Reserve',
      brandName: 'DADA Perfumes',
      sizeLabel: '50ml',
      sku: 'DADA-50',
      quantity: 1,
      unitMrp: 599,
      unitSellingPrice: 449,
      unitPurchaseCost: 220,
      lineTotal: 449,
      linePurchaseCost: 220
    });
    custOrder.items = [secItem._id];
    await custOrder.save();

    await Payment.create({
      order: custOrder._id,
      orderNumber: custOrder.orderNumber,
      razorpayOrderId: custOrder.razorpayOrderId,
      amount: 549,
      amountPaise: 54900,
      status: 'created'
    });

    const myOrdersRes = await request(app)
      .get('/api/v1/orders/my')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(myOrdersRes.status).toBe(200);
    const matched = myOrdersRes.body.data.find((o) => o._id === String(custOrder._id));
    expect(matched).toBeTruthy();
    expect(matched.totalPurchaseCost).toBeUndefined();
    expect(matched.internalNotes).toBeUndefined();
    expect(matched.items[0].unitPurchaseCost).toBeUndefined();
    expect(matched.items[0].linePurchaseCost).toBeUndefined();
    expect(matched.items[0].sku).toBeUndefined();

    // 3. Unauthenticated caller cannot retry a customer-owned order (blocks IDOR)
    const unauthRetry = await request(app)
      .post('/api/v1/checkout/retry-order')
      .send({ orderId: String(custOrder._id) });
    expect(unauthRetry.status).toBe(403);

    // 4. Razorpay webhook rejects mismatched payment amount in paise
    const tamperedBody = JSON.stringify({
      event: 'payment.captured',
      created_at: Math.floor(Date.now() / 1000),
      payload: {
        payment: {
          entity: {
            id: `pay_tamper_${Date.now()}`,
            order_id: custOrder.razorpayOrderId,
            amount: 100, // ₹1 instead of ₹549 (54900 paise)
            currency: 'INR',
            status: 'captured'
          }
        }
      }
    });
    const tamperedSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(tamperedBody)
      .digest('hex');

    const tamperedWhRes = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', tamperedSig)
      .set('x-razorpay-event-id', `evt_tamper_${Date.now()}`)
      .send(tamperedBody);
    expect(tamperedWhRes.status).toBe(400);

    // 5. Reject non-image SVG upload on admin media endpoint
    const svgUploadRes = await request(app)
      .post('/api/v1/media/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('image', Buffer.from('<svg><script>alert(1)</script></svg>'), {
        filename: 'evil.svg',
        contentType: 'image/svg+xml'
      });
    expect(svgUploadRes.status).toBe(400);
    expect(svgUploadRes.body.code).toBe('INVALID_FILE_TYPE');

    // 6. Admin can update their display name via /admin-auth/me
    const patchAdminRes = await request(app)
      .patch('/api/v1/admin-auth/me')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Dhruvil Talaviya' });
    expect(patchAdminRes.status).toBe(200);
    expect(patchAdminRes.body.data.admin.name).toBe('Dhruvil Talaviya');
  });

  it('enforces strict email-only, 6-10 char (@ + letter + number) password, 10-digit Indian mobile, and 6-digit pincode rules', async () => {
    const badEmails = ['notanemail', '9876543210', 'user@domain', 'user@domain..com'];
    for (const badEmail of badEmails) {
      const r1 = await request(app).post('/api/v1/auth/register').send({ email: badEmail, password: 'Dhr@38000' });
      expect(r1.status).toBe(400);
      const r2 = await request(app).post('/api/v1/auth/login').send({ email: badEmail, password: 'Dhr@38000' });
      expect(r2.status).toBe(400);
    }

    const badPasswords = ['Dh@12', 'Dhr@1234567', 'Dhr38000', 'Dhr@aaaaa', '12345@67', 'Dhr @380'];
    for (const badPass of badPasswords) {
      const r1 = await request(app).post('/api/v1/auth/register').send({ email: 'valcheck@astar.test', password: badPass });
      expect(r1.status).toBe(400);
      const r2 = await request(app).post('/api/v1/auth/login').send({ email: 'valcheck@astar.test', password: badPass });
      expect(r2.status).toBe(400);
    }

    const validReg = await request(app).post('/api/v1/auth/register').send({
      email: 'valcheck@astar.test',
      phone: '9876543210',
      password: 'Dhr@38000'
    });
    expect(validReg.status).toBe(201);
    const valToken = validReg.body.data.accessToken;

    const badPhoneMe = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${valToken}`)
      .send({ phone: '123456789' });
    expect(badPhoneMe.status).toBe(400);

    for (const badPin of ['012345', '40001', '40000A']) {
      const addrRes = await request(app)
        .post('/api/v1/auth/addresses')
        .set('Authorization', `Bearer ${valToken}`)
        .send({
          label: 'Home',
          fullName: 'Validator User',
          phone: '9876543210',
          line1: '10 Linking Road',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: badPin
        });
      expect(addrRes.status).toBe(400);

      const estRes = await request(app).get(`/api/v1/shipments/estimate?pincode=${encodeURIComponent(badPin)}`);
      expect(estRes.status).toBe(400);
    }
  });

  it('unwraps and retries transient Razorpay gateway errors cleanly instead of returning Internal Server Error', async () => {
    let attempts = 0;
    const recovered = await executeRazorpayRequest(async () => {
      attempts += 1;
      if (attempts < 3) {
        throw { statusCode: 429, error: { code: 'BAD_REQUEST_ERROR', description: 'Too many requests' } };
      }
      return { id: 'order_recovered_123' };
    });
    expect(attempts).toBe(3);
    expect(recovered.id).toBe('order_recovered_123');

    await expect(
      executeRazorpayRequest(async () => {
        throw { statusCode: 429, error: { code: 'BAD_REQUEST_ERROR', description: 'Too many requests' } };
      })
    ).rejects.toMatchObject({
      statusCode: 503,
      code: 'RAZORPAY_RATE_LIMITED',
      message: 'Payment gateway is temporarily busy. Please try again in a moment.'
    });

    let capturedStatus = null;
    let capturedBody = null;
    const mockRes = {
      status(code) {
        capturedStatus = code;
        return this;
      },
      json(payload) {
        capturedBody = payload;
        return this;
      }
    };
    errorHandler(
      { statusCode: 429, error: { code: 'BAD_REQUEST_ERROR', description: 'Too many requests' } },
      { originalUrl: '/api/v1/checkout/create-order', method: 'POST', correlationId: 'test-corr-1' },
      mockRes,
      () => {}
    );
    expect(capturedStatus).toBe(429);
    expect(capturedBody?.code).toBe('GATEWAY_RATE_LIMITED');
    expect(capturedBody?.message).toBe('Payment gateway is temporarily busy. Please try again in a moment.');

    await expect(
      executeRazorpayRequest(async () => {
        throw { statusCode: 401, error: { code: 'BAD_REQUEST_ERROR', description: 'Authentication failed' } };
      })
    ).rejects.toMatchObject({
      statusCode: 502,
      code: 'RAZORPAY_AUTH_FAILED'
    });
  });

  it('supports Shipmozo push/assign/label/tracking webhook, packing slip PDF, and date-wise CSV order export', async () => {
    const paidOrd = await Order.create({
      orderNumber: `AST-SM-${Date.now().toString().slice(-6)}`,
      customerEmail: 'shipmozo.tester@astar.test',
      customerPhone: '9876543210',
      isGuest: true,
      shippingAddress: {
        fullName: 'Aarav Desai',
        phone: '9876543210',
        email: 'shipmozo.tester@astar.test',
        line1: '101 Ring Road',
        city: 'Surat',
        state: 'Gujarat',
        pincode: '395006',
        country: 'India'
      },
      subtotal: 999,
      shippingCharge: 100,
      totalAmount: 1099,
      totalPurchaseCost: 420,
      paymentStatus: 'paid',
      orderStatus: 'Packed',
      noReturnAcknowledged: true,
      noReturnAcknowledgedAt: new Date()
    });
    const paidItem = await OrderItem.create({
      order: paidOrd._id,
      product: dadaProduct._id,
      variant: variant50._id,
      brand: dadaBrand._id,
      productName: 'DADA Noir Reserve',
      brandName: 'DADA Perfumes',
      sizeLabel: '50ml',
      sku: variant50.sku,
      quantity: 1,
      unitMrp: 1199,
      unitSellingPrice: 999,
      unitPurchaseCost: 420,
      lineTotal: 999,
      linePurchaseCost: 420
    });
    paidOrd.items = [paidItem._id];
    await paidOrd.save();

    // 1. Packing Slip PDF renders cleanly with %PDF- signature
    const slipRes = await request(app)
      .get(`/api/v1/orders/${paidOrd._id}/packing-slip`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(slipRes.status).toBe(200);
    expect(slipRes.headers['content-type']).toMatch(/application\/pdf/);

    // 2. Date-wise CSV export includes order + customer details
    const todayIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const csvRes = await request(app)
      .get(`/api/v1/orders/admin/export?fromDate=${todayIst}&toDate=${todayIst}&search=${paidOrd.orderNumber}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toMatch(/text\/csv/);
    expect(csvRes.text).toContain(paidOrd.orderNumber);
    expect(csvRes.text).toContain('Aarav Desai');
    expect(csvRes.text).toContain('395006');

    // 3. Mock Shipmozo HTTP calls and verify Ship Order -> Label -> Sync -> Webhook (Undelivered guard & Delivered)
    const { env } = await import('../src/config/env.js');
    const origPub = env.SHIPMOZO_PUBLIC_KEY;
    const origPriv = env.SHIPMOZO_PRIVATE_KEY;
    const origFetch = globalThis.fetch;
    env.SHIPMOZO_PUBLIC_KEY = 'test_pub_key';
    env.SHIPMOZO_PRIVATE_KEY = 'test_priv_key';

    globalThis.fetch = async (url, init) => {
      const u = String(url);
      if (u.includes('shipping-api.com')) {
        if (u.includes('/push-order')) {
          return new Response(
            JSON.stringify({ result: '1', message: 'Order pushed', data: { order_id: paidOrd.orderNumber } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (u.includes('/rate-calculator')) {
          return new Response(
            JSON.stringify({ result: '1', data: [{ courier_id: 77, courier_name: 'Delhivery Surface', total_charges: 82 }] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (u.includes('/assign-courier')) {
          return new Response(
            JSON.stringify({
              result: '1',
              data: {
                awb_number: 'SMZ99887766',
                courier_id: 77,
                courier_name: 'Delhivery Surface'
              }
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (u.includes('/schedule-pickup')) {
          return new Response(JSON.stringify({ result: '1', message: 'Pickup scheduled' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          });
        }
        if (u.includes('/get-order-label')) {
          return new Response(
            JSON.stringify({ result: '1', data: { label_url: 'https://shipping-api.com/labels/SMZ99887766.pdf' } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (u.includes('/get-manifest')) {
          return new Response(
            JSON.stringify({ result: '1', data: { manifest_url: 'https://shipping-api.com/manifests/SMZ99887766.pdf' } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
      }
      return origFetch(url, init);
    };

    try {
      const shipRes = await request(app)
        .post(`/api/v1/shipments/orders/${paidOrd._id}/ship`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ weightKg: 0.45, dimensionsCm: { length: 14, breadth: 10, height: 18 } });
      expect(shipRes.status).toBe(200);
      expect(shipRes.body.data.provider).toBe('shipmozo');
      expect(shipRes.body.data.awbCode).toBe('SMZ99887766');
      expect(shipRes.body.data.courierName).toBe('Delhivery Surface');

      const labelRes = await request(app)
        .get(`/api/v1/shipments/${shipRes.body.data._id}/label`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(labelRes.status).toBe(200);
      expect(labelRes.body.data.labelUrl).toBe('https://shipping-api.com/labels/SMZ99887766.pdf');

      const manifestRes = await request(app)
        .get(`/api/v1/shipments/${shipRes.body.data._id}/manifest`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(manifestRes.status).toBe(200);
      expect(manifestRes.body.data.manifestUrl).toBe('https://shipping-api.com/manifests/SMZ99887766.pdf');

      // Shipmozo webhook: Undelivered must NOT map to Delivered
      const badWh = await request(app)
        .post('/api/v1/webhooks/shipmozo')
        .send({ awb_number: 'SMZ99887766', current_status: 'Undelivered' });
      expect(badWh.status).toBe(200);
      const afterUndel = await Order.findById(paidOrd._id).lean();
      expect(afterUndel.orderStatus).not.toBe('Delivered');

      // Shipmozo webhook: Delivered maps cleanly
      const delWh = await request(app)
        .post('/api/v1/webhooks/shipmozo')
        .send({ awb_number: 'SMZ99887766', current_status: 'Delivered' });
      expect(delWh.status).toBe(200);
      const afterDel = await Order.findById(paidOrd._id).lean();
      expect(afterDel.orderStatus).toBe('Delivered');
    } finally {
      globalThis.fetch = origFetch;
      env.SHIPMOZO_PUBLIC_KEY = origPub;
      env.SHIPMOZO_PRIVATE_KEY = origPriv;
    }
  });

  it('persists Contact Us submissions for admin inbox review, status updates, and notifications', async () => {
    const postRes = await request(app).post('/api/v1/ops/contact').send({
      name: 'Riya Shah',
      email: 'riya.shah@astar.test',
      phone: '9876543210',
      subject: 'Bulk Wedding Gifting',
      message: 'Looking for 40 sealed 50ml perfume gift sets next week.'
    });
    expect(postRes.status).toBe(201);
    expect(postRes.body.data.ticketNumber).toMatch(/^MSG-\d{6}$/);
    const msgId = postRes.body.data._id;

    // Customer token is rejected from admin contact-messages inbox
    const custDenied = await request(app)
      .get('/api/v1/ops/contact-messages')
      .set('Authorization', `Bearer ${customerToken}`);
    expect([401, 403]).toContain(custDenied.status);

    // Admin sees inquiry with unreadCount
    const listRes = await request(app)
      .get('/api/v1/ops/contact-messages?unreadOnly=true')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.unreadCount).toBeGreaterThanOrEqual(1);
    expect(listRes.body.data.items.some((m) => m._id === msgId)).toBe(true);

    // Admin marks read, resolves, and saves notes
    const patchRes = await request(app)
      .patch(`/api/v1/ops/contact-messages/${msgId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isRead: true, status: 'resolved', adminNotes: 'Quoted via WhatsApp' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.isRead).toBe(true);
    expect(patchRes.body.data.status).toBe('resolved');
    expect(patchRes.body.data.adminNotes).toBe('Quoted via WhatsApp');

    // Admin can delete test inquiry cleanly
    const delRes = await request(app)
      .delete(`/api/v1/ops/contact-messages/${msgId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
  });

  it('blocks invoice and packing-slip bill generation for failed orders', async () => {
    const failedOrder = await Order.create({
      orderNumber: `AST-FAIL-${Date.now().toString().slice(-6)}`,
      customerEmail: 'failed.bill@astar.test',
      customerPhone: '9876543210',
      isGuest: true,
      shippingAddress: {
        fullName: 'Failed Test',
        phone: '9876543210',
        email: 'failed.bill@astar.test',
        line1: '101 Ring Road',
        city: 'Surat',
        state: 'Gujarat',
        pincode: '395006',
        country: 'India'
      },
      subtotal: 499,
      shippingCharge: 100,
      totalAmount: 599,
      totalPurchaseCost: 220,
      paymentStatus: 'failed',
      orderStatus: 'Failed',
      noReturnAcknowledged: true,
      noReturnAcknowledgedAt: new Date()
    });

    const invRes = await request(app)
      .get(`/api/v1/orders/${failedOrder._id}/invoice`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invRes.status).toBe(400);
    expect(invRes.body.code).toBe('INVOICE_NOT_AVAILABLE');

    const slipRes = await request(app)
      .get(`/api/v1/orders/${failedOrder._id}/packing-slip`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(slipRes.status).toBe(400);
    expect(slipRes.body.code).toBe('PACKSLIP_NOT_AVAILABLE');
  });

  it('restricts mobile Web Push alerts strictly to admin accounts, pushes new orders & payments, prunes 410 endpoints, and supports unsubscribe', async () => {
    const mockEndpoint = 'https://fcm.googleapis.com/fcm/send/admin-phone-test-token-1';
    const staleEndpoint = 'https://fcm.googleapis.com/fcm/send/admin-phone-stale-410';

    // 1. Customer accounts cannot access any admin push endpoint
    const custStatusRes = await request(app)
      .get('/api/v1/ops/push/status')
      .set('Authorization', `Bearer ${customerToken}`);
    expect([401, 403]).toContain(custStatusRes.status);

    const custSubRes = await request(app)
      .post('/api/v1/ops/push/subscribe')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        subscription: {
          endpoint: mockEndpoint,
          keys: { p256dh: 'BTestP256DHKeyValue123456', auth: 'TestAuthSecret12' }
        }
      });
    expect([401, 403]).toContain(custSubRes.status);

    const custTestRes = await request(app)
      .post('/api/v1/ops/push/test')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({});
    expect([401, 403]).toContain(custTestRes.status);

    // 2. Admin retrieves persistent public VAPID key (never exposing privateKey)
    const statusRes = await request(app)
      .get('/api/v1/ops/push/status')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(statusRes.status).toBe(200);
    expect(typeof statusRes.body.data.publicKey).toBe('string');
    expect(statusRes.body.data.publicKey.length).toBeGreaterThan(20);
    expect(statusRes.body.data.privateKey).toBeUndefined();

    // 3. Invalid non-HTTPS endpoint rejected
    const badSubRes = await request(app)
      .post('/api/v1/ops/push/subscribe')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        subscription: {
          endpoint: 'http://localhost:9999/insecure',
          keys: { p256dh: 'abc', auth: 'def' }
        }
      });
    expect(badSubRes.status).toBe(400);

    // 4. Admin subscribes primary device + stale device
    const subRes = await request(app)
      .post('/api/v1/ops/push/subscribe')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        subscription: {
          endpoint: mockEndpoint,
          keys: { p256dh: 'BTestP256DHKeyValue123456', auth: 'TestAuthSecret12' }
        },
        deviceLabel: 'Admin iPhone 16',
        categories: ['order', 'payment']
      });
    expect(subRes.status).toBe(201);
    expect(subRes.body.data.deviceLabel).toBe('Admin iPhone 16');
    expect(subRes.body.data.categories).toEqual(['order', 'payment']);

    await request(app)
      .post('/api/v1/ops/push/subscribe')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        subscription: {
          endpoint: staleEndpoint,
          keys: { p256dh: 'BStaleP256DHKeyValue123', auth: 'StaleAuth12' }
        },
        deviceLabel: 'Old Phone',
        categories: ['order']
      });

    const delivered = [];
    setWebPushTransportForTests({
      async sendNotification(sub, rawPayload, options) {
        if (sub.endpoint === staleEndpoint) {
          const err = new Error('Subscription expired');
          err.statusCode = 410;
          throw err;
        }
        delivered.push({
          endpoint: sub.endpoint,
          payload: JSON.parse(rawPayload),
          options
        });
        return { statusCode: 201 };
      }
    });

    try {
      // 5. New Order triggers push notification with order details & prunes 410 stale endpoint
      await emitAdminNotification({
        category: 'order',
        title: 'New Order Received: AST-PUSH-101',
        message: 'Aarav Patel placed an order worth ₹1,699.',
        link: '/astar-portal/orders',
        metadata: { orderNumber: 'AST-PUSH-101' }
      });

      expect(delivered).toHaveLength(1);
      expect(delivered[0].endpoint).toBe(mockEndpoint);
      expect(delivered[0].payload.title).toBe('New Order Received: AST-PUSH-101');
      expect(delivered[0].payload.url).toBe('/astar-portal/orders');
      expect(delivered[0].payload.icon).toBe('/brand/favicon-192x192.png');

      // Stale 410 device must have been pruned from DB automatically
      const staleStillExists = await AdminPushSubscription.findOne({ endpoint: staleEndpoint }).lean();
      expect(staleStillExists).toBeNull();

      // 6. Failed payments must NOT send a push notification
      await emitAdminNotification({
        category: 'payment',
        title: 'Payment Failed: AST-PUSH-102',
        message: 'Customer cancelled Razorpay checkout.',
        link: '/astar-portal/orders',
        metadata: { orderNumber: 'AST-PUSH-102' }
      });
      expect(delivered).toHaveLength(1);

      // 7. Confirmed payment DOES send a push notification
      await emitAdminNotification({
        category: 'payment',
        title: 'Payment Confirmed: AST-PUSH-103',
        message: 'Paid ₹1,699 via upi.',
        link: '/astar-portal/orders',
        metadata: { orderNumber: 'AST-PUSH-103' }
      });
      expect(delivered).toHaveLength(2);

      // 8. Admin Test Alert endpoint works
      const testPushRes = await request(app)
        .post('/api/v1/ops/push/test')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ endpoint: mockEndpoint });
      expect(testPushRes.status).toBe(200);
      expect(testPushRes.body.data.sentCount).toBe(1);
      expect(delivered).toHaveLength(3);

      // 9. Admin updates preferences to only receive 'order' (excluding 'payment')
      const prefRes = await request(app)
        .patch('/api/v1/ops/push/preferences')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ endpoint: mockEndpoint, categories: ['order'] });
      expect(prefRes.status).toBe(200);
      expect(prefRes.body.data.categories).toEqual(['order']);

      await emitAdminNotification({
        category: 'payment',
        title: 'Payment Confirmed: AST-PUSH-104',
        message: 'Paid ₹999 via card.',
        link: '/astar-portal/orders'
      });
      expect(delivered).toHaveLength(3); // not delivered since 'payment' was unchecked

      // 10. Unsubscribe removes the device cleanly
      const unsubRes = await request(app)
        .post('/api/v1/ops/push/unsubscribe')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ endpoint: mockEndpoint });
      expect(unsubRes.status).toBe(200);
      expect(unsubRes.body.data.removed).toBe(true);
    } finally {
      setWebPushTransportForTests(null);
    }
  });

  it('handles Shipmozo pickup failure without faking pickup date, supports retry/re-booking after cancel, and syncs Order.orderStatus', async () => {
    const { env } = await import('../src/config/env.js');
    const origPub = env.SHIPMOZO_PUBLIC_KEY;
    const origPriv = env.SHIPMOZO_PRIVATE_KEY;
    const origFetch = globalThis.fetch;
    env.SHIPMOZO_PUBLIC_KEY = 'test_pub_ship_rel';
    env.SHIPMOZO_PRIVATE_KEY = 'test_priv_ship_rel';

    const ord = await Order.create({
      orderNumber: `AST-SHP-${Date.now().toString().slice(-6)}`,
      customerEmail: 'ship.rel@astar.test',
      customerPhone: '9876543210',
      isGuest: true,
      shippingAddress: {
        fullName: 'Rohan Mehta',
        phone: '9876543210',
        email: 'ship.rel@astar.test',
        line1: '12 Ring Road',
        city: 'Surat',
        state: 'Gujarat',
        pincode: '395006',
        country: 'India'
      },
      subtotal: 999,
      shippingCharge: 0,
      totalAmount: 999,
      totalPurchaseCost: 300,
      paymentStatus: 'paid',
      orderStatus: 'Confirmed',
      noReturnAcknowledged: true,
      noReturnAcknowledgedAt: new Date()
    });
    const ordItem = await OrderItem.create({
      order: ord._id,
      product: dadaProduct._id,
      variant: variant50._id,
      brand: dadaBrand._id,
      productName: 'DADA Noir Reserve',
      brandName: 'DADA Perfumes',
      sizeLabel: '50ml',
      sku: variant50.sku,
      quantity: 1,
      unitMrp: variant50.mrp,
      unitSellingPrice: variant50.sellingPrice,
      unitPurchaseCost: variant50.purchasePrice,
      lineTotal: variant50.sellingPrice,
      linePurchaseCost: variant50.purchasePrice
    });
    ord.items = [ordItem._id];
    await ord.save();

    let failPickup = true;
    let currentAwb = 'SMZ1110001';
    let currentTrackStatus = 'In Transit';

    globalThis.fetch = async (url, init) => {
      const u = String(url);
      if (u.includes('shipping-api.com')) {
        if (u.includes('/push-order')) {
          return new Response(JSON.stringify({ result: '1', data: { order_id: ord.orderNumber } }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          });
        }
        if (u.includes('/rate-calculator')) {
          return new Response(
            JSON.stringify({
              result: '1',
              data: { available_couriers: [{ courier_id: 88, courier_name: 'Xpressbees Surface', total_charges: 74 }] }
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (u.includes('/assign-courier')) {
          return new Response(
            JSON.stringify({
              result: '1',
              data: { awb_number: currentAwb, courier_id: 88, courier_name: 'Xpressbees Surface' }
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (u.includes('/schedule-pickup')) {
          if (failPickup) {
            return new Response(JSON.stringify({ result: '0', message: 'Pickup cutoff passed' }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' }
            });
          }
          return new Response(JSON.stringify({ result: '1', message: 'Pickup scheduled' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          });
        }
        if (u.includes('/get-order-label')) {
          return new Response(
            JSON.stringify({ result: '1', data: { label_url: `https://shipping-api.com/labels/${currentAwb}.pdf` } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (u.includes('/cancel-order')) {
          return new Response(JSON.stringify({ result: '1', message: 'Cancelled' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          });
        }
        if (u.includes('/track-order')) {
          return new Response(
            JSON.stringify({
              result: '1',
              data: { current_status: currentTrackStatus, scans: [{ status: currentTrackStatus, location: 'Surat Hub' }] }
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
      }
      return origFetch(url, init);
    };

    try {
      // 1. If pickup fails during shipOrderNow, pickupScheduledDate stays null & lastError explains it
      const shipRes = await request(app)
        .post(`/api/v1/shipments/orders/${ord._id}/ship`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ weightKg: 0.4 });
      expect(shipRes.status).toBe(200);
      expect(shipRes.body.data.awbCode).toBe('SMZ1110001');
      expect(shipRes.body.data.pickupScheduledDate).toBeFalsy();
      expect(shipRes.body.data.lastError).toMatch(/Pickup cutoff passed/i);
      const shipmentId = shipRes.body.data._id;

      // 2. Retry scheduling pickup succeeds cleanly via POST /shipments/:id/pickup
      failPickup = false;
      const pickupRes = await request(app)
        .post(`/api/v1/shipments/${shipmentId}/pickup`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(pickupRes.status).toBe(200);
      expect(pickupRes.body.data.pickupScheduledDate).toBeTruthy();
      expect(pickupRes.body.data.lastError).toBe('');

      // 3. Cancel shipment and re-book with new AWB
      const cancelRes = await request(app)
        .post(`/api/v1/shipments/${shipmentId}/cancel`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.data.isCancelled).toBe(true);

      currentAwb = 'SMZ2220002';
      const rebookRes = await request(app)
        .post(`/api/v1/shipments/orders/${ord._id}/ship`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ weightKg: 0.45 });
      expect(rebookRes.status).toBe(200);
      expect(rebookRes.body.data.isCancelled).toBe(false);
      expect(rebookRes.body.data.awbCode).toBe('SMZ2220002');

      // 4. Sync tracking automatically updates Order.orderStatus (In Transit -> Delivered)
      const syncInTransit = await request(app)
        .post(`/api/v1/shipments/${shipmentId}/sync`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(syncInTransit.status).toBe(200);
      let refreshedOrd = await Order.findById(ord._id).lean();
      expect(refreshedOrd.orderStatus).toBe('In Transit');

      currentTrackStatus = 'Delivered';
      const syncDelivered = await request(app)
        .post(`/api/v1/shipments/${shipmentId}/sync`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(syncDelivered.status).toBe(200);
      expect(syncDelivered.body.data.deliveredAt).toBeTruthy();
      refreshedOrd = await Order.findById(ord._id).lean();
      expect(refreshedOrd.orderStatus).toBe('Delivered');
    } finally {
      globalThis.fetch = origFetch;
      env.SHIPMOZO_PUBLIC_KEY = origPub;
      env.SHIPMOZO_PRIVATE_KEY = origPriv;
    }
  });

  it('computes real Profit & Loss from actual orders, shipping collected/paid, gateway fees, and categorized operating expenses with zero fake defaults', async () => {
    const futureDay = '2099-05-15';
    const dayDate = new Date(`${futureDay}T12:00:00.000+05:30`);

    // 1. Paid order with zero fake packagingCost default, ₹100 shipping collected, ₹75 real courier charge, ₹20 gateway fee
    const realOrd = await Order.create({
      orderNumber: `AST-PNL-${Date.now().toString().slice(-6)}`,
      customerEmail: 'real.pnl@astar.test',
      customerPhone: '9876543210',
      isGuest: true,
      shippingAddress: {
        fullName: 'Meera Shah',
        phone: '9876543210',
        email: 'real.pnl@astar.test',
        line1: '101 Luxury Lane',
        city: 'Surat',
        state: 'Gujarat',
        pincode: '395006',
        country: 'India'
      },
      subtotal: 1000,
      discountAmount: 100,
      shippingCharge: 100,
      taxAmount: 0,
      totalAmount: 1000,
      totalPurchaseCost: 400,
      estimatedPaymentFee: 20,
      shippingCostActual: 75,
      paymentStatus: 'paid',
      orderStatus: 'Confirmed',
      noReturnAcknowledged: true,
      noReturnAcknowledgedAt: dayDate,
      placedAt: dayDate
    });
    expect(realOrd.packagingCost).toBe(0);

    const { Expense } = await import('../src/models/index.js');
    await Expense.create([
      { title: 'Courier Bag & Bubble Wrap', category: 'packaging', amount: 30, date: dayDate },
      { title: 'Meta Ads Spend', category: 'marketing', amount: 150, date: dayDate },
      { title: 'Extra Pickup Van', category: 'shipping', amount: 25, date: dayDate }
    ]);

    const [dashRes, tlRes, detRes] = await Promise.all([
      request(app)
        .get(`/api/v1/reports/dashboard?startDate=${futureDay}&endDate=${futureDay}`)
        .set('Authorization', `Bearer ${adminToken}`),
      request(app)
        .get(`/api/v1/reports/timeline?period=daily&startDate=${futureDay}&endDate=${futureDay}`)
        .set('Authorization', `Bearer ${adminToken}`),
      request(app)
        .get(`/api/v1/reports/detailed?startDate=${futureDay}&endDate=${futureDay}`)
        .set('Authorization', `Bearer ${adminToken}`)
    ]);

    expect(dashRes.status).toBe(200);
    const k = dashRes.body.data.kpis;
    // Product Net Sales = 1000 - 100 = 900; COGS = 400; Gross Profit = 500
    expect(k.netRevenue).toBe(900);
    expect(k.costOfGoodsSold).toBe(400);
    expect(k.grossProfit).toBe(500);
    // Shipping Collected = 100; Shipping Expenses = 75 (order) + 25 (expense) = 100 -> Net Shipping = 0
    expect(k.shippingCollected).toBe(100);
    expect(k.shippingExpenses).toBe(100);
    expect(k.netShipping).toBe(0);
    // Packaging = 0 (order default removed) + 30 (expense) = 30
    expect(k.packagingExpenses).toBe(30);
    // Gateway = 20; Marketing = 150 -> Total OpEx = 100 + 30 + 20 + 150 = 300
    expect(k.paymentGatewayFees).toBe(20);
    expect(k.otherOperatingExpenses).toBe(150);
    expect(k.totalOperatingExpenses).toBe(300);
    // Real Net Profit = 500 (gross) + 100 (shipping collected) - 300 (all expenses) = 300
    expect(k.netProfit).toBe(300);

    // Timeline bucket matches Dashboard P&L exact numbers
    expect(tlRes.status).toBe(200);
    expect(tlRes.body.data).toHaveLength(1);
    expect(tlRes.body.data[0].bucket).toBe(futureDay);
    expect(tlRes.body.data[0].shippingCollected).toBe(100);
    expect(tlRes.body.data[0].totalExpenses).toBe(300);
    expect(tlRes.body.data[0].netProfit).toBe(300);

    // Detailed report includes expense breakdown
    expect(detRes.status).toBe(200);
    expect(Array.isArray(detRes.body.data.expenseByCategory)).toBe(true);
    expect(detRes.body.data.expenseByCategory.find((e) => e.category === 'marketing')?.totalAmount).toBe(150);
  });

  it('exports supplier-grouped procurement CSV and formatted Supplier Order PDF while denying customer access', async () => {
    const custDeniedCsv = await request(app)
      .get('/api/v1/orders/admin/export')
      .set('Authorization', `Bearer ${customerToken}`);
    expect([401, 403]).toContain(custDeniedCsv.status);

    const custDeniedPdf = await request(app)
      .get('/api/v1/orders/admin/supplier-pdf')
      .set('Authorization', `Bearer ${customerToken}`);
    expect([401, 403]).toContain(custDeniedPdf.status);

    const csvRes = await request(app)
      .get('/api/v1/orders/admin/export')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toMatch(/text\/csv/);
    expect(csvRes.text).toContain('SUPPLIER PURCHASE SUMMARY');
    expect(csvRes.text).toContain('Qty to Buy / Ordered');
    expect(csvRes.text).toContain('DATE-WISE CUSTOMER & ORDER BREAKDOWN');

    const pdfRes = await request(app)
      .get('/api/v1/orders/admin/supplier-pdf')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toMatch(/application\/pdf/);
    expect(Buffer.from(pdfRes.body).toString('utf8', 0, 5)).toBe('%PDF-');
  });

  it('serves approved public customer reviews on GET /api/v1/reviews/public while hiding unapproved reviews and private user details', async () => {
    const { Review } = await import('../src/models/index.js');
    const cust = await User.findOne({ email: 'cust@astar.test' }).lean();
    const otherUser = await User.create({
      name: 'Hidden Reviewer',
      email: 'hidden.review@astar.test',
      passwordHash: 'DummyHash123',
      role: 'customer'
    });

    await Review.deleteMany({ product: dadaProduct._id, user: { $in: [cust._id, otherUser._id] } });
    await Review.create([
      {
        product: dadaProduct._id,
        user: cust._id,
        authorName: 'Arjun Kapoor',
        rating: 5,
        title: 'Lasts all day',
        comment: 'Rich amber projection and completely sealed original box.',
        isVerifiedPurchase: true,
        isApproved: true
      },
      {
        product: dadaProduct._id,
        user: otherUser._id,
        authorName: 'Pending Tester',
        rating: 2,
        comment: 'Should not appear until approved.',
        isVerifiedPurchase: false,
        isApproved: false
      }
    ]);

    const res = await request(app).get('/api/v1/reviews/public');
    expect(res.status).toBe(200);
    const items = res.body.data || [];
    const arjun = items.find((r) => r.authorName === 'Arjun Kapoor');
    expect(arjun).toBeTruthy();
    expect(arjun.rating).toBe(5);
    expect(arjun.product?.name).toBe('DADA Noir Reserve');
    expect(arjun.user).toBeUndefined();
    expect(items.some((r) => r.authorName === 'Pending Tester')).toBe(false);
  });

  it('persists admin image uploads via MongoDB fallback when Cloudinary is unconfigured/invalid and serves them on GET /api/v1/media/:id', async () => {
    const samplePng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64'
    );

    // Customer cannot upload media
    const denied = await request(app)
      .post('/api/v1/media/upload?folder=banners')
      .set('Authorization', `Bearer ${customerToken}`)
      .attach('image', samplePng, { filename: 'test.png', contentType: 'image/png' });
    expect([401, 403]).toContain(denied.status);

    // Admin upload succeeds via persistent DB fallback and serves clean image bytes
    const upRes = await request(app)
      .post('/api/v1/media/upload?folder=banners')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('image', samplePng, { filename: 'banner.png', contentType: 'image/png' });
    expect(upRes.status).toBe(200);
    expect(upRes.body.data.publicId).toBeTruthy();
    expect(upRes.body.data.url).toContain(`/api/v1/media/${upRes.body.data.publicId}`);

    const getRes = await request(app).get(`/api/v1/media/${upRes.body.data.publicId}`);
    expect(getRes.status).toBe(200);
    expect(getRes.headers['content-type']).toMatch(/image\/png/);
    expect(Buffer.compare(Buffer.from(getRes.body), samplePng)).toBe(0);

    // Admin can delete uploaded photo cleanly
    const delRes = await request(app)
      .delete(`/api/v1/media/${upRes.body.data.publicId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.deleted).toBe(true);

    const afterDelGet = await request(app).get(`/api/v1/media/${upRes.body.data.publicId}`);
    expect(afterDelGet.status).toBe(404);
  });
});
