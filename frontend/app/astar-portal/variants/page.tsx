'use client';

import React, { useEffect, useState } from 'react';
import { Edit3, Plus, Search, Trash2, X } from 'lucide-react';
import { adminFetch } from '@/lib/adminApi';
import { formatINR } from '@/lib/format';
import { useStore } from '@/context/StoreContext';
import { LuxurySelect } from '@/components/ui/LuxurySelect';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { AdminPagination } from '@/components/admin/AdminPagination';

export default function AdminVariantsPage() {
  const { showToast } = useStore();
  const [variants, setVariants] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [profitSummary, setProfitSummary] = useState<any>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [form, setForm] = useState({
    productId: '',
    sizeLabel: '60ml',
    sizeMl: 60,
    sku: '',
    barcode: '',
    purchasePrice: 489,
    sellingPrice: 639,
    mrp: 703,
    stockQuantity: 20,
    weightGrams: 300
  });

  const [editingVar, setEditingVar] = useState<any>(null);
  const [editForm, setEditForm] = useState({
    sizeLabel: '',
    sizeMl: 100,
    sku: '',
    purchasePrice: 0,
    sellingPrice: 0,
    mrp: 0,
    weightGrams: 250,
    isActive: true
  });
  const [saving, setSaving] = useState(false);

  const load = async (targetPage = page, targetLimit = limit, targetSearch = appliedSearch) => {
    const q = new URLSearchParams({ page: String(targetPage), limit: String(targetLimit) });
    if (targetSearch) q.set('search', targetSearch);
    const [vRes, pRes] = await Promise.all([
      adminFetch<{ data: { items: any[]; pagination?: { total: number; totalPages: number }; profitSummary?: any } }>(
        `/variants?${q.toString()}`
      ),
      adminFetch<{ data: { items: any[] } }>('/products?includeInactive=true&limit=60')
    ]);
    setVariants(vRes.data?.items || []);
    setProfitSummary(vRes.data?.profitSummary || null);
    setTotal(vRes.data?.pagination?.total ?? (vRes.data?.items?.length || 0));
    setTotalPages(vRes.data?.pagination?.totalPages ?? 1);
    setProducts(pRes.data?.items || []);
    if (pRes.data?.items?.[0]?._id && !form.productId) {
      setForm((prev) => ({ ...prev, productId: pRes.data.items[0]._id }));
    }
  };

  useEffect(() => {
    load(page, limit, appliedSearch).catch(() => {});
  }, [page, limit, appliedSearch]);

  const createVariant = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminFetch(`/products/${form.productId}/variants`, {
        method: 'POST',
        body: JSON.stringify(form)
      });
      showToast('Size variant added');
      setShowAdd(false);
      load(page, limit, appliedSearch);
    } catch (err: any) {
      showToast(err.message || 'Could not add variant', 'error');
    }
  };

  const openEdit = (v: any) => {
    setEditingVar(v);
    setEditForm({
      sizeLabel: v.sizeLabel || '',
      sizeMl: Number(v.sizeMl || 100),
      sku: v.sku || '',
      purchasePrice: Number(v.purchasePrice || 0),
      sellingPrice: Number(v.sellingPrice || 0),
      mrp: Number(v.mrp || 0),
      weightGrams: Number(v.weightGrams || 250),
      isActive: Boolean(v.isActive)
    });
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVar) return;
    try {
      setSaving(true);
      await adminFetch(`/variants/${editingVar._id}`, {
        method: 'PATCH',
        body: JSON.stringify(editForm)
      });
      showToast(`Updated ${editForm.sku}`);
      setEditingVar(null);
      load(page, limit, appliedSearch);
    } catch (err: any) {
      showToast(err.message || 'Update failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (v: any) => {
    setDeleteTarget(v);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      const res = await adminFetch<{ message?: string }>(`/variants/${deleteTarget._id}`, { method: 'DELETE' });
      showToast(res.message || 'Variant deleted');
      setDeleteTarget(null);
      load(page, limit, appliedSearch);
    } catch (err: any) {
      showToast(err.message || 'Delete failed', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">Product Size Variants &amp; Pricing</h1>
          <p className="text-xs text-[#6F675C]">Configure separate SKU, purchase cost, selling price, MRP, and dimensions per bottle size.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setAppliedSearch(search.trim());
            }}
            className="flex items-center gap-1.5 flex-1 sm:flex-none"
          >
            <input
              placeholder="Search SKU or perfume..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full sm:w-44 px-3.5 py-2 border border-[#E9DFD0] rounded-full text-xs bg-white focus:outline-none focus:border-[#C6A46A]"
            />
            <button
              type="submit"
              aria-label="Search variants"
              className="p-2 rounded-full bg-[#171717] text-[#FAF9F6] cursor-pointer shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          </form>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#171717] text-[#FAF9F6] text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Variant
          </button>
        </div>
      </div>

      {profitSummary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4">
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#8B7D6B] font-semibold">Avg Gross Profit / Unit</p>
            <p className="font-display text-2xl font-semibold text-emerald-700 mt-1">
              {formatINR(profitSummary.avgGrossProfit)}
            </p>
            <p className="text-[11px] text-[#6F675C] mt-0.5">
              Avg Cost {formatINR(profitSummary.avgPurchasePrice)} • Avg Sell {formatINR(profitSummary.avgSellingPrice)}
            </p>
          </div>
          <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4">
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#8B7D6B] font-semibold">Avg Gross Margin</p>
            <p className="font-display text-2xl font-semibold text-[#171717] mt-1">
              {Number(profitSummary.avgGrossMarginPercent || 0).toFixed(1)}%
            </p>
            <p className="text-[11px] text-[#6F675C] mt-0.5">
              Formula: (Selling − Cost) / Selling
            </p>
          </div>
          <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4">
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#8B7D6B] font-semibold">Stock Profit Potential</p>
            <p className="font-display text-2xl font-semibold text-[#9E7E49] mt-1">
              {formatINR(profitSummary.totalPotentialGrossProfit)}
            </p>
            <p className="text-[11px] text-[#6F675C] mt-0.5">
              Cost Value {formatINR(profitSummary.totalInventoryCost)}
            </p>
          </div>
          <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4">
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#8B7D6B] font-semibold">Tracked Variants</p>
            <p className="font-display text-2xl font-semibold text-[#171717] mt-1">
              {profitSummary.activeVariants} / {profitSummary.totalVariants}
            </p>
            {profitSummary.highestMarginVariant && (
              <p className="text-[11px] text-[#6F675C] mt-0.5 truncate" title={profitSummary.highestMarginVariant.label}>
                Top Margin: {Number(profitSummary.highestMarginVariant.grossMarginPercent || 0).toFixed(1)}%
              </p>
            )}
          </div>
        </div>
      )}

      {showAdd && (
        <form onSubmit={createVariant} className="bg-white border border-[#E9DFD0] rounded-2xl p-5 grid sm:grid-cols-4 gap-3 text-xs">
          <LuxurySelect
            value={form.productId}
            onChange={(val) => setForm({ ...form, productId: val })}
            className="sm:col-span-2 w-full"
            options={products.map((p) => ({ value: p._id, label: p.name }))}
          />
          <input required placeholder="Size (e.g. 60ml)" value={form.sizeLabel} onChange={(e) => setForm({ ...form, sizeLabel: e.target.value, sizeMl: parseInt(e.target.value, 10) || form.sizeMl })} className="px-3 py-2 border border-[#E9DFD0] rounded-lg" />
          <input required placeholder="SKU" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="px-3 py-2 border border-[#E9DFD0] rounded-lg uppercase" />
          <input type="number" required placeholder="Purchase Cost ₹" value={form.purchasePrice} onChange={(e) => setForm({ ...form, purchasePrice: Number(e.target.value) })} className="px-3 py-2 border border-[#E9DFD0] rounded-lg" />
          <input
            type="number"
            required
            placeholder="Selling Price ₹"
            value={form.sellingPrice}
            onChange={(e) => {
              const nextSell = Number(e.target.value);
              setForm({ ...form, sellingPrice: nextSell, mrp: Math.round(nextSell * 1.1) });
            }}
            className="px-3 py-2 border border-[#E9DFD0] rounded-lg"
          />
          <input type="number" required placeholder="Actual Price (1.10×) ₹" value={form.mrp} onChange={(e) => setForm({ ...form, mrp: Number(e.target.value) })} className="px-3 py-2 border border-[#E9DFD0] rounded-lg" />
          <input type="number" required placeholder="Opening Stock" value={form.stockQuantity} onChange={(e) => setForm({ ...form, stockQuantity: Number(e.target.value) })} className="px-3 py-2 border border-[#E9DFD0] rounded-lg" />
          <div className="sm:col-span-3 flex flex-wrap items-center gap-4 text-[11px] bg-[#FAF9F6] border border-[#E9DFD0] rounded-lg px-3 py-2">
            <span>
              Gross Profit:{' '}
              <strong className={form.sellingPrice - form.purchasePrice >= 0 ? 'text-emerald-700' : 'text-red-700'}>
                {formatINR(form.sellingPrice - form.purchasePrice)}
              </strong>
            </span>
            <span>
              Margin:{' '}
              <strong>
                {form.sellingPrice > 0
                  ? (((form.sellingPrice - form.purchasePrice) / form.sellingPrice) * 100).toFixed(1)
                  : '0.0'}
                %
              </strong>
            </span>
            <span className="text-[#6F675C]">Suggested Actual Price (1.10×): {formatINR(Math.round(form.sellingPrice * 1.1))}</span>
          </div>
          <button type="submit" className="px-4 py-2 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold cursor-pointer">Create Variant</button>
        </form>
      )}

      <div className="bg-white border border-[#E9DFD0] rounded-2xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#FAF9F6] border-b border-[#E9DFD0] uppercase text-[11px] text-[#6F675C]">
            <tr>
              <th className="p-3.5">Product</th>
              <th className="p-3.5">Brand</th>
              <th className="p-3.5">Supplier</th>
              <th className="p-3.5">Size</th>
              <th className="p-3.5">SKU</th>
              <th className="p-3.5">Cost ₹</th>
              <th className="p-3.5">Selling ₹</th>
              <th className="p-3.5">Actual ₹</th>
              <th className="p-3.5">Gross Profit</th>
              <th className="p-3.5">Margin %</th>
              <th className="p-3.5">Stock</th>
              <th className="p-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {variants.map((v) => {
              const cost = Number(v.purchasePrice || 0);
              const sell = Number(v.sellingPrice || 0);
              const grossProfit = v.grossProfit ?? sell - cost;
              const marginPct = v.grossMarginPercent ?? (sell > 0 ? (grossProfit / sell) * 100 : 0);
              const supplierLabel = v.product?.supplier?.companyName || v.product?.supplier?.name || '—';
              return (
                <tr key={v._id} className="border-b border-[#F2ECE1]">
                  <td className="p-3.5 font-semibold">{v.product?.name}</td>
                  <td className="p-3.5">{v.product?.brand?.name || '—'}</td>
                  <td className="p-3.5 text-[#6F675C]">{supplierLabel}</td>
                  <td className="p-3.5">{v.sizeLabel}</td>
                  <td className="p-3.5 font-mono">{v.sku}</td>
                  <td className="p-3.5">{formatINR(cost)}</td>
                  <td className="p-3.5 font-semibold">{formatINR(sell)}</td>
                  <td className="p-3.5 text-[#6F675C]">{formatINR(v.mrp)}</td>
                  <td className={`p-3.5 font-semibold ${grossProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                    {formatINR(grossProfit)}
                  </td>
                  <td className="p-3.5 font-semibold">{Number(marginPct).toFixed(1)}%</td>
                  <td className="p-3.5">{v.stockQuantity}</td>
                  <td className="p-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[#E9DFD0] hover:border-[#C5A46D] font-semibold cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-red-200 text-red-700 hover:bg-red-50 font-semibold cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <AdminPagination
        page={page}
        totalPages={totalPages}
        totalItems={total}
        limit={limit}
        onPageChange={setPage}
        onLimitChange={(next) => {
          setLimit(next);
          setPage(1);
        }}
        itemLabel="variants"
      />

      {/* Edit Variant Modal */}
      {editingVar && (
        <div className="fixed inset-0 z-50 bg-[#111111]/35 flex items-center justify-center p-4" onClick={() => setEditingVar(null)}>
          <div className="bg-[#FAF9F6] border border-[#E9DFD0] rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[#E9DFD0] pb-3">
              <h2 className="font-display text-2xl font-semibold">Edit {editingVar.product?.name}</h2>
              <button type="button" onClick={() => setEditingVar(null)} className="p-1.5 rounded-full hover:bg-[#E9DFD0] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={saveEdit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block font-semibold mb-1">Size Label *</label><input required value={editForm.sizeLabel} onChange={(e) => setEditForm({ ...editForm, sizeLabel: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" /></div>
                <div><label className="block font-semibold mb-1">SKU *</label><input required value={editForm.sku} onChange={(e) => setEditForm({ ...editForm, sku: e.target.value.toUpperCase() })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white uppercase" /></div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div><label className="block font-semibold mb-1">Purchase Cost ₹</label><input type="number" min={0} required value={editForm.purchasePrice} onChange={(e) => setEditForm({ ...editForm, purchasePrice: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" /></div>
                <div>
                  <label className="block font-semibold mb-1">Selling Price ₹</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={editForm.sellingPrice}
                    onChange={(e) => {
                      const nextSell = Number(e.target.value);
                      setEditForm({ ...editForm, sellingPrice: nextSell, mrp: Math.round(nextSell * 1.1) });
                    }}
                    className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white"
                  />
                </div>
                <div><label className="block font-semibold mb-1">Actual Price ₹</label><input type="number" min={0} required value={editForm.mrp} onChange={(e) => setEditForm({ ...editForm, mrp: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" /></div>
              </div>
              <div className="rounded-xl bg-white border border-[#E9DFD0] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Gross Profit:{' '}
                  <strong className={editForm.sellingPrice - editForm.purchasePrice >= 0 ? 'text-emerald-700' : 'text-red-700'}>
                    {formatINR(editForm.sellingPrice - editForm.purchasePrice)}
                  </strong>
                </span>
                <span>
                  Gross Margin:{' '}
                  <strong>
                    {editForm.sellingPrice > 0
                      ? (((editForm.sellingPrice - editForm.purchasePrice) / editForm.sellingPrice) * 100).toFixed(1)
                      : '0.0'}
                    %
                  </strong>
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 items-center">
                <div><label className="block font-semibold mb-1">Weight (g)</label><input type="number" min={1} value={editForm.weightGrams} onChange={(e) => setEditForm({ ...editForm, weightGrams: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" /></div>
                <label className="flex items-center gap-2 font-semibold pt-4 cursor-pointer">
                  <input type="checkbox" checked={editForm.isActive} onChange={(e) => setEditForm({ ...editForm, isActive: e.target.checked })} /> Active
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingVar(null)} className="px-4 py-2 rounded-full border border-[#E9DFD0] cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold cursor-pointer">
                  {saving ? 'Saving...' : 'Save Variant'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete Variant ${deleteTarget.sizeLabel}?` : 'Delete Variant?'}
        description={
          deleteTarget
            ? `Permanently remove "${deleteTarget.product?.name || 'Perfume'} (${deleteTarget.sizeLabel}) — ${deleteTarget.sku}" and its stock record.`
            : 'Permanently remove this product variant.'
        }
        confirmLabel="Delete Variant"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
