import {
  Address,
  AdminPushSubscription,
  AdminUser,
  AuditLog,
  Brand,
  Complaint,
  ContactMessage,
  Coupon,
  Customer,
  EmailJob,
  Expense,
  NewsletterSubscriber,
  Notification,
  Order,
  Product,
  Setting,
  TaxSetting,
  User
} from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { recordAuditLog } from '../services/auditService.js';
import { escapeHtml, getDailyEmailUsage, retryFailedEmailJob, sendEmail } from '../services/emailService.js';
import { buildPaginationMeta, parsePaginationParams } from '../utils/paginate.js';
import { emitAdminNotification } from '../services/adminNotificationService.js';
import { round2 } from '../services/taxService.js';
import { getCached, invalidateCachePrefix, setCached } from '../utils/memoryCache.js';
import {
  getPublicVapidKey,
  sanitizePushCategories,
  sendAdminTestPush
} from '../services/webPushService.js';

// --- COUPONS ---
function buildCouponFilter(query = {}) {
  const filter = {};
  const search = String(query.search || '').trim();
  if (search) {
    filter.$or = [
      { code: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } }
    ];
  }
  const now = new Date();
  if (query.status === 'active') {
    filter.isActive = true;
    filter.expiryDate = { $gte: now };
  } else if (query.status === 'inactive') {
    filter.isActive = false;
  } else if (query.status === 'expired') {
    filter.expiryDate = { $lt: now };
  }
  return filter;
}

async function sanitizeCouponScopeRefs(payload = {}, effectiveType = payload.type) {
  const result = {};
  if ('applicableBrands' in payload) {
    const rawIds = Array.isArray(payload.applicableBrands) ? payload.applicableBrands.filter(Boolean) : [];
    const activeBrandIds = rawIds.length
      ? await Brand.find({ _id: { $in: rawIds }, isActive: true }).distinct('_id')
      : [];
    result.applicableBrands = activeBrandIds;
  }
  if ('applicableProducts' in payload) {
    const rawIds = Array.isArray(payload.applicableProducts) ? payload.applicableProducts.filter(Boolean) : [];
    const activeProductIds = rawIds.length
      ? await Product.find({ _id: { $in: rawIds }, isActive: true }).distinct('_id')
      : [];
    result.applicableProducts = activeProductIds;
  }
  if (effectiveType === 'brand' && (!result.applicableBrands || result.applicableBrands.length === 0)) {
    throw new AppError('Select at least one active brand for a brand coupon', 400, 'COUPON_BRAND_REQUIRED');
  }
  if (effectiveType === 'product' && (!result.applicableProducts || result.applicableProducts.length === 0)) {
    throw new AppError('Select at least one active perfume for a product coupon', 400, 'COUPON_PRODUCT_REQUIRED');
  }
  return result;
}

function cleanPopulatedCouponRefs(c) {
  return {
    ...c,
    applicableBrands: (c.applicableBrands || []).filter((b) => Boolean(b?._id && b?.isActive !== false)),
    applicableProducts: (c.applicableProducts || []).filter((p) => Boolean(p?._id && p?.isActive !== false))
  };
}

export const listCoupons = asyncHandler(async (req, res) => {
  const filter = buildCouponFilter(req.query);
  const { hasPagination, page, limit, skip } = parsePaginationParams(req.query, 20, 100);
  if (hasPagination) {
    const [coupons, total] = await Promise.all([
      Coupon.find(filter)
        .populate('applicableBrands', 'name isActive')
        .populate('applicableProducts', 'name isActive')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Coupon.countDocuments(filter)
    ]);
    return res.json({
      success: true,
      data: {
        items: coupons.map(cleanPopulatedCouponRefs),
        pagination: buildPaginationMeta(page, limit, total)
      }
    });
  }
  const coupons = await Coupon.find(filter)
    .populate('applicableBrands', 'name isActive')
    .populate('applicableProducts', 'name isActive')
    .sort({ createdAt: -1 })
    .lean();
  res.json({ success: true, data: coupons.map(cleanPopulatedCouponRefs) });
});

