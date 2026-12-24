import { TaxSetting } from '../models/index.js';
import { getCached, setCached } from '../utils/memoryCache.js';

export function round2(val) {
  return Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;
}

export const DEFAULT_TAX_CONFIG = {
  name: 'GST Standard Perfumes (18%)',
  gstEnabled: true,
  hsnCode: '33030050',
  gstRate: 18,
  cgstRate: 9,
  sgstRate: 9,
  igstRate: 18,
  isInclusive: true,
  stateOfOrigin: 'Maharashtra',
  gstin: '',
  legalBusinessName: 'Astar Perfumes Retail Pvt. Ltd.',
  businessAddress: 'Mumbai, Maharashtra, India'
};

export async function getActiveTaxSetting() {
  const cached = getCached('settings:tax');
  if (cached) return cached;

  const doc = await TaxSetting.findOne({ isDefault: true }).lean();
  if (!doc) return setCached('settings:tax', { ...DEFAULT_TAX_CONFIG }, 60000);
  return setCached(
    'settings:tax',
    {
      ...DEFAULT_TAX_CONFIG,
      ...doc,
      gstEnabled: doc.gstEnabled !== false
    },
    60000
  );
}

/**
 * Computes GST and final payable amount accurately for both Inclusive and Exclusive modes.
 * When `gstEnabled` is false (or gstRate <= 0), returns zero GST and excludes tax from totals.
 */
export function calculateGstBreakdown({
  subtotal = 0,
  discountAmount = 0,
  shippingCharge = 0,
  customerState = '',
  taxSetting = DEFAULT_TAX_CONFIG
}) {
  const preTaxTotal = round2(Math.max(0, Number(subtotal || 0) - Number(discountAmount || 0) + Number(shippingCharge || 0)));
  const gstEnabled = Boolean(taxSetting?.gstEnabled) && Number(taxSetting?.gstRate || 0) > 0;

  if (!gstEnabled) {
    return {
      gstEnabled: false,
      taxRate: 0,
      taxInclusive: true,
      taxAmount: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      totalAmount: preTaxTotal
    };
  }

  const rate = Number(taxSetting.gstRate);
  const taxInclusive = taxSetting.isInclusive !== false;
  const taxAmount = taxInclusive
    ? round2((preTaxTotal * rate) / (100 + rate))
    : round2((preTaxTotal * rate) / 100);
  const totalAmount = taxInclusive ? preTaxTotal : round2(preTaxTotal + taxAmount);

  const originState = String(taxSetting.stateOfOrigin || 'Maharashtra').trim().toLowerCase();
  const destState = String(customerState || '').trim().toLowerCase();
  const isIntraState = Boolean(destState && originState && destState === originState);

  const cgstAmount = isIntraState ? round2(taxAmount / 2) : 0;
  const sgstAmount = isIntraState ? round2(taxAmount - cgstAmount) : 0;
  const igstAmount = isIntraState ? 0 : taxAmount;

  return {
    gstEnabled: true,
    taxRate: rate,
    taxInclusive,
    taxAmount,
    cgstAmount,
    sgstAmount,
    igstAmount,
    totalAmount
  };
}
