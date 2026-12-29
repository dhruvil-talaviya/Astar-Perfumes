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
  dispatchWindowHours: 24,
  autoAssignLowestCost: true,
  courierAllocationMode: 'lowest_cost'
};

const VALID_ALLOCATION_MODES = new Set(['lowest_cost', 'surface_lowest_cost', 'fastest', 'manual']);

export async function getShippingSettings() {
  const cached = getCached('settings:shipping');
  if (cached) return cached;

  const doc = await Setting.findOne({ key: 'shipping' }).lean();
  const merged = { ...DEFAULT_SHIPPING_RULES, ...(doc?.value || {}) };
  const rawMode = String(merged.courierAllocationMode || '').trim();
  const courierAllocationMode = VALID_ALLOCATION_MODES.has(rawMode) ? rawMode : 'lowest_cost';
  const autoAssignLowestCost =
    merged.autoAssignLowestCost === false || courierAllocationMode === 'manual' ? false : true;

  return setCached(
    'settings:shipping',
    {
      ...merged,
      freeShippingThreshold: Math.max(0, Number(merged.freeShippingThreshold ?? 0)),
      standardCharge: Math.max(0, Number(merged.standardCharge ?? 100)),
      weightSurchargePer500g: Math.max(0, Number(merged.weightSurchargePer500g ?? 0)),
      remoteZoneSurcharge: Math.max(0, Number(merged.remoteZoneSurcharge ?? 0)),
      autoAssignLowestCost,
      courierAllocationMode: autoAssignLowestCost ? courierAllocationMode : 'manual'
    },
    60000
  );
}

function parseEtaDays(etd) {
  const m = String(etd || '').match(/\d+/);
  return m ? Number(m[0]) : 99;
}

export function sortCouriersByRules(couriers = [], rules = {}) {
  const list = Array.isArray(couriers) ? [...couriers] : [];
  if (list.length <= 1) return list;

  const mode =
    rules.autoAssignLowestCost === false || rules.courierAllocationMode === 'manual'
      ? 'manual'
      : String(rules.courierAllocationMode || 'lowest_cost');

  return list.sort((a, b) => {
    if (mode === 'surface_lowest_cost') {
      const aSurf = a.isSurface ? 0 : 1;
      const bSurf = b.isSurface ? 0 : 1;
      if (aSurf !== bSurf) return aSurf - bSurf;
    }
    if (mode === 'fastest') {
      const etaDiff = parseEtaDays(a.etd || a.estimatedDays) - parseEtaDays(b.etd || b.estimatedDays);
      if (etaDiff !== 0) return etaDiff;
    }
    const aRate = Number(a.rate) > 0 ? Number(a.rate) : Number.MAX_SAFE_INTEGER;
    const bRate = Number(b.rate) > 0 ? Number(b.rate) : Number.MAX_SAFE_INTEGER;
    if (aRate !== bRate) return aRate - bRate;
    return parseEtaDays(a.etd || a.estimatedDays) - parseEtaDays(b.etd || b.estimatedDays);
  });
}

export function selectPreferredCourier(couriers = [], rules = {}, containsAlcoholPerfume = false) {
  if (!Array.isArray(couriers) || couriers.length === 0) return null;
  if (rules.autoAssignLowestCost === false || rules.courierAllocationMode === 'manual') {
    return null;
  }

  const usable = couriers.filter((c) => c && (c.courierCompanyId || c.courierName));
  if (!usable.length) return null;

  const mode = String(rules.courierAllocationMode || 'lowest_cost');
  const priced = usable.filter((c) => Number(c.rate) > 0);
  const pool = priced.length ? priced : usable;

  if (mode === 'surface_lowest_cost' && containsAlcoholPerfume) {
    const surfacePool = pool.filter((c) => c.isSurface);
    if (surfacePool.length) {
      return sortCouriersByRules(surfacePool, { ...rules, courierAllocationMode: 'lowest_cost' })[0];
    }
  }

  return sortCouriersByRules(pool, rules)[0];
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