export const createCoupon = asyncHandler(async (req, res) => {
  const normalizedCode = req.body.code.trim().toUpperCase();
  const exists = await Coupon.findOne({ code: normalizedCode });
  if (exists) {
    throw new AppError(`Coupon code "${normalizedCode}" already exists`, 409, 'COUPON_EXISTS');
  }
  const cleanScope = await sanitizeCouponScopeRefs(req.body, req.body.type);
  const coupon = await Coupon.create({
    ...req.body,
    ...cleanScope,
    code: normalizedCode,
    value: req.body.type === 'free_shipping' ? 0 : req.body.value
  });
  await recordAuditLog({
    req,
    action: 'CREATE_COUPON',
    resourceType: 'Coupon',
    resourceId: coupon._id,
    summary: `Created coupon ${coupon.code}`
  });
  res.status(201).json({ success: true, data: coupon });
});

export const updateCoupon = asyncHandler(async (req, res) => {
  const current = await Coupon.findById(req.params.id);
  if (!current) throw new AppError('Coupon not found', 404, 'COUPON_NOT_FOUND');

  const updates = { ...req.body };
  if (updates.code) {
    updates.code = updates.code.trim().toUpperCase();
    const conflict = await Coupon.findOne({ code: updates.code, _id: { $ne: req.params.id } });
    if (conflict) {
      throw new AppError(`Coupon code "${updates.code}" already exists`, 409, 'COUPON_EXISTS');
    }
  }
  const effectiveType = updates.type || current.type;
  if ('applicableBrands' in updates || 'applicableProducts' in updates || updates.type) {
    const scopeInput = {
      applicableBrands: 'applicableBrands' in updates ? updates.applicableBrands : current.applicableBrands,
      applicableProducts: 'applicableProducts' in updates ? updates.applicableProducts : current.applicableProducts
    };
    const cleanScope = await sanitizeCouponScopeRefs(scopeInput, effectiveType);
    Object.assign(updates, cleanScope);
  }
  if (updates.type === 'free_shipping') updates.value = 0;

  const coupon = await Coupon.findByIdAndUpdate(req.params.id, updates, { returnDocument: 'after' });
  if (!coupon) throw new AppError('Coupon not found', 404, 'COUPON_NOT_FOUND');

  await recordAuditLog({
    req,
    action: 'UPDATE_COUPON',
    resourceType: 'Coupon',
    resourceId: coupon._id,
    summary: `Updated coupon ${coupon.code}`
  });
  res.json({ success: true, data: coupon });
});

export const deleteCoupon = asyncHandler(async (req, res) => {
  const coupon = await Coupon.findByIdAndDelete(req.params.id);
  if (!coupon) throw new AppError('Coupon not found', 404, 'COUPON_NOT_FOUND');

  await recordAuditLog({
    req,
    action: 'DELETE_COUPON',
    resourceType: 'Coupon',
    resourceId: coupon._id,
    summary: `Deleted coupon ${coupon.code}`
  });
  res.json({ success: true, message: `Coupon ${coupon.code} deleted` });
});

