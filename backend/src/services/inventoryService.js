import { Inventory, ProductVariant, StockMovement, Product } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { invalidateCachePrefix } from '../utils/memoryCache.js';

export async function ensureInventoryForVariant(variant) {
  let inv = await Inventory.findOne({ variant: variant._id });
  if (!inv) {
    inv = await Inventory.create({
      product: variant.product,
      variant: variant._id,
      quantityOnHand: variant.stockQuantity ?? 0,
      lowStockThreshold: variant.lowStockThreshold ?? 5
    });
  }
  return inv;
}

export async function syncProductPriceRange(productId) {
  const activeVariants = await ProductVariant.find({ product: productId, isActive: true }).lean();
  if (!activeVariants.length) {
    await Product.findByIdAndUpdate(productId, { minPrice: 0, maxPrice: 0 });
    return;
  }
  const prices = activeVariants.map((v) => v.sellingPrice);
  await Product.findByIdAndUpdate(productId, {
    minPrice: Math.min(...prices),
    maxPrice: Math.max(...prices)
  });
  invalidateCachePrefix('catalog:');
}

/**
 * Adjust stock atomically for a single variant and record StockMovement.
 * Prevents stock from going negative on deductions.
 */
export async function adjustVariantStock({
  variantId,
  quantityDelta,
  movementType,
  referenceType = 'Manual',
  referenceNumber = '',
  referenceId = null,
  performedBy = null,
  reason = 'Stock adjustment',
  unitCost = 0
}) {
  if (!quantityDelta || quantityDelta === 0) {
    throw new AppError('Quantity delta cannot be zero', 400, 'INVALID_QUANTITY');
  }

  const variant = await ProductVariant.findById(variantId);
  if (!variant) {
    throw new AppError('Product variant not found', 404, 'VARIANT_NOT_FOUND');
  }

  await ensureInventoryForVariant(variant);

  const filter =
    quantityDelta < 0
      ? { variant: variantId, quantityOnHand: { $gte: Math.abs(quantityDelta) } }
      : { variant: variantId };

  const update = {
    $inc: { quantityOnHand: quantityDelta },
    ...(quantityDelta > 0 ? { $set: { lastRestockedAt: new Date() } } : {})
  };

  const updatedInv = await Inventory.findOneAndUpdate(filter, update, { new: true });
  if (!updatedInv) {
    throw new AppError(
      `Insufficient stock for ${variant.sizeLabel} (${variant.sku})`,
      409,
      'INSUFFICIENT_STOCK'
    );
  }

  const previousStock = updatedInv.quantityOnHand - quantityDelta;
  const newStock = updatedInv.quantityOnHand;

  await ProductVariant.findByIdAndUpdate(variantId, { $set: { stockQuantity: newStock } });
  invalidateCachePrefix('catalog:');

  const movement = await StockMovement.create({
    product: variant.product,
    variant: variant._id,
    inventory: updatedInv._id,
    quantity: quantityDelta,
    previousStock,
    newStock,
    movementType,
    referenceType,
    referenceNumber,
    referenceId,
    unitCost: unitCost || variant.purchasePrice,
    performedBy,
    reason
  });

  return { inventory: updatedInv, movement };
}

/**
 * Atomically deduct stock for all items in an order.
 * If any item fails due to insufficient stock, rolls back already deducted items cleanly.
 */
export async function deductStockForOrder(order, orderItems, performedBy = null) {
  const deducted = [];
  try {
    for (const item of orderItems) {
      const result = await adjustVariantStock({
        variantId: item.variant,
        quantityDelta: -item.quantity,
        movementType: 'order_out',
        referenceType: 'Order',
        referenceNumber: order.orderNumber,
        referenceId: order._id,
        performedBy,
        reason: `Order ${order.orderNumber} confirmed`,
        unitCost: item.unitPurchaseCost
      });
      deducted.push({ item, result });
    }
    return deducted;
  } catch (err) {
    // Compensating rollback for partial deductions
    for (const { item } of deducted) {
      await adjustVariantStock({
        variantId: item.variant,
        quantityDelta: item.quantity,
        movementType: 'adjustment_in',
        referenceType: 'Order',
        referenceNumber: order.orderNumber,
        referenceId: order._id,
        performedBy,
        reason: `Rollback failed deduction for order ${order.orderNumber}`,
        unitCost: item.unitPurchaseCost
      }).catch(() => {});
    }
    throw err;
  }
}

export async function restoreStockForOrder(order, orderItems, performedBy = null, reason = 'Order cancelled') {
  for (const item of orderItems) {
    await adjustVariantStock({
      variantId: item.variant,
      quantityDelta: item.quantity,
      movementType: 'order_cancel_in',
      referenceType: 'Order',
      referenceNumber: order.orderNumber,
      referenceId: order._id,
      performedBy,
      reason,
      unitCost: item.unitPurchaseCost
    });
  }
}
