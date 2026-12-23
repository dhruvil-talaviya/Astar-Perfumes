'use client';

import React, { useEffect, useState } from 'react';
import { Copy, Search, Truck } from 'lucide-react';
import { adminFetch } from '@/lib/adminApi';
import { formatINR } from '@/lib/format';
import { getIndianPincodeError, sanitizeDigits } from '@/lib/validation';
import { useStore } from '@/context/StoreContext';

export default function AdminShippingSettingsPage() {
  const { showToast } = useStore();
  const [health, setHealth] = useState<any>(null);
  const [rules, setRules] = useState({
    freeShippingThreshold: 0,
    standardCharge: 100,
    weightSurchargePer500g: 0,
    remoteZoneSurcharge: 0,
    dispatchWindowHours: 24,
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

  useEffect(() => {
    Promise.all([
      adminFetch<{ integrations: any }>('/health'),
      adminFetch<{ data: any }>('/ops/settings/shipping')
    ])
      .then(([h, s]) => {
        setHealth(h.integrations);
        if (s.data && Object.keys(s.data).length) setRules((prev) => ({ ...prev, ...s.data }));
      })
      .catch(() => {});
  }, []);

  const saveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminFetch('/ops/settings/shipping', { method: 'PUT', body: JSON.stringify(rules) });
      showToast('Shipping & zone pricing rules saved');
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

  const copyWebhook = async () => {
    const url = `${window.location.origin.replace(':3000', ':5001')}/api/v1/webhooks/shiprocket`;
    await navigator.clipboard.writeText(url);
    showToast('Shiprocket webhook URL copied', 'info');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-[#9E7E49] font-semibold">Logistics Engine</p>
          <h1 className="font-display text-3xl font-semibold">Shipping Rules & Shiprocket Integration</h1>
        </div>
        {health && (
          <span
            className={`px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 ${
              health.shiprocketConfigured ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            {health.shiprocketConfigured ? 'Shiprocket API Connected' : 'Shiprocket Env Credentials Missing'}
          </span>
        )}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <form onSubmit={saveRules} className="bg-white border border-[#E9DFD0] rounded-2xl p-6 space-y-4 text-xs">
          <h2 className="font-display text-2xl font-semibold">Shipping Pricing Rules</h2>
          <div className="grid sm:grid-cols-2 gap-3">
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
            Save Shipping Rules
          </button>
        </form>

        <div className="space-y-6">
          {/* Pincode & Courier Simulator */}
          <div className="bg-white border border-[#E9DFD0] rounded-2xl p-6 space-y-4 text-xs">
            <h2 className="font-display text-2xl font-semibold">Live Pincode & Courier Tester</h2>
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
              <button type="submit" className="col-span-3 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold">
                <Search className="w-3.5 h-3.5" /> Check Shipping & Couriers
              </button>
            </form>
            {testResult && (
              <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0] space-y-1">
                <p>Calculated Shipping: <strong>{formatINR(testResult.shippingCharge)}</strong></p>
                <p>Dispatch: {testResult.estimatedDispatch} • ETA: {testResult.estimatedDelivery}</p>
                <p>Shiprocket Live Couriers: {testResult.couriers?.length || 0}</p>
              </div>
            )}
          </div>

          <div className="bg-[#171717] text-[#FAF9F6] rounded-2xl p-6 space-y-3 text-xs border border-[#C5A46D]/40">
            <h3 className="font-display text-xl font-semibold text-[#C5A46D]">Shiprocket Webhook Endpoint</h3>
            <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#111111] border border-[#332E27]">
              <code className="text-[11px] text-[#E9DFD0] truncate">/api/v1/webhooks/shiprocket</code>
              <button type="button" onClick={copyWebhook} className="inline-flex items-center gap-1 px-3 py-1 rounded bg-[#C5A46D] text-[#171717] font-semibold shrink-0">
                <Copy className="w-3 h-3" /> Copy
              </button>
            </div>
            <p className="text-[#CEC7BC]">
              Automatically synchronizes AWB transit scans, updates customer order statuses, and dispatches WhatsApp delivery notifications.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