// --- COMPLAINTS (NO-RETURN POLICY EXCEPTIONS) ---
export const submitComplaint = asyncHandler(async (req, res) => {
  const { orderNumber, customerEmail } = req.body;
  const order = await Order.findOne({
    orderNumber: orderNumber.trim().toUpperCase(),
    customerEmail: customerEmail.toLowerCase()
  });
  if (!order) {
    throw new AppError('No matching order found for the provided order number and email', 404, 'ORDER_NOT_FOUND');
  }

  const count = await Complaint.countDocuments();
  const ticketNumber = `CMP-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;

  const complaint = await Complaint.create({
    ...req.body,
    ticketNumber,
    order: order._id,
    orderNumber: order.orderNumber,
    user: req.user?._id || order.user || null
  });

  await sendEmail({
    to: complaint.customerEmail,
    subject: `Complaint Ticket Received — ${ticketNumber} | Astar Perfumes`,
    html: `<p>Dear ${escapeHtml(complaint.customerName)},</p><p>We have received your exception claim <strong>${escapeHtml(ticketNumber)}</strong> for order <strong>${escapeHtml(order.orderNumber)}</strong> (${escapeHtml(complaint.issueType)}). Our quality team will review it within 24 business hours.</p>`,
    text: `Dear ${complaint.customerName}, we have received your exception claim ${ticketNumber} for order ${order.orderNumber}. Our quality team will review it within 24 business hours.`,
    templateName: 'complaint_received',
    dedupeKey: `complaint:${ticketNumber}`
  });

  await emitAdminNotification({
    category: 'complaint',
    title: `New Complaint: ${ticketNumber} (${order.orderNumber})`,
    message: `${complaint.customerName} reported ${complaint.issueType.replace(/_/g, ' ')}.`,
    link: '/astar-portal/complaints',
    metadata: { complaintId: String(complaint._id), ticketNumber, orderNumber: order.orderNumber }
  });

  res.status(201).json({ success: true, data: complaint });
});

export const listComplaintsAdmin = asyncHandler(async (req, res) => {
  const filter = req.query.status ? { status: req.query.status } : {};
  const { hasPagination, page, limit, skip } = parsePaginationParams(req.query, 15, 100);
  if (hasPagination) {
    const [complaints, total] = await Promise.all([
      Complaint.find(filter)
        .populate('order', 'orderNumber totalAmount orderStatus paymentStatus')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Complaint.countDocuments(filter)
    ]);
    return res.json({
      success: true,
      data: { items: complaints, pagination: buildPaginationMeta(page, limit, total) }
    });
  }
  const complaints = await Complaint.find(filter)
    .populate('order', 'orderNumber totalAmount orderStatus paymentStatus')
    .sort({ createdAt: -1 })
    .lean();
  res.json({ success: true, data: complaints });
});

export const reviewComplaintAdmin = asyncHandler(async (req, res) => {
  const { status, adminNotes } = req.body;
  const complaint = await Complaint.findByIdAndUpdate(
    req.params.id,
    {
      status,
      adminNotes: adminNotes || '',
      reviewedBy: req.user._id,
      reviewedAt: new Date()
    },
    { new: true }
  );
  if (!complaint) throw new AppError('Complaint not found', 404, 'COMPLAINT_NOT_FOUND');

  await recordAuditLog({
    req,
    action: 'REVIEW_COMPLAINT',
    resourceType: 'Complaint',
    resourceId: complaint._id,
    summary: `Updated complaint ${complaint.ticketNumber} to ${status}`
  });

  res.json({ success: true, data: complaint });
});

// --- EXPENSES ---
export const listExpenses = asyncHandler(async (req, res) => {
  const { hasPagination, page, limit, skip } = parsePaginationParams(req.query, 20, 100);
  if (hasPagination) {
    const [expenses, total] = await Promise.all([
      Expense.find().sort({ date: -1 }).skip(skip).limit(limit).lean(),
      Expense.countDocuments()
    ]);
    return res.json({
      success: true,
      data: { items: expenses, pagination: buildPaginationMeta(page, limit, total) }
    });
  }
  const expenses = await Expense.find().sort({ date: -1 }).limit(200).lean();
  res.json({ success: true, data: expenses });
});

export const createExpense = asyncHandler(async (req, res) => {
  const expense = await Expense.create({ ...req.body, createdBy: req.user._id });
  await recordAuditLog({
    req,
    action: 'CREATE_EXPENSE',
    resourceType: 'Expense',
    resourceId: expense._id,
    summary: `Logged expense ${expense.title} (₹${expense.amount})`
  });
  res.status(201).json({ success: true, data: expense });
});

// --- TAX & SETTINGS ---
export const getTaxSettings = asyncHandler(async (_req, res) => {
  let tax = await TaxSetting.findOne({ isDefault: true }).lean();
  if (!tax) {
    tax = await TaxSetting.create({
      name: 'GST Standard Perfumes (18%)',
      gstEnabled: true,
      hsnCode: '33030050',
      gstRate: 18,
      cgstRate: 9,
      sgstRate: 9,
      igstRate: 18,
      isInclusive: true,
      isDefault: true
    });
  }
  res.json({ success: true, data: { ...tax, gstEnabled: tax.gstEnabled !== false } });
});

export const updateTaxSettings = asyncHandler(async (req, res) => {
  const gstEnabled = req.body.gstEnabled !== false;
  const gstRate = Math.min(28, Math.max(0, Number(req.body.gstRate ?? 18)));
  const cgstRate = round2(gstRate / 2);
  const sgstRate = round2(gstRate - cgstRate);

  const payload = {
    ...req.body,
    gstEnabled,
    gstRate,
    cgstRate,
    sgstRate,
    igstRate: gstRate,
    isInclusive: req.body.isInclusive !== false,
    isDefault: true
  };

  const tax = await TaxSetting.findOneAndUpdate(
    { isDefault: true },
    payload,
    { upsert: true, new: true }
  );
  invalidateCachePrefix('settings:');
  await recordAuditLog({
    req,
    action: 'UPDATE_TAX_SETTINGS',
    resourceType: 'TaxSetting',
    resourceId: tax._id,
    summary: `Updated GST settings (${gstEnabled ? `Enabled @ ${tax.gstRate}%` : 'Disabled'})`
  });
  res.json({ success: true, data: tax });
});

export const getSettingByKey = asyncHandler(async (req, res) => {
  const isPublicRoute = req.originalUrl?.includes('/settings/public/');
  const cacheKey = isPublicRoute ? `settings:public:${req.params.key}` : null;
  if (cacheKey) {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    const cached = getCached(cacheKey);
    if (cached) {
      return res.json(cached);
    }
  }
  const doc = await Setting.findOne({ key: req.params.key }).lean();
  const payload = { success: true, data: doc?.value || {} };
  if (cacheKey) {
    setCached(cacheKey, payload, 60000);
  }
  res.json(payload);
});

export const upsertSettingByKey = asyncHandler(async (req, res) => {
  let value = req.body;
  if (req.params.key === 'website' && value && typeof value === 'object') {
    const waDigits = String(value.whatsappNumber || '').replace(/\D/g, '');
    if (waDigits && waDigits !== '919999999999') {
      const socialLinks = value.socialLinks && typeof value.socialLinks === 'object' ? { ...value.socialLinks } : {};
      const currentWaLink = String(socialLinks.whatsapp || '').trim();
      if (!currentWaLink || currentWaLink.includes('919999999999')) {
        socialLinks.whatsapp = `https://wa.me/${waDigits}`;
        value = { ...value, socialLinks };
      }
    }
  }

  const doc = await Setting.findOneAndUpdate(
    { key: req.params.key },
    { key: req.params.key, value, updatedBy: req.user._id },
    { upsert: true, new: true }
  );
  invalidateCachePrefix('settings:');
  await recordAuditLog({
    req,
    action: 'UPDATE_SETTING',
    resourceType: 'Setting',
    resourceId: req.params.key,
    summary: `Updated ${req.params.key} settings`
  });
  res.json({ success: true, data: doc.value });
});

