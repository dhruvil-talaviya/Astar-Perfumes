'use client';

import React, { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/adminApi';
import { formatINR, formatISTDate } from '@/lib/format';
import { useStore } from '@/context/StoreContext';
import { LuxurySelect } from '@/components/ui/LuxurySelect';
import { AdminPagination } from '@/components/admin/AdminPagination';

export default function AdminInventoryPage() {
  const { showToast } = useStore();
  const [allVariants, setAllVariants] = useState<any[]>([]);
  const [stockItems, setStockItems] = useState<any[]>([]);
  const [stockFilter, setStockFilter] = useState<'all' | 'lowStock' | 'outOfStock'>('all');
  const [invPage, setInvPage] = useState(1);
  const [invLimit, setInvLimit] = useState(10);
  const [invTotal, setInvTotal] = useState(0);
  const [invTotalPages, setInvTotalPages] = useState(1);

  const [valuation, setValuation] = useState<any>(null);

  const [movements, setMovements] = useState<any[]>([]);
  const [movPage, setMovPage] = useState(1);
  const [movLimit, setMovLimit] = useState(10);
  const [movTotal, setMovTotal] = useState(0);
  const [movTotalPages, setMovTotalPages] = useState(1);

  const [adj, setAdj] = useState({ variantId: '', quantityDelta: 5, movementType: 'adjustment_in', reason: '' });

  const loadBase = async () => {
    const [allRes, valRes] = await Promise.all([
      adminFetch<{ data: any[] }>('/inventory'),
      adminFetch<{ data: any }>('/inventory/valuation')
    ]);
    setAllVariants(allRes.data || []);
    setValuation(valRes.data);
    if (allRes.data?.[0]?.variant?._id && !adj.variantId) {
      setAdj((p) => ({ ...p, variantId: allRes.data[0].variant._id }));
    }
  };

  const loadStockPage = async () => {
    const q = new URLSearchParams({ page: String(invPage), limit: String(invLimit) });
    if (stockFilter === 'lowStock') q.set('lowStock', 'true');
    if (stockFilter === 'outOfStock') q.set('outOfStock', 'true');
    const res = await adminFetch<{ data: { items: any[]; pagination?: { total: number; totalPages: number } } }>(
      `/inventory?${q.toString()}`
    );
    setStockItems(res.data?.items || []);
    setInvTotal(res.data?.pagination?.total ?? (res.data?.items?.length || 0));
    setInvTotalPages(res.data?.pagination?.totalPages ?? 1);
  };

  const loadMovementsPage = async () => {
    const q = new URLSearchParams({ page: String(movPage), limit: String(movLimit) });
    const res = await adminFetch<{ data: { items: any[]; pagination?: { total: number; totalPages: number } } }>(
      `/inventory/movements?${q.toString()}`
    );
    setMovements(res.data?.items || []);
    setMovTotal(res.data?.pagination?.total ?? (res.data?.items?.length || 0));
    setMovTotalPages(res.data?.pagination?.totalPages ?? 1);
  };

  useEffect(() => {
    loadBase().catch(() => {});
  }, []);

  useEffect(() => {
    loadStockPage().catch(() => {});
  }, [invPage, invLimit, stockFilter]);

  useEffect(() => {
    loadMovementsPage().catch(() => {});
  }, [movPage, movLimit]);

  const submitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminFetch('/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify(adj)
      });
      showToast('Inventory adjusted & movement logged');
      setAdj((p) => ({ ...p, reason: '' }));
      await Promise.all([loadBase(), loadStockPage(), loadMovementsPage()]);
    } catch (err: any) {
      showToast(err.message || 'Adjustment failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-semibold">Inventory & Stock Movements</h1>

      {valuation && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4"><p className="text-[#6F675C]">Total Units</p><p className="text-xl font-bold mt-1">{valuation.totalUnits}</p></div>
          <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4"><p className="text-[#6F675C]">Cost Valuation</p><p className="text-xl font-bold mt-1">{formatINR(valuation.totalCostValue)}</p></div>
          <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4"><p className="text-[#6F675C]">Retail Valuation</p><p className="text-xl font-bold mt-1">{formatINR(valuation.totalRetailValue)}</p></div>
          <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4"><p className="text-[#6F675C]">Potential Gross Margin</p><p className="text-xl font-bold text-emerald-700 mt-1">{formatINR(valuation.potentialGrossMargin)}</p></div>
        </div>
      )}

      <form onSubmit={submitAdjustment} className="bg-white border border-[#E9DFD0] rounded-2xl p-5 grid sm:grid-cols-5 gap-3 text-xs">
        <LuxurySelect
          value={adj.variantId}
          onChange={(val) => setAdj({ ...adj, variantId: val })}
          className="sm:col-span-2 w-full"
          options={allVariants.map((i) => ({
            value: i.variant?._id || '',
            label: `${i.product?.name} (${i.variant?.sizeLabel}) — Stock: ${i.quantityOnHand}`
          }))}
        />
        <LuxurySelect
          value={adj.movementType}
          onChange={(val) => setAdj({ ...adj, movementType: val })}
          className="w-full"
          options={[
            { value: 'adjustment_in', label: 'Adjustment In (+)' },
            { value: 'adjustment_out', label: 'Adjustment Out (-)' },
            { value: 'damaged_out', label: 'Damaged Out (-)' },
            { value: 'replacement_out', label: 'Replacement Out (-)' }
          ]}
        />
        <input type="number" required placeholder="Qty Delta (+/-)" value={adj.quantityDelta} onChange={(e) => setAdj({ ...adj, quantityDelta: Number(e.target.value) })} className="px-3 py-2 border border-[#E9DFD0] rounded-lg" />
        <input required placeholder="Reason (mandatory)" value={adj.reason} onChange={(e) => setAdj({ ...adj, reason: e.target.value })} className="px-3 py-2 border border-[#E9DFD0] rounded-lg" />
        <button type="submit" className="px-4 py-2 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold cursor-pointer sm:col-span-5 sm:w-fit">
          Record Movement
        </button>
      </form>

      {/* Current Stock Overview */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-semibold">Current Stock by Variant</h2>
          <LuxurySelect
            value={stockFilter}
            onChange={(val) => {
              setStockFilter(val as 'all' | 'lowStock' | 'outOfStock');
              setInvPage(1);
            }}
            align="right"
            className="min-w-[165px]"
            options={[
              { value: 'all', label: 'All Variants' },
              { value: 'lowStock', label: 'Low Stock Alerts' },
              { value: 'outOfStock', label: 'Out of Stock' }
            ]}
          />
        </div>
        <div className="bg-white border border-[#E9DFD0] rounded-2xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9F6] border-b border-[#E9DFD0] uppercase text-[11px] text-[#6F675C]">
              <tr><th className="p-3">Perfume / Size</th><th className="p-3">SKU</th><th className="p-3">On Hand</th><th className="p-3">Threshold</th><th className="p-3">Cost / Retail</th></tr>
            </thead>
            <tbody>
              {stockItems.map((item) => (
                <tr key={item._id} className="border-b border-[#F2ECE1]">
                  <td className="p-3 font-medium">{item.product?.name} ({item.variant?.sizeLabel})</td>
                  <td className="p-3 font-mono">{item.variant?.sku}</td>
                  <td className={`p-3 font-bold ${item.quantityOnHand === 0 ? 'text-red-600' : item.quantityOnHand <= item.lowStockThreshold ? 'text-amber-700' : 'text-emerald-700'}`}>
                    {item.quantityOnHand}
                  </td>
                  <td className="p-3">{item.lowStockThreshold}</td>
                  <td className="p-3">{formatINR(item.variant?.purchasePrice)} / {formatINR(item.variant?.sellingPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <AdminPagination
          page={invPage}
          totalPages={invTotalPages}
          totalItems={invTotal}
          limit={invLimit}
          onPageChange={setInvPage}
          onLimitChange={(next) => {
            setInvLimit(next);
            setInvPage(1);
          }}
          itemLabel="inventory SKUs"
        />
      </div>

      {/* Stock Movement Audit History */}
      <div className="space-y-3">
        <h2 className="font-display text-2xl font-semibold">Stock Movement History</h2>
        <div className="bg-white border border-[#E9DFD0] rounded-2xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9F6] border-b border-[#E9DFD0] uppercase text-[11px] text-[#6F675C]">
              <tr><th className="p-3">Date</th><th className="p-3">Perfume / Size</th><th className="p-3">Type</th><th className="p-3">Qty</th><th className="p-3">Stock</th><th className="p-3">Reason</th></tr>
            </thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m._id} className="border-b border-[#F2ECE1]">
                  <td className="p-3">{formatISTDate(m.createdAt)}</td>
                  <td className="p-3 font-medium">{m.product?.name} ({m.variant?.sizeLabel})</td>
                  <td className="p-3 font-mono">{m.movementType}</td>
                  <td className={`p-3 font-bold ${m.quantity > 0 ? 'text-emerald-700' : 'text-red-600'}`}>{m.quantity > 0 ? `+${m.quantity}` : m.quantity}</td>
                  <td className="p-3">{m.previousStock} → {m.newStock}</td>
                  <td className="p-3 text-[#6F675C]">{m.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <AdminPagination
          page={movPage}
          totalPages={movTotalPages}
          totalItems={movTotal}
          limit={movLimit}
          onPageChange={setMovPage}
          onLimitChange={(next) => {
            setMovLimit(next);
            setMovPage(1);
          }}
          itemLabel="movements"
        />
      </div>
    </div>
  );
}
