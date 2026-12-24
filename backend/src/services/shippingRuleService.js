import { Setting } from '../models/index.js';
import { getCached, setCached } from '../utils/memoryCache.js';

export const DEFAULT_SHIPPING_RULES = {
  freeShippingThreshold: 0, // 0 disables automatic free threshold; standard parcel shipping applies unless FREESHIP coupon is used
  standardCharge: 100,
  weightSurchargePer500g: 0,
  remoteStates: [
    'Jammu & Kashmir',
    'Ladakh',
    'Assam',
    'Arunachal Pradesh',
    'Manipur',
    'Meghalaya',
    'Mizoram',
    'Nagaland',
    'Sikkim',
    'Tripura',
    'Andaman & Nicobar Islands',
    'Lakshadweep'
  ],
  remoteZoneSurcharge: 0,
  dispatchWindowHours: 24
};

export async function getShippingSettings() {
  const cached = getCached('settings:shipping');
  if (cached) return cached;

  const doc = await Setting.findOne({ key: 'shipping' }).lean();
  const merged = { ...DEFAULT_SHIPPING_RULES, ...(doc?.value || {}) };
  return setCached(
    'settings:shipping',
    {
      ...merged,
      freeShippingThreshold: Math.max(0, Number(merged.freeShippingThreshold ?? 0)),
      standardCharge: Math.max(0, Number(merged.standardCharge ?? 100)),
      weightSurchargePer500g: Math.max(0, Number(merged.weightSurchargePer500g ?? 0)),
      remoteZoneSurcharge: Math.max(0, Number(merged.remoteZoneSurcharge ?? 0))
    },
    60000
  );
}

export async function calculateShippingCharge({ subtotal, totalWeightGrams = 300, state = '', pincode = '' }) {
  const rules = await getShippingSettings();
  if (subtotal <= 0) return 0;

  if (rules.freeShippingThreshold > 0 && subtotal >= rules.freeShippingThreshold) {
    return 0;
  }

  let charge = rules.standardCharge;
  if (totalWeightGrams > 500 && rules.weightSurchargePer500g > 0) {
    const extraUnits = Math.ceil((totalWeightGrams - 500) / 500);
    charge += extraUnits * rules.weightSurchargePer500g;
  }

  const normalizedState = String(state || '').trim().toLowerCase();
  const isRemote = (rules.remoteStates || []).some((s) => s.toLowerCase() === normalizedState);
  if ((isRemote || /^79|^78|^19|^744/.test(String(pincode))) && rules.remoteZoneSurcharge > 0) {
    charge += rules.remoteZoneSurcharge;
  }

  return Number(charge.toFixed(2));
}