async function enrichCustomersWithLiveOrderStats(customers) {
  if (!customers.length) return [];
  const emails = customers.map((c) => String(c.email || '').toLowerCase()).filter(Boolean);
  const [paidStats, allStats, users] = await Promise.all([
    Order.aggregate([
      {
        $match: {
          customerEmail: { $in: emails },
          paymentStatus: 'paid',
          orderStatus: { $nin: ['Cancelled', 'Failed', 'Refund Requested', 'Refunded'] }
        }
      },
      {
        $group: {
          _id: '$customerEmail',
          paidOrders: { $sum: 1 },
          totalSpent: { $sum: '$totalAmount' },
          lastOrderAt: { $max: '$placedAt' }
        }
      }
    ]),
    Order.aggregate([
      { $match: { customerEmail: { $in: emails } } },
      {
        $group: {
          _id: '$customerEmail',
          totalAttempts: { $sum: 1 },
          lastActivityAt: { $max: '$placedAt' }
        }
      }
    ]),
    User.find({ email: { $in: emails } }).select('_id email name phone googleId isEmailVerified createdAt').lean()
  ]);

  const paidMap = new Map(paidStats.map((s) => [s._id, s]));
  const allMap = new Map(allStats.map((s) => [s._id, s]));
  const userMap = new Map(users.map((u) => [u.email, u]));

  return customers.map((c) => {
    const emailKey = String(c.email || '').toLowerCase();
    const paid = paidMap.get(emailKey);
    const all = allMap.get(emailKey);
    const linkedUser = userMap.get(emailKey);
    return {
      ...c,
      user: c.user || linkedUser?._id || null,
      isGuest: !linkedUser && c.isGuest,
      accountType: linkedUser ? (linkedUser.googleId ? 'Google' : 'Email') : 'Guest',
      isEmailVerified: Boolean(linkedUser?.isEmailVerified),
      totalOrders: paid ? paid.paidOrders : c.totalOrders || 0,
      totalAttempts: all ? all.totalAttempts : c.totalOrders || 0,
      totalSpent: paid ? round2(paid.totalSpent) : round2(c.totalSpent || 0),
      lastOrderAt: paid?.lastOrderAt || all?.lastActivityAt || c.lastOrderAt || null
    };
  });
}

