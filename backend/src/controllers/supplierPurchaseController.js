import { ProductVariant, PurchaseItem, PurchaseOrder, Supplier } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { adjustVariantStock } from '../services/inventoryService.js';
import { recordAuditLog } from '../services/auditService.js';
import { buildPaginationMeta, parsePaginationParams } from '../utils/paginate.js';

export const listSuppliers = asyncHandler(async (req, res) => {
  const filter = req.query.includeInactive === 'true' ? {} : { status: { $ne: 'inactive' } };
  const { hasPagination, page, limit, skip } = parsePaginationParams(req.query, 12, 100);
  if (hasPagination) {
    const [suppliers, total] = await Promise.all([
      Supplier.find(filter).populate('brandsSupplied', 'name slug').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Supplier.countDocuments(filter)
    ]);
    return res.json({
      success: true,
      data: { items: suppliers, pagination: buildPaginationMeta(page, limit, total) }
    });
  }
  const suppliers = await Supplier.find(filter)
    .populate('brandsSupplied', 'name slug')
    .sort({ createdAt: -1 })
    .lean();
  res.json({ success: true, data: suppliers });
});

export const getSupplierDetails = asyncHandler(async (req, res) => {
  const supplier = await Supplier.findById(req.params.id).populate('brandsSupplied', 'name slug').lean();
  if (!supplier) throw new AppError('Supplier not found', 404, 'SUPPLIER_NOT_FOUND');

  const purchases = await PurchaseOrder.find({ supplier: supplier._id })
    .populate({ path: 'items', populate: [{ path: 'product', select: 'name' }, { path: 'variant', select: 'sizeLabel sku' }] })
    .sort({ purchaseDate: -1 })
    .lean();

  res.json({ success: true, data: { supplier, purchases } });
});

export const createSupplier = asyncHandler(async (req, res) => {
  const supplier = await Supplier.create(req.body);
  await recordAuditLog({
    req,
    action: 'CREATE_SUPPLIER',
    resourceType: 'Supplier',
    resourceId: supplier._id,
    summary: `Added supplier ${supplier.companyName}`
  });
  res.status(201).json({ success: true, data: supplier });
});

export const updateSupplier = asyncHandler(async (req, res) => {
  const supplier = await Supplier.findByIdAndUpdate(req.params.id, req.body, { new: true });
  if (!supplier) throw new AppError('Supplier not found', 404, 'SUPPLIER_NOT_FOUND');
  await recordAuditLog({
    req,
    action: 'UPDATE_SUPPLIER',
    resourceType: 'Supplier',
    resourceId: supplier._id,
    summary: `Updated supplier ${supplier.companyName}`
  });
  res.json({ success: true, data: supplier });
});

export const deleteSupplier = asyncHandler(async (req, res) => {
  const supplier = await Supplier.findById(req.params.id);
  if (!supplier) throw new AppError('Supplier not found', 404, 'SUPPLIER_NOT_FOUND');

  const poCount = await PurchaseOrder.countDocuments({ supplier: supplier._id });
  if (poCount === 0) {
    await Supplier.findByIdAndDelete(supplier._id);
  } else {
    supplier.status = 'inactive';
    await supplier.save();
  }

  await recordAuditLog({
    req,
    action: 'DELETE_SUPPLIER',
    resourceType: 'Supplier',
    resourceId: supplier._id,
    summary: `${poCount === 0 ? 'Deleted' : 'Deactivated'} supplier ${supplier.companyName}`
  });

  res.json({
    success: true,
    message: poCount === 0 ? 'Supplier permanently deleted' : 'Supplier archived (linked purchase orders preserved)'
  });
});

// --- PURCHASE ORDERS ---
export const listPurchaseOrders = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.supplierId) filter.supplier = req.query.supplierId;
  if (req.query.status) filter.status = req.query.status;

  const { hasPagination, page, limit, skip } = parsePaginationParams(req.query, 15, 100);
  if (hasPagination) {
    const [orders, total] = await Promise.all([
      PurchaseOrder.find(filter)
        .populate('supplier', 'name companyName phone gstin')
        .populate({
          path: 'items',
          populate: [
            { path: 'product', select: 'name slug' },
            { path: 'variant', select: 'sizeLabel sku' }
          ]
        })
        .sort({ purchaseDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      PurchaseOrder.countDocuments(filter)
    ]);
    return res.json({
      success: true,
      data: { items: orders, pagination: buildPaginationMeta(page, limit, total) }
    });
  }

  const orders = await PurchaseOrder.find(filter)
    .populate('supplier', 'name companyName phone gstin')
    .populate({
      path: 'items',
      populate: [
        { path: 'product', select: 'name slug' },
        { path: 'variant', select: 'sizeLabel sku' }
      ]
    })
    .sort({ purchaseDate: -1, createdAt: -1 })
    .lean();

  res.json({ success: true, data: orders });
});

