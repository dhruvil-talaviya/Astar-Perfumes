import { Inventory, ProductVariant, StockMovement } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { adjustVariantStock } from '../services/inventoryService.js';
import { recordAuditLog } from '../services/auditService.js';
import { buildPaginationMeta, parsePaginationParams } from '../utils/paginate.js';

export const listInventory = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.lowStock === 'true') {
    filter.$expr = { $lte: ['$quantityOnHand', '$lowStockThreshold'] };
  } else if (req.query.outOfStock === 'true') {
    filter.quantityOnHand = 0;
  }

  const { hasPagination, page, limit, skip } = parsePaginationParams(req.query, 20, 100);
  if (hasPagination) {
    const [items, total] = await Promise.all([
      Inventory.find(filter)
        .populate({
          path: 'product',
          select: 'name slug brand gender',
          populate: { path: 'brand', select: 'name slug' }
        })
        .populate('variant', 'sizeLabel sku barcode purchasePrice sellingPrice mrp isActive')
        .sort({ quantityOnHand: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Inventory.countDocuments(filter)
    ]);
    return res.json({
      success: true,
      data: { items, pagination: buildPaginationMeta(page, limit, total) }
    });
  }

  const items = await Inventory.find(filter)
    .populate({
      path: 'product',
      select: 'name slug brand gender',
      populate: { path: 'brand', select: 'name slug' }
    })
    .populate('variant', 'sizeLabel sku barcode purchasePrice sellingPrice mrp isActive')
    .sort({ quantityOnHand: 1 })
    .lean();

  res.json({ success: true, data: items });
});

export const getInventoryAlerts = asyncHandler(async (_req, res) => {
  const [lowStock, outOfStock] = await Promise.all([
    Inventory.find({
      quantityOnHand: { $gt: 0 },
      $expr: { $lte: ['$quantityOnHand', '$lowStockThreshold'] }
    })
      .populate('product', 'name slug')
      .populate('variant', 'sizeLabel sku purchasePrice sellingPrice')
      .lean(),
    Inventory.find({ quantityOnHand: 0 })
      .populate('product', 'name slug')
      .populate('variant', 'sizeLabel sku purchasePrice sellingPrice')
      .lean()
  ]);

  res.json({ success: true, data: { lowStock, outOfStock } });
});

export const getInventoryValuation = asyncHandler(async (_req, res) => {
  const items = await Inventory.find()
    .populate('variant', 'purchasePrice sellingPrice mrp sizeLabel sku')
    .populate({ path: 'product', select: 'name brand', populate: { path: 'brand', select: 'name' } })
    .lean();

  let totalUnits = 0;
  let totalCostValue = 0;
  let totalRetailValue = 0;

  for (const item of items) {
    if (!item.variant) continue;
    const qty = item.quantityOnHand || 0;
    totalUnits += qty;
    totalCostValue += qty * (item.variant.purchasePrice || 0);
    totalRetailValue += qty * (item.variant.sellingPrice || 0);
  }

  res.json({
    success: true,
    data: {
      totalSkus: items.length,
      totalUnits,
      totalCostValue: Number(totalCostValue.toFixed(2)),
      totalRetailValue: Number(totalRetailValue.toFixed(2)),
      potentialGrossMargin: Number((totalRetailValue - totalCostValue).toFixed(2))
    }
  });
});

export const listStockMovements = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.variantId) filter.variant = req.query.variantId;
  if (req.query.movementType) filter.movementType = req.query.movementType;

  const { hasPagination, page, limit, skip } = parsePaginationParams(req.query, 20, 100);
  if (hasPagination) {
    const [movements, total] = await Promise.all([
      StockMovement.find(filter)
        .populate('product', 'name slug')
        .populate('variant', 'sizeLabel sku')
        .populate('performedBy', 'name email role')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      StockMovement.countDocuments(filter)
    ]);
    return res.json({
      success: true,
      data: { items: movements, pagination: buildPaginationMeta(page, limit, total) }
    });
  }

  const movements = await StockMovement.find(filter)
    .populate('product', 'name slug')
    .populate('variant', 'sizeLabel sku')
    .populate('performedBy', 'name email role')
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();

  res.json({ success: true, data: movements });
});

export const adjustStock = asyncHandler(async (req, res) => {
  const { variantId, quantityDelta, movementType, reason, referenceNumber } = req.body;
  const result = await adjustVariantStock({
    variantId,
    quantityDelta,
    movementType,
    referenceType: 'Manual',
    referenceNumber: referenceNumber || `ADJ-${Date.now()}`,
    performedBy: req.user._id,
    reason
  });

  await recordAuditLog({
    req,
    action: 'ADJUST_STOCK',
    resourceType: 'Inventory',
    resourceId: result.inventory._id,
    summary: `Adjusted stock (${quantityDelta > 0 ? `+${quantityDelta}` : quantityDelta}) for variant ${variantId}: ${reason}`
  });

  res.json({ success: true, data: result });
});