async function syncRegisteredUsersToCustomers() {
  const linkedUserIds = await Customer.distinct('user', { user: { $ne: null } });
  const missingUsers = await User.find({
    role: 'customer',
    _id: { $nin: linkedUserIds }
  })
    .select('_id name email phone createdAt')
    .lean();

  if (!missingUsers.length) return;

  const ops = missingUsers
    .filter((u) => u.email)
    .map((u) => {
      const emailLower = String(u.email).toLowerCase();
      return {
        updateOne: {
          filter: { email: emailLower },
          update: {
            $set: { user: u._id, isGuest: false },
            $setOnInsert: {
              name: u.name || emailLower.split('@')[0],
              email: emailLower,
              phone: u.phone || ''
            }
          },
          upsert: true
        }
      };
    });

  if (ops.length) {
    await Customer.bulkWrite(ops, { ordered: false });
  }
}

// --- CUSTOMERS, USERS, AUDIT LOGS, NOTIFICATIONS ---
export const listCustomersAdmin = asyncHandler(async (req, res) => {
  await syncRegisteredUsersToCustomers();

  const filter = {};
  if (req.query.search) {
    const regex = new RegExp(String(req.query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
  }
  const { hasPagination, page, limit, skip } = parsePaginationParams(req.query, 20, 100);
  if (hasPagination) {
    const [customers, total] = await Promise.all([
      Customer.find(filter).sort({ totalSpent: -1, createdAt: -1 }).skip(skip).limit(limit).lean(),
      Customer.countDocuments(filter)
    ]);
    const enriched = await enrichCustomersWithLiveOrderStats(customers);
    return res.json({
      success: true,
      data: { items: enriched, pagination: buildPaginationMeta(page, limit, total) }
    });
  }
  const customers = await Customer.find(filter).sort({ totalSpent: -1, createdAt: -1 }).limit(200).lean();
  const enriched = await enrichCustomersWithLiveOrderStats(customers);
  res.json({ success: true, data: enriched });
});

export const getCustomerDetailsAdmin = asyncHandler(async (req, res) => {
  const customer = await Customer.findById(req.params.id).lean();
  if (!customer) throw new AppError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');

  const emailLower = String(customer.email || '').toLowerCase();
  const linkedUser = await User.findOne({
    $or: [...(customer.user ? [{ _id: customer.user }] : []), ...(emailLower ? [{ email: emailLower }] : [])]
  })
    .select('name email phone googleId avatar isEmailVerified isActive lastLoginAt createdAt')
    .lean();

  const orderFilter = linkedUser
    ? { $or: [{ user: linkedUser._id }, { customerEmail: emailLower }] }
    : { customerEmail: emailLower };

  const [orders, addresses, complaints] = await Promise.all([
    Order.find(orderFilter).populate('items').sort({ placedAt: -1, createdAt: -1 }).lean(),
    linkedUser ? Address.find({ user: linkedUser._id }).sort({ isDefault: -1, createdAt: -1 }).lean() : Promise.resolve([]),
    Complaint.find({ customerEmail: emailLower }).sort({ createdAt: -1 }).lean()
  ]);

  let paidOrders = 0;
  let failedOrders = 0;
  let cancelledOrRefundedOrders = 0;
  let totalSpent = 0;
  let totalUnitsPurchased = 0;

  for (const o of orders) {
    if (o.paymentStatus === 'failed' || o.orderStatus === 'Failed') {
      failedOrders += 1;
    } else if (['Cancelled', 'Refunded', 'Refund Requested'].includes(o.orderStatus) || o.paymentStatus === 'refunded') {
      cancelledOrRefundedOrders += 1;
    } else if (o.paymentStatus === 'paid') {
      paidOrders += 1;
      totalSpent = round2(totalSpent + Number(o.totalAmount || 0));
      for (const item of o.items || []) {
        totalUnitsPurchased += Number(item.quantity || 0);
      }
    }
  }

  res.json({
    success: true,
    data: {
      customer: {
        ...customer,
        accountType: linkedUser ? (linkedUser.googleId ? 'Google' : 'Email') : 'Guest',
        isGuest: !linkedUser && customer.isGuest,
        isEmailVerified: Boolean(linkedUser?.isEmailVerified),
        joinedAt: linkedUser?.createdAt || customer.createdAt,
        lastLoginAt: linkedUser?.lastLoginAt || null
      },
      stats: {
        totalOrdersCount: orders.length,
        paidOrders,
        failedOrders,
        cancelledOrRefundedOrders,
        totalSpent,
        averageOrderValue: paidOrders > 0 ? round2(totalSpent / paidOrders) : 0,
        totalUnitsPurchased
      },
      addresses,
      orders,
      complaints
    }
  });
});

export const listAuditLogs = asyncHandler(async (req, res) => {
  const { hasPagination, page, limit, skip } = parsePaginationParams(req.query, 25, 100);
  if (hasPagination) {
    const [logs, total] = await Promise.all([
      AuditLog.find().sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      AuditLog.countDocuments()
    ]);
    return res.json({
      success: true,
      data: { items: logs, pagination: buildPaginationMeta(page, limit, total) }
    });
  }
  const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(200).lean();
  res.json({ success: true, data: logs });
});

export const listNotifications = asyncHandler(async (req, res) => {
  const { category, channel = 'in_app', unreadOnly } = req.query;
  const filter = {};
  if (channel && channel !== 'all') filter.channel = channel;
  if (channel === 'in_app') filter.recipient = 'admin';
  if (category) filter.category = category;
  if (unreadOnly === 'true') filter.isRead = false;

  const { page, limit, skip } = parsePaginationParams(req.query, 20, 100);
  const [notifications, total, unreadCount, unreadOrderCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ channel: 'in_app', recipient: 'admin', isRead: false }),
    Order.countDocuments({ adminSeenAt: null })
  ]);

  return res.json({
    success: true,
    data: {
      items: notifications,
      unreadCount,
      unreadOrderCount,
      pagination: buildPaginationMeta(page, limit, total)
    }
  });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  const doc = await Notification.findByIdAndUpdate(
    req.params.id,
    { $set: { isRead: true } },
    { new: true }
  ).lean();
  if (!doc) throw new AppError('Notification not found', 404, 'NOTIFICATION_NOT_FOUND');
  const unreadCount = await Notification.countDocuments({ channel: 'in_app', recipient: 'admin', isRead: false });
  res.json({ success: true, data: { notification: doc, unreadCount } });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  const filter = { channel: 'in_app', recipient: 'admin', isRead: false };
  if (req.body?.category) filter.category = req.body.category;
  await Notification.updateMany(filter, { $set: { isRead: true } });
  const unreadCount = await Notification.countDocuments({ channel: 'in_app', recipient: 'admin', isRead: false });
  res.json({ success: true, data: { unreadCount } });
});