export const createPurchaseOrder = asyncHandler(async (req, res) => {
  const {
    supplierId,
    invoiceNumber = '',
    purchaseDate,
    additionalCosts = 0,
    paidAmount = 0,
    notes = '',
    items = [],
    markReceived = false
  } = req.body;

  const supplier = await Supplier.findById(supplierId);
  if (!supplier) throw new AppError('Supplier not found', 404, 'SUPPLIER_NOT_FOUND');
  if (!Array.isArray(items) || !items.length) {
    throw new AppError('At least one purchase item is required', 400, 'EMPTY_PURCHASE');
  }

  const poCount = await PurchaseOrder.countDocuments();
  const poNumber = `PO-${new Date().getFullYear()}-${String(poCount + 1).padStart(4, '0')}-${Math.random()
    .toString(36)
    .slice(2, 5)
    .toUpperCase()}`;

  let subtotal = 0;
  let gstAmount = 0;
  const preparedItems = [];

  for (const row of items) {
    const variant = await ProductVariant.findById(row.variantId);
    if (!variant) throw new AppError(`Variant ${row.variantId} not found`, 404, 'VARIANT_NOT_FOUND');
    const qty = Number(row.quantity);
    const unitCost = Number(row.unitCost);
    const gstPercent = Number(row.gstPercent ?? 18);
    const lineBase = qty * unitCost;
    const lineGst = Number(((lineBase * gstPercent) / 100).toFixed(2));
    const lineTotal = Number((lineBase + lineGst).toFixed(2));
    subtotal += lineBase;
    gstAmount += lineGst;

    preparedItems.push({
      supplier: supplier._id,
      product: variant.product,
      variant: variant._id,
      quantity: qty,
      unitCost,
      gstPercent,
      gstAmount: lineGst,
      lineTotal
    });
  }

  const totalAmount = Number((subtotal + gstAmount + Number(additionalCosts || 0)).toFixed(2));

  const po = await PurchaseOrder.create({
    poNumber,
    invoiceNumber,
    purchaseDate: purchaseDate ? new Date(purchaseDate) : new Date(),
    supplier: supplier._id,
    subtotal: Number(subtotal.toFixed(2)),
    gstAmount: Number(gstAmount.toFixed(2)),
    additionalCosts: Number(additionalCosts || 0),
    totalAmount,
    paidAmount: Number(paidAmount || 0),
    status: markReceived ? 'received' : 'ordered',
    receivedAt: markReceived ? new Date() : undefined,
    notes,
    createdBy: req.user._id
  });

  const createdItems = await PurchaseItem.insertMany(
    preparedItems.map((i) => ({ ...i, purchaseOrder: po._id }))
  );
  po.items = createdItems.map((i) => i._id);
  await po.save();

  if (markReceived) {
    for (const item of createdItems) {
      await adjustVariantStock({
        variantId: item.variant,
        quantityDelta: item.quantity,
        movementType: 'purchase_in',
        referenceType: 'PurchaseOrder',
        referenceNumber: po.poNumber,
        referenceId: po._id,
        performedBy: req.user._id,
        reason: `Purchase received from ${supplier.companyName} (${po.poNumber})`,
        unitCost: item.unitCost
      });
    }
  }

  await recordAuditLog({
    req,
    action: 'CREATE_PURCHASE_ORDER',
    resourceType: 'PurchaseOrder',
    resourceId: po._id,
    summary: `Created ${po.poNumber} for ${supplier.companyName} (₹${po.totalAmount})`
  });

  const hydrated = await PurchaseOrder.findById(po._id)
    .populate('supplier', 'name companyName')
    .populate({ path: 'items', populate: [{ path: 'product', select: 'name' }, { path: 'variant', select: 'sizeLabel sku' }] });

  res.status(201).json({ success: true, data: hydrated });
});

