'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Copy, RefreshCw, Search, Truck, Warehouse } from 'lucide-react';
import { adminFetch } from '@/lib/adminApi';
import { formatINR } from '@/lib/format';
import { getIndianPincodeError, sanitizeDigits } from '@/lib/validation';
import { useStore } from '@/context/StoreContext';

export default function AdminShippingSettingsPage() {
  const { showToast } = useStore();
  const [health, setHealth] = useState<any>(null);
  const [shipmozoStatus, setShipmozoStatus] = useState<{
    provider?: string;
    configured?: boolean;
    verified?: boolean;
    message?: string;
    warehouses?: any[];
    defaultWarehouseId?: string;
    pickupPincode?: string;
  } | null>(null);
  const [checkingPartner, setCheckingPartner] = useState(false);

  const [rules, setRules] = useState({
    freeShippingThreshold: 0,
    standardCharge: 100,
    weightSurchargePer500g: 0,
    remoteZoneSurcharge: 0,
    dispatchWindowHours: 24,
    autoAssignLowestCost: true,
    courierAllocationMode: 'lowest_cost',
    ilogisticsWarehouseId: '',
    ilogisticsReturnAddressId: '',
    shipmozoWarehouseId: '',
    pickupPincode: '395006',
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
    ]
  });
  const [testPin, setTestPin] = useState('400001');
  const [testWeight, setTestWeight] = useState(400);
  const [testSubtotal, setTestSubtotal] = useState(699);
  const [testResult, setTestResult] = useState<any>(null);

  const refreshShipmozo = async () => {
    try {
      setCheckingPartner(true);
      const res = await adminFetch<{ data: any }>('/shipments/partner/status');
      setShipmozoStatus(res.data || null);
    } catch {
      // ignore if unreachable
    } finally {
      setCheckingPartner(false);
    }
  };

  useEffect(() => {
    Promise.all([
      adminFetch<{ integrations: any }>('/health'),
      adminFetch<{ data: any }>('/ops/settings/shipping'),
      adminFetch<{ data: any }>('/shipments/partner/status').catch(() => ({ data: null }))
    ])
      .then(([h, s, sm]) => {
        setHealth(h.integrations);
        if (s.data && Object.keys(s.data).length) setRules((prev) => ({ ...prev, ...s.data }));
        if (sm?.data) setShipmozoStatus(sm.data);
      })
      .catch(() => {});
  }, []);

  const saveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminFetch('/ops/settings/shipping', { method: 'PUT', body: JSON.stringify(rules) });
      showToast('Shipping, warehouse & pricing rules saved');
      refreshShipmozo();
    } catch (err: any) {
      showToast(err.message || 'Save failed', 'error');
    }
  };

  const runTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const pinErr = getIndianPincodeError(testPin, true);
    if (pinErr) {
      showToast(pinErr, 'error');
      return;
    }
    try {
      const res = await adminFetch<{ data: any }>(
        `/shipments/estimate?pincode=${encodeURIComponent(testPin.trim())}&weightGrams=${testWeight}&subtotal=${testSubtotal}`
      );
      setTestResult(res.data);
    } catch (err: any) {
      showToast(err.message || 'Estimate failed', 'error');
    }
  };

  const activeProvider = shipmozoStatus?.provider || 'ilogistics';
  const isIlogistics = activeProvider === 'ilogistics';
  const partnerName = isIlogistics
    ? 'iLogistics (iThink Logistics)'
    : activeProvider === 'shipmozo'
    ? 'Shipmozo'
    : 'Shiprocket';
  const isPartnerConfigured = isIlogistics
    ? Boolean(health?.ilogisticsConfigured)
    : Boolean(health?.shipmozoConfigured);

  const copyWebhook = async () => {
    const backendOrigin =
      process.env.NEXT_PUBLIC_API_URL?.replace(/\/api\/v1\/?$/, '') ||
      window.location.origin.replace(':3000', ':5001');
    const url = `${backendOrigin}/api/v1/webhooks/${activeProvider}`;
    await navigator.clipboard.writeText(url);
    showToast(`${partnerName} webhook URL copied`, 'info');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-[#9E7E49] font-semibold">Delivery Partner</p>
          <h1 className="font-display text-3xl font-semibold">{partnerName} &amp; Shipping Rules</h1>
        </div>
        {health && (
          <span
            className={`px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 ${
              isPartnerConfigured
                ? shipmozoStatus?.verified
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-900'
                : 'bg-red-100 text-red-800'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            {!isPartnerConfigured
              ? `${partnerName} API Keys Missing`
              : shipmozoStatus?.verified
              ? `${isIlogistics ? 'iLogistics' : partnerName} Connected & Active`
              : `${isIlogistics ? 'iLogistics' : partnerName} Keys Set • ${shipmozoStatus?.message || 'Checking verification'}`}
          </span>
        )}
      </div>

      {/* Live Logistics Account & Warehouses Card */}
      <div className="bg-white border border-[#E9DFD0] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
        <div className="space-y-1">
          <p className="font-semibold text-sm flex items-center gap-2 text-[#111111]">
            <Warehouse className="w-4 h-4 text-[#C5A46D]" /> {partnerName} Account &amp; Warehouse Status
          </p>
          <p className="text-[#6F675C]">
            API Status:{' '}
            <strong className={shipmozoStatus?.verified ? 'text-emerald-700' : 'text-amber-700'}>
              {shipmozoStatus?.message || 'Ready'}
            </strong>
            {shipmozoStatus?.warehouses?.length ? ` • ${shipmozoStatus.warehouses.length} Warehouse(s) verified` : ''}
          </p>
          {(!shipmozoStatus?.verified || (isIlogistics && !rules.ilogisticsWarehouseId)) && shipmozoStatus?.configured && (
            <p className="text-[11px] text-amber-800">
              {isIlogistics
                ? 'Paste your Pickup Address / Warehouse ID from your iThink Logistics dashboard below so AWB booking, labels, and manifests run automatically.'
                : 'Complete KYC & Pickup Warehouse approval inside your Shipmozo dashboard so AWB booking and labels go live automatically.'}
            </p>
          )}
          {Array.isArray(shipmozoStatus?.warehouses) && shipmozoStatus.warehouses.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1.5">
              {shipmozoStatus.warehouses.map((w: any, i: number) => {
                const wId = String(w.warehouse_id || w.id || '');
                const wName = w.warehouse_name || w.company_name || w.name || `Warehouse ${i + 1}`;
                const wPin = w.pincode || w.pin_code || '';
                const currentId = isIlogistics ? rules.ilogisticsWarehouseId : rules.shipmozoWarehouseId;
                return (
                  <button
                    key={wId || i}
                    type="button"
                    onClick={() =>
                      setRules((prev) => ({
                        ...prev,
                        ...(isIlogistics
                          ? {
                              ilogisticsWarehouseId: wId,
                              ilogisticsReturnAddressId: prev.ilogisticsReturnAddressId || wId
                            }
                          : { shipmozoWarehouseId: wId }),
                        ...(wPin ? { pickupPincode: String(wPin) } : {})
                      }))
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border cursor-pointer ${
                      currentId === wId
                        ? 'bg-[#171717] text-[#C5A46D] border-[#171717] font-semibold'
                        : 'bg-[#FAF9F6] border-[#E9DFD0] hover:border-[#C5A46D]'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    {wName} {wId ? `(${wId})` : ''} {wPin ? `• ${wPin}` : ''}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={refreshShipmozo}
          disabled={checkingPartner}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#171717] text-white font-semibold hover:bg-[#C5A46D] hover:text-[#111111] transition-colors shrink-0 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checkingPartner ? 'animate-spin' : ''}`} />
          Verify &amp; Sync Partner
        </button>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <form onSubmit={saveRules} className="bg-white border border-[#E9DFD0] rounded-2xl p-6 space-y-4 text-xs">
          <h2 className="font-display text-2xl font-semibold">Partner &amp; Shipping Pricing Rules</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {isIlogistics ? (
              <>
                <div>
                  <label className="block font-semibold mb-1">iLogistics Pickup Warehouse ID</label>
                  <input
                    placeholder="e.g. 12345 (from iThink Logistics → Pickup Address)"
                    value={rules.ilogisticsWarehouseId || ''}
                    onChange={(e) => setRules({ ...rules, ilogisticsWarehouseId: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Return Address ID (optional)</label>
                  <input
                    placeholder="Defaults to Pickup Warehouse ID"
                    value={rules.ilogisticsReturnAddressId || ''}
                    onChange={(e) => setRules({ ...rules, ilogisticsReturnAddressId: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg"
                  />
                </div>
              </>
            ) : (
              <div>
                <label className="block font-semibold mb-1">Shipmozo Warehouse ID</label>
                <input
                  placeholder="Auto-filled or paste Warehouse ID"
                  value={rules.shipmozoWarehouseId || ''}
                  onChange={(e) => setRules({ ...rules, shipmozoWarehouseId: e.target.value })}
                  className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg"
                />
              </div>
            )}
            <div>
              <label className="block font-semibold mb-1">Pickup Origin Pincode</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="395006"
                value={rules.pickupPincode || ''}
                onChange={(e) => setRules({ ...rules, pickupPincode: sanitizeDigits(e.target.value, 6) })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Standard Parcel Shipping Charge (₹)</label>
              <input
                type="number"
                min={0}
                value={rules.standardCharge}
                onChange={(e) => setRules({ ...rules, standardCharge: Math.max(0, Number(e.target.value)) })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg"
              />
              <p className="text-[11px] text-[#777777] mt-1">Shown live on Cart, Checkout &amp; Shipping Policy.</p>
            </div>
            <div>
              <label className="block font-semibold mb-1">Free Shipping Threshold (₹)</label>
              <input
                type="number"
                min={0}
                value={rules.freeShippingThreshold}
                onChange={(e) => setRules({ ...rules, freeShippingThreshold: Math.max(0, Number(e.target.value)) })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg"
              />
              <p className="text-[11px] text-[#777777] mt-1">Set to 0 to charge parcel shipping on every order.</p>
            </div>
            <div>
              <label className="block font-semibold mb-1">Weight Surcharge per extra 500g (₹)</label>
              <input
                type="number"
                min={0}
                value={rules.weightSurchargePer500g}
                onChange={(e) => setRules({ ...rules, weightSurchargePer500g: Math.max(0, Number(e.target.value)) })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Remote Zone Surcharge (₹)</label>
              <input
                type="number"
                min={0}
                value={rules.remoteZoneSurcharge}
                onChange={(e) => setRules({ ...rules, remoteZoneSurcharge: Math.max(0, Number(e.target.value)) })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg"
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0] space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-[#111111]">Automatic Courier Partner Selection</p>
                <p className="text-[11px] text-[#6F675C] mt-0.5">
                  Automatically pick the lowest shipping rate partner whenever booking an AWB without manual override.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 shrink-0 cursor-pointer font-semibold text-[#111111]">
                <input
                  type="checkbox"
                  checked={rules.autoAssignLowestCost !== false && rules.courierAllocationMode !== 'manual'}
                  onChange={(e) =>
                    setRules((prev) => ({
                      ...prev,
                      autoAssignLowestCost: e.target.checked,
                      courierAllocationMode: e.target.checked
                        ? prev.courierAllocationMode === 'manual'
                          ? 'lowest_cost'
                          : prev.courierAllocationMode || 'lowest_cost'
                        : 'manual'
                    }))
                  }
                  className="w-4 h-4 accent-[#171717] rounded cursor-pointer"
                />
                <span>{rules.autoAssignLowestCost !== false && rules.courierAllocationMode !== 'manual' ? 'Enabled' : 'Off'}</span>
              </label>
            </div>

            <div>
              <label className="block font-semibold mb-1">Courier Allocation Rule</label>
              <select
                value={rules.autoAssignLowestCost === false ? 'manual' : rules.courierAllocationMode || 'lowest_cost'}
                onChange={(e) => {
                  const nextMode = e.target.value;
                  setRules((prev) => ({
                    ...prev,
                    courierAllocationMode: nextMode,
                    autoAssignLowestCost: nextMode !== 'manual'
                  }));
                }}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white"
              >
                <option value="lowest_cost">Lowest Cost Partner Automatically (Recommended)</option>
                <option value="surface_lowest_cost">Lowest Cost Surface Partner Preferred (For Perfumes)</option>
                <option value="fastest">Fastest Delivery ETA First</option>
                <option value="manual">Partner Default / Manual Only</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Remote States / Zones (comma-separated)</label>
            <textarea
              rows={2}
              value={(rules.remoteStates || []).join(', ')}
              onChange={(e) =>
                setRules({
                  ...rules,
                  remoteStates: e.target.value.split(',').map((s) => s.trim()).filter(Boolean)
                })
              }
              className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg"
            />
          </div>
          <button type="submit" className="px-6 py-2.5 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold cursor-pointer hover:bg-[#C5A46D] hover:text-[#171717] transition-colors">
            Save Partner &amp; Shipping Settings
          </button>
        </form>

        <div className="space-y-6">
          {/* Pincode & Courier Simulator */}
          <div className="bg-white border border-[#E9DFD0] rounded-2xl p-6 space-y-4 text-xs">
            <h2 className="font-display text-2xl font-semibold">Live Pincode &amp; Courier Tester</h2>
            <form onSubmit={runTest} className="grid grid-cols-3 gap-2">
              <input
                required
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="Pincode"
                value={testPin}
                onChange={(e) => setTestPin(sanitizeDigits(e.target.value, 6))}
                className="px-3 py-2 border border-[#E9DFD0] rounded-lg"
              />
              <input type="number" placeholder="Weight (g)" value={testWeight} onChange={(e) => setTestWeight(Number(e.target.value))} className="px-3 py-2 border border-[#E9DFD0] rounded-lg" />
              <input type="number" placeholder="Order ₹" value={testSubtotal} onChange={(e) => setTestSubtotal(Number(e.target.value))} className="px-3 py-2 border border-[#E9DFD0] rounded-lg" />
              <button type="submit" className="col-span-3 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold cursor-pointer">
                <Search className="w-3.5 h-3.5" /> Check Shipping &amp; Couriers
              </button>
            </form>
            {testResult && (
              <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0] space-y-2">
                <p>Calculated Shipping: <strong>{formatINR(testResult.shippingCharge)}</strong></p>
                <p>Dispatch: {testResult.estimatedDispatch} • ETA: {testResult.estimatedDelivery}</p>
                <p>
                  Partner: <strong>{String(testResult.shippingProvider || activeProvider).toUpperCase()}</strong> • Live Couriers:{' '}
                  {testResult.couriers?.length || 0}
                </p>
                {testResult.recommendedCourier && (
                  <p className="text-[11px] text-emerald-800 font-semibold">
                    Auto-Assigned Partner: {testResult.recommendedCourier.courierName}{' '}
                    {testResult.recommendedCourier.rate ? `(${formatINR(testResult.recommendedCourier.rate)})` : ''}
                  </p>
                )}
                {Array.isArray(testResult.couriers) && testResult.couriers.length > 0 && (
                  <div className="pt-1 grid gap-1.5 border-t border-[#E9DFD0]">
                    {testResult.couriers.slice(0, 6).map((c: any, idx: number) => {
                      const isRec =
                        testResult.recommendedCourier &&
                        String(testResult.recommendedCourier.courierCompanyId) === String(c.courierCompanyId);
                      return (
                        <div key={String(c.courierCompanyId || idx)} className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-[#111111] flex items-center gap-1.5">
                            {c.courierName}
                            {isRec && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-semibold">
                                Auto Lowest
                              </span>
                            )}
                          </span>
                          <span className="text-[#6F675C]">
                            {c.rate ? formatINR(c.rate) : 'Quote'} {c.estimatedDays ? `• ${c.estimatedDays}d` : ''}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="bg-[#171717] text-[#FAF9F6] rounded-2xl p-6 space-y-3 text-xs border border-[#C5A46D]/40">
            <h3 className="font-display text-xl font-semibold text-[#C5A46D]">{isIlogistics ? 'iLogistics' : partnerName} Webhook Endpoint</h3>
            <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#111111] border border-[#332E27]">
              <code className="text-[11px] text-[#E9DFD0] truncate">/api/v1/webhooks/{activeProvider}</code>
              <button type="button" onClick={copyWebhook} className="inline-flex items-center gap-1 px-3 py-1 rounded bg-[#C5A46D] text-[#171717] font-semibold shrink-0 cursor-pointer">
                <Copy className="w-3 h-3" /> Copy
              </button>
            </div>
            <p className="text-[#CEC7BC]">
              Add this webhook URL inside your {partnerName} panel to automatically sync AWB scans, update customer order timelines, and send WhatsApp &amp; email notifications.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