export const listEmailJobsAdmin = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = String(req.query.status);
  const { page, limit, skip } = parsePaginationParams(req.query, 20, 100);
  const [jobs, total, usage] = await Promise.all([
    EmailJob.find(filter)
      .select('-html')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    EmailJob.countDocuments(filter),
    getDailyEmailUsage()
  ]);

  res.json({
    success: true,
    data: {
      items: jobs,
      quota: usage,
      pagination: buildPaginationMeta(page, limit, total)
    }
  });
});

export const retryEmailJobAdmin = asyncHandler(async (req, res) => {
  const result = await retryFailedEmailJob(req.params.id);
  if (!result) throw new AppError('Email job not found', 404, 'EMAIL_JOB_NOT_FOUND');

  await recordAuditLog({
    req,
    action: 'RETRY_EMAIL_JOB',
    resourceType: 'EmailJob',
    resourceId: req.params.id,
    summary: `Manual retry triggered for email job ${req.params.id} (${result.job?.to})`
  });

  res.json({ success: true, data: result });
});

export const subscribeNewsletter = asyncHandler(async (req, res) => {
  const { email, source = 'footer' } = req.body;
  if (!email) throw new AppError('Email is required', 400, 'EMAIL_REQUIRED');
  const sub = await NewsletterSubscriber.findOneAndUpdate(
    { email: email.toLowerCase().trim() },
    { isSubscribed: true, source },
    { upsert: true, new: true }
  );
  res.status(201).json({ success: true, data: sub });
});