export const receivePurchaseOrder = asyncHandler(async (req, res) => {
  const po = await PurchaseOrder.findById(req.params.id).populate('supplier', 'companyName');
  if (!po) throw new AppError('Purchase order not found', 404, 'PO_NOT_FOUND');
  if (po.status === 'received') {
    throw new AppError('Purchase order already marked as received', 400, 'PO_ALREADY_RECEIVED');
  }
  if (po.status === 'cancelled') {
    throw new AppError('Cannot receive a cancelled purchase order', 400, 'PO_CANCELLED');
  }

  const items = await PurchaseItem.find({ purchaseOrder: po._id });
  for (const item of items) {
    await adjustVariantStock({
      variantId: item.variant,
      quantityDelta: item.quantity,
      movementType: 'purchase_in',
      referenceType: 'PurchaseOrder',
      referenceNumber: po.poNumber,
      referenceId: po._id,
      performedBy: req.user._id,
      reason: `Stock received from ${po.supplier?.companyName || 'Supplier'} (${po.poNumber})`,
      unitCost: item.unitCost
    });
  }

  po.status = 'received';
  po.receivedAt = new Date();
  await po.save();

  await recordAuditLog({
    req,
    action: 'RECEIVE_PURCHASE_ORDER',
    resourceType: 'PurchaseOrder',
    resourceId: po._id,
    summary: `Received ${po.poNumber}; stock updated for ${items.length} line items`
  });

  res.json({ success: true, data: po });
});

export const recordPurchasePayment = asyncHandler(async (req, res) => {
  const { paidAmount } = req.body;
  const po = await PurchaseOrder.findById(req.params.id);
  if (!po) throw new AppError('Purchase order not found', 404, 'PO_NOT_FOUND');

  po.paidAmount = Number((po.paidAmount + Number(paidAmount || 0)).toFixed(2));
  await po.save();

  await recordAuditLog({
    req,
    action: 'PAYMENT_PURCHASE_ORDER',
    resourceType: 'PurchaseOrder',
    resourceId: po._id,
    summary: `Recorded payment ₹${paidAmount} on ${po.poNumber}`
  });

  res.json({ success: true, data: po });
});

export const updatePurchaseOrder = asyncHandler(async (req, res) => {
  const po = await PurchaseOrder.findById(req.params.id);
  if (!po) throw new AppError('Purchase order not found', 404, 'PO_NOT_FOUND');

  const { supplierId, invoiceNumber, purchaseDate, additionalCosts, paidAmount, notes } = req.body;
  if (supplierId) {
    const sup = await Supplier.findById(supplierId);
    if (!sup) throw new AppError('Supplier not found', 404, 'SUPPLIER_NOT_FOUND');
    po.supplier = sup._id;
  }
  if (invoiceNumber !== undefined) po.invoiceNumber = String(invoiceNumber);
  if (purchaseDate) po.purchaseDate = new Date(purchaseDate);
  if (additionalCosts !== undefined) po.additionalCosts = Math.max(0, Number(additionalCosts) || 0);
  if (paidAmount !== undefined) po.paidAmount = Math.max(0, Number(paidAmount) || 0);
  if (notes !== undefined) po.notes = String(notes);

  po.totalAmount = Number((Number(po.subtotal || 0) + Number(po.gstAmount || 0) + Number(po.additionalCosts || 0)).toFixed(2));
  await po.save();

  await recordAuditLog({
    req,
    action: 'UPDATE_PURCHASE_ORDER',
    resourceType: 'PurchaseOrder',
    resourceId: po._id,
    summary: `Updated ${po.poNumber} (Total ₹${po.totalAmount}, Paid ₹${po.paidAmount})`
  });

  const hydrated = await PurchaseOrder.findById(po._id)
    .populate('supplier', 'name companyName phone gstin')
    .populate({ path: 'items', populate: [{ path: 'product', select: 'name slug' }, { path: 'variant', select: 'sizeLabel sku' }] });

  res.json({ success: true, data: hydrated });
});

export const deletePurchaseOrder = asyncHandler(async (req, res) => {
  const po = await PurchaseOrder.findById(req.params.id);
  if (!po) throw new AppError('Purchase order not found', 404, 'PO_NOT_FOUND');

  const items = await PurchaseItem.find({ purchaseOrder: po._id });
  if (po.status === 'received') {
    for (const item of items) {
      await adjustVariantStock({
        variantId: item.variant,
        quantityDelta: -Math.abs(item.quantity),
        movementType: 'adjustment_out',
        referenceType: 'PurchaseOrder',
        referenceNumber: po.poNumber,
        referenceId: po._id,
        performedBy: req.user._id,
        reason: `Reversed deleted purchase order ${po.poNumber}`,
        unitCost: item.unitCost
      });
    }
  }

  await PurchaseItem.deleteMany({ purchaseOrder: po._id });
  await PurchaseOrder.findByIdAndDelete(po._id);

  await recordAuditLog({
    req,
    action: 'DELETE_PURCHASE_ORDER',
    resourceType: 'PurchaseOrder',
    resourceId: po._id,
    summary: `Deleted purchase order ${po.poNumber}`
  });

  res.json({ success: true, message: `Purchase order ${po.poNumber} deleted` });
});
