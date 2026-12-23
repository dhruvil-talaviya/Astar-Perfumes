'use client';

import React, { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/adminApi';
import { useStore } from '@/context/StoreContext';
import { LuxurySelect } from '@/components/ui/LuxurySelect';
import { formatINR } from '@/lib/format';

export default function AdminTaxPage() {
  const { showToast } = useStore();
  const [saving, setSaving] = useState(false);
  const [tax, setTax] = useState<any>({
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
  });

  useEffect(() => {
    adminFetch<{ data: any }>('/ops/tax-settings')
      .then((r) => {
        if (r.data) {
          setTax((prev: any) => ({ ...prev, ...r.data, gstEnabled: r.data.gstEnabled !== false }));
        }
      })
      .catch(() => {});
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await adminFetch<{ data: any }>('/ops/tax-settings', {
        method: 'PUT',
        body: JSON.stringify(tax)
      });
      if (res.data) setTax((prev: any) => ({ ...prev, ...res.data }));
      showToast(tax.gstEnabled ? `GST enabled (${tax.gstRate}%) and saved` : 'GST disabled — hidden on checkout & invoices');
    } catch (err: any) {
      showToast(err.message || 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Sample ₹1,000 order preview
  const sampleBase = 1000;
  const rate = tax.gstEnabled ? Math.min(28, Math.max(0, Number(tax.gstRate || 0))) : 0;
  const isInclusive = tax.isInclusive !== false;
  const sampleTax =
    tax.gstEnabled && rate > 0
      ? isInclusive
        ? Math.round(((sampleBase * rate) / (100 + rate)) * 100) / 100
        : Math.round(((sampleBase * rate) / 100) * 100) / 100
      : 0;
  const sampleTotal = tax.gstEnabled && rate > 0 && !isInclusive ? Math.round((sampleBase + sampleTax) * 100) / 100 : sampleBase;

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <p className="text-xs uppercase tracking-[0.25em] text-[#9E7E49] font-semibold">Compliance &amp; Tax Calculation</p>
        <h1 className="font-display text-3xl font-semibold">GST &amp; Tax Settings</h1>
        <p className="text-xs text-[#6F675C] mt-1">
          GST breakdown only appears in Shopping Bag, Checkout, Customer History, and Invoices when GST is enabled below.
        </p>
      </div>

      <form onSubmit={save} className="bg-white border border-[#E9DFD0] rounded-2xl p-5 sm:p-6 space-y-5 text-xs">
        {/* Enable/Disable Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0]">
          <div>
            <p className="font-semibold text-sm text-[#111111]">Enable GST on Storefront &amp; Invoices</p>
            <p className="text-[#6F675C] mt-0.5">
              Turn off if your store is not charging or displaying GST. Checkout, cart, and PDF invoices will hide GST rows automatically.
            </p>
          </div>
          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none shrink-0">
            <input
              type="checkbox"
              checked={Boolean(tax.gstEnabled)}
              onChange={(e) => setTax({ ...tax, gstEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#111111] cursor-pointer"
            />
            <span className={`px-3 py-1 rounded-full font-semibold ${tax.gstEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-700'}`}>
              {tax.gstEnabled ? 'GST Enabled' : 'GST Disabled'}
            </span>
          </label>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-semibold mb-1">Legal Business Name</label>
            <input
              value={tax.legalBusinessName || ''}
              onChange={(e) => setTax({ ...tax, legalBusinessName: e.target.value })}
              className="w-full px-3 py-2.5 border border-[#E9DFD0] rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">State of Origin (for CGST/SGST vs IGST)</label>
            <input
              value={tax.stateOfOrigin || 'Maharashtra'}
              onChange={(e) => setTax({ ...tax, stateOfOrigin: e.target.value })}
              className="w-full px-3 py-2.5 border border-[#E9DFD0] rounded-lg"
            />
          </div>
        </div>

        <div>
          <label className="block font-semibold mb-1">Registered Address</label>
          <input
            value={tax.businessAddress || ''}
            onChange={(e) => setTax({ ...tax, businessAddress: e.target.value })}
            className="w-full px-3 py-2.5 border border-[#E9DFD0] rounded-lg"
          />
        </div>

        {tax.gstEnabled && (
          <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-[#F2ECE1]">
            <div>
              <label className="block font-semibold mb-1">GSTIN</label>
              <input
                value={tax.gstin || ''}
                onChange={(e) => setTax({ ...tax, gstin: e.target.value.toUpperCase() })}
                placeholder="27ASTAR0000A1Z5"
                className="w-full px-3 py-2.5 border border-[#E9DFD0] rounded-lg uppercase font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">HSN Code (Perfumes)</label>
              <input
                value={tax.hsnCode || ''}
                onChange={(e) => setTax({ ...tax, hsnCode: e.target.value })}
                className="w-full px-3 py-2.5 border border-[#E9DFD0] rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">GST Rate (%)</label>
              <input
                type="number"
                min={0}
                max={28}
                step="0.01"
                value={tax.gstRate}
                onChange={(e) => {
                  const val = Math.min(28, Math.max(0, Number(e.target.value)));
                  const half = Math.round((val / 2) * 100) / 100;
                  setTax({
                    ...tax,
                    gstRate: val,
                    cgstRate: half,
                    sgstRate: Math.round((val - half) * 100) / 100,
                    igstRate: val
                  });
                }}
                className="w-full px-3 py-2.5 border border-[#E9DFD0] rounded-lg"
              />
              <p className="text-[11px] text-[#6F675C] mt-1">
                Intra-state: CGST {Math.round((rate / 2) * 100) / 100}% + SGST {Math.round((rate - Math.round((rate / 2) * 100) / 100) * 100) / 100}% • Inter-state: IGST {rate}%
              </p>
            </div>
            <div>
              <label className="block font-semibold mb-1">Pricing Mode</label>
              <LuxurySelect
                value={tax.isInclusive !== false ? 'inclusive' : 'exclusive'}
                onChange={(val) => setTax({ ...tax, isInclusive: val === 'inclusive' })}
                className="w-full"
                options={[
                  { value: 'inclusive', label: 'Inclusive in Selling Price' },
                  { value: 'exclusive', label: 'Exclusive (Added at Checkout)' }
                ]}
              />
            </div>
          </div>
        )}

        {/* Live Calculation Preview */}
        <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0] space-y-1.5">
          <p className="font-semibold text-[#111111]">Live Calculation Preview (₹1,000 order)</p>
          {tax.gstEnabled && rate > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[#4A443B]">
              <span>
                {isInclusive ? `Includes ${rate}% GST` : `Adds ${rate}% GST on top`}: <strong>{formatINR(sampleTax)}</strong>
              </span>
              <span>
                Customer Pays: <strong className="text-[#111111]">{formatINR(sampleTotal)}</strong>
              </span>
            </div>
          ) : (
            <p className="text-[#6F675C]">
              GST is disabled — customer pays <strong>{formatINR(sampleBase)}</strong> with zero tax rows shown anywhere.
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2.5 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold hover:bg-[#C5A46D] hover:text-[#171717] transition-colors cursor-pointer disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save GST Settings'}
        </button>
      </form>
    </div>
  );
}