export const submitContactMessage = asyncHandler(async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const phone = String(req.body?.phone || '').trim();
  const subject = String(req.body?.subject || '').trim() || 'General Inquiry';
  const message = String(req.body?.message || '').trim();

  if (!name || !email || !message) {
    throw new AppError('Name, email, and message are required', 400, 'VALIDATION_ERROR');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new AppError('Please enter a valid email address', 400, 'INVALID_EMAIL');
  }

  const ticketNumber = `MSG-${Math.floor(100000 + Math.random() * 900000)}`;
  const saved = await ContactMessage.create({
    ticketNumber,
    user: req.user?._id || null,
    name,
    email,
    phone,
    subject,
    message,
    status: 'new',
    isRead: false
  });

  await emitAdminNotification({
    category: 'system',
    title: `New Contact Message (${ticketNumber}): ${subject}`,
    message: `${name} (${email}${phone ? `, ${phone}` : ''}) sent an inquiry.`,
    link: '/astar-portal/messages',
    metadata: { contactMessageId: String(saved._id), ticketNumber, email }
  });

  const websiteSetting = await Setting.findOne({ key: 'website' }).lean();
  const recipientEmail =
    websiteSetting?.value?.supportEmail?.trim() || process.env.SMTP_USER || 'astarperfumes01@gmail.com';
  await sendEmail({
    to: recipientEmail,
    subject: `Contact Inquiry [${ticketNumber}]: ${subject} — ${name}`,
    html: `<p><strong>Ticket:</strong> ${escapeHtml(ticketNumber)}</p><p><strong>From:</strong> ${escapeHtml(name)} (${escapeHtml(email)}, ${escapeHtml(phone || 'N/A')})</p><p>${escapeHtml(message).replace(/\n/g, '<br/>')}</p>`,
    text: `Ticket: ${ticketNumber}\nFrom: ${name} (${email}, ${phone || 'N/A'})\nSubject: ${subject}\n\n${message}`,
    replyTo: email,
    templateName: 'contact_form',
    awaitDelivery: false
  }).catch(() => {});

  res.status(201).json({
    success: true,
    data: saved,
    message: 'Thank you. Our fragrance concierge will respond shortly.'
  });
});

export const listContactMessagesAdmin = asyncHandler(async (req, res) => {
  const { status, unreadOnly, search } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (unreadOnly === 'true') filter.isRead = false;
  if (search) {
    const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ ticketNumber: regex }, { name: regex }, { email: regex }, { phone: regex }, { subject: regex }];
  }

  const { page, limit, skip } = parsePaginationParams({ page: req.query.page || 1, limit: req.query.limit || 15 }, 15, 100);
  const [items, total, unreadCount] = await Promise.all([
    ContactMessage.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    ContactMessage.countDocuments(filter),
    ContactMessage.countDocuments({ isRead: false })
  ]);

  res.json({
    success: true,
    data: {
      items,
      unreadCount,
      pagination: buildPaginationMeta(page, limit, total)
    }
  });
});

export const updateContactMessageAdmin = asyncHandler(async (req, res) => {
  const { status, adminNotes, isRead } = req.body || {};
  const updates = {};
  if (status && ['new', 'in_progress', 'resolved', 'archived'].includes(status)) {
    updates.status = status;
    updates.reviewedBy = req.user._id;
    updates.reviewedAt = new Date();
  }
  if (typeof adminNotes === 'string') {
    updates.adminNotes = adminNotes.trim();
  }
  if (typeof isRead === 'boolean') {
    updates.isRead = isRead;
    if (isRead) updates.readAt = new Date();
  }

  const doc = await ContactMessage.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true }).lean();
  if (!doc) throw new AppError('Contact message not found', 404, 'CONTACT_MESSAGE_NOT_FOUND');

  await recordAuditLog({
    req,
    action: 'UPDATE_CONTACT_MESSAGE',
    resourceType: 'ContactMessage',
    resourceId: doc._id,
    summary: `Updated inquiry ${doc.ticketNumber}${updates.status ? ` -> ${updates.status}` : ''}`
  });

  res.json({ success: true, data: doc });
});

export const deleteContactMessageAdmin = asyncHandler(async (req, res) => {
  const doc = await ContactMessage.findByIdAndDelete(req.params.id).lean();
  if (!doc) throw new AppError('Contact message not found', 404, 'CONTACT_MESSAGE_NOT_FOUND');
  await recordAuditLog({
    req,
    action: 'DELETE_CONTACT_MESSAGE',
    resourceType: 'ContactMessage',
    resourceId: doc._id,
    summary: `Deleted contact inquiry ${doc.ticketNumber}`
  });
  res.json({ success: true, data: doc });
});

// --- ADMIN MOBILE / WEB PUSH NOTIFICATIONS ---
export const getAdminPushStatus = asyncHandler(async (req, res) => {
  const currentEndpoint = String(req.query.endpoint || '').trim();
  const [publicKey, myDevices, totalActiveDevices] = await Promise.all([
    getPublicVapidKey(),
    AdminPushSubscription.find({ adminUser: req.user._id, isActive: true })
      .select('endpoint deviceLabel userAgent categories isActive lastSuccessAt lastError createdAt updatedAt')
      .sort({ updatedAt: -1 })
      .lean(),
    AdminPushSubscription.countDocuments({ isActive: true })
  ]);

  const currentDevice = currentEndpoint ? myDevices.find((d) => d.endpoint === currentEndpoint) || null : null;

  res.json({
    success: true,
    data: {
      publicKey,
      devices: myDevices,
      currentDevice,
      isCurrentDeviceSubscribed: Boolean(currentDevice),
      totalActiveDevices
    }
  });
});

export const subscribeAdminPush = asyncHandler(async (req, res) => {
  const { subscription, deviceLabel, categories } = req.body || {};
  const endpoint = String(subscription?.endpoint || '').trim();
  const p256dh = String(subscription?.keys?.p256dh || '').trim();
  const auth = String(subscription?.keys?.auth || '').trim();

  if (!/^https:\/\/.+/i.test(endpoint) || !p256dh || !auth) {
    throw new AppError('Valid HTTPS push subscription endpoint and encryption keys are required', 400, 'INVALID_PUSH_SUBSCRIPTION');
  }

  const cleanCategories = sanitizePushCategories(categories);
  const cleanLabel = String(deviceLabel || 'Admin Phone / Browser').trim().slice(0, 120) || 'Admin Device';
  const userAgent = String(req.headers['user-agent'] || '').trim().slice(0, 300);

  const doc = await AdminPushSubscription.findOneAndUpdate(
    { adminUser: req.user._id, endpoint },
    {
      $set: {
        adminUser: req.user._id,
        endpoint,
        keys: { p256dh, auth },
        deviceLabel: cleanLabel,
        userAgent,
        categories: cleanCategories,
        isActive: true,
        lastError: ''
      }
    },
    { upsert: true, new: true }
  )
    .select('endpoint deviceLabel categories isActive lastSuccessAt lastError createdAt updatedAt')
    .lean();

  await recordAuditLog({
    req,
    action: 'ENABLE_ADMIN_PUSH',
    resourceType: 'AdminPushSubscription',
    resourceId: doc._id,
    summary: `Enabled mobile/browser order alerts on "${cleanLabel}" (${cleanCategories.join(', ')})`
  });

  res.status(201).json({ success: true, data: doc });
});

export const updateAdminPushPreferences = asyncHandler(async (req, res) => {
  const { endpoint, categories, deviceLabel } = req.body || {};
  const cleanEndpoint = String(endpoint || '').trim();
  if (!cleanEndpoint) {
    throw new AppError('Subscription endpoint is required', 400, 'INVALID_PUSH_ENDPOINT');
  }

  const updates = {};
  if (Array.isArray(categories)) {
    updates.categories = sanitizePushCategories(categories);
  }
  if (typeof deviceLabel === 'string' && deviceLabel.trim()) {
    updates.deviceLabel = deviceLabel.trim().slice(0, 120);
  }

  const doc = await AdminPushSubscription.findOneAndUpdate(
    { adminUser: req.user._id, endpoint: cleanEndpoint, isActive: true },
    { $set: updates },
    { new: true }
  )
    .select('endpoint deviceLabel categories isActive lastSuccessAt lastError createdAt updatedAt')
    .lean();

  if (!doc) {
    throw new AppError('Active push subscription not found for this device', 404, 'PUSH_SUBSCRIPTION_NOT_FOUND');
  }

  res.json({ success: true, data: doc });
});

export const unsubscribeAdminPush = asyncHandler(async (req, res) => {
  const endpoint = String(req.body?.endpoint || req.query?.endpoint || '').trim();
  if (!endpoint) {
    throw new AppError('Subscription endpoint is required to disable device alerts', 400, 'INVALID_PUSH_ENDPOINT');
  }

  const removed = await AdminPushSubscription.findOneAndDelete({
    adminUser: req.user._id,
    endpoint
  }).lean();

  if (removed) {
    await recordAuditLog({
      req,
      action: 'DISABLE_ADMIN_PUSH',
      resourceType: 'AdminPushSubscription',
      resourceId: removed._id,
      summary: `Disabled mobile/browser order alerts on "${removed.deviceLabel}"`
    });
  }

  res.json({ success: true, data: { removed: Boolean(removed) } });
});

export const sendAdminPushTest = asyncHandler(async (req, res) => {
  const endpoint = String(req.body?.endpoint || '').trim();
  const result = await sendAdminTestPush(req.user._id, endpoint);
  if (result.totalDevices === 0) {
    throw new AppError('Enable mobile alerts on this device first before sending a test notification', 400, 'PUSH_SUBSCRIPTION_MISSING');
  }
  res.json({ success: true, data: result });
});
