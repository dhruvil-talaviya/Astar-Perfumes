'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Edit3, Eye, EyeOff, Plus, Power, Search, Trash2, X } from 'lucide-react';
import { adminFetch } from '@/lib/adminApi';
import { formatINR, formatISTDate } from '@/lib/format';
import { useStore } from '@/context/StoreContext';
import { LuxurySelect } from '@/components/ui/LuxurySelect';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { AdminPagination } from '@/components/admin/AdminPagination';

interface CouponFormState {
  code: string;
  description: string;
  type: 'percentage' | 'fixed' | 'free_shipping' | 'brand' | 'product';
  value: number;
  maxDiscount: string;
  minOrderValue: number;
  startDate: string;
  expiryDate: string;
  usageLimit: string;
  perCustomerLimit: number;
  applicableBrands: string[];
  applicableProducts: string[];
  isPublic: boolean;
  isActive: boolean;
}

const getDefaultForm = (): CouponFormState => ({
  code: '',
  description: '',
  type: 'percentage',
  value: 10,
  maxDiscount: '300',
  minOrderValue: 499,
  startDate: new Date().toISOString().slice(0, 10),
  expiryDate: new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
  usageLimit: '',
  perCustomerLimit: 1,
  applicableBrands: [],
  applicableProducts: [],
  isPublic: true,
  isActive: true
});

export default function AdminCouponsPage() {
  const { showToast } = useStore();
  const [coupons, setCoupons] = useState<any[]>([]);
  const [brands, setBrands] = useState<Array<{ _id: string; name: string }>>([]);
  const [products, setProducts] = useState<Array<{ _id: string; name: string }>>([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CouponFormState>(getDefaultForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(
    async (targetPage = page, targetLimit = limit) => {
      const params = new URLSearchParams({
        page: String(targetPage),
        limit: String(targetLimit)
      });
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status', statusFilter);

      const r = await adminFetch<{ data: { items: any[]; pagination?: { total: number; totalPages: number } } }>(
        `/ops/coupons?${params.toString()}`
      );
      setCoupons(r.data?.items || []);
      setTotal(r.data?.pagination?.total ?? (r.data?.items?.length || 0));
      setTotalPages(r.data?.pagination?.totalPages ?? 1);
    },
    [page, limit, search, statusFilter]
  );

  useEffect(() => {
    load(page, limit).catch(() => {});
  }, [load, page, limit]);

  useEffect(() => {
    adminFetch<{ data: Array<{ _id: string; name: string }> }>('/brands')
      .then((r) => setBrands(r.data || []))
      .catch(() => {});
    adminFetch<{ data: { items?: Array<{ _id: string; name: string }> } | Array<{ _id: string; name: string }> }>(
      '/products?limit=100'
    )
      .then((r) => {
        const list = Array.isArray(r.data) ? r.data : r.data?.items || [];
        setProducts(list);
      })
      .catch(() => {});
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setForm(getDefaultForm());
  };

  const startEdit = (c: any) => {
    setEditingId(c._id);
    setForm({
      code: c.code || '',
      description: c.description || '',
      type: c.type || 'percentage',
      value: Number(c.value || 0),
      maxDiscount: c.maxDiscount !== null && c.maxDiscount !== undefined ? String(c.maxDiscount) : '',
      minOrderValue: Number(c.minOrderValue || 0),
      startDate: c.startDate ? new Date(c.startDate).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
      expiryDate: c.expiryDate ? new Date(c.expiryDate).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
      usageLimit: c.usageLimit !== null && c.usageLimit !== undefined ? String(c.usageLimit) : '',
      perCustomerLimit: Number(c.perCustomerLimit || 1),
      applicableBrands: (c.applicableBrands || []).map((b: any) => String(b?._id || b)),
      applicableProducts: (c.applicableProducts || []).map((p: any) => String(p?._id || p)),
      isPublic: c.isPublic !== false,
      isActive: c.isActive !== false
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleIdInList = (field: 'applicableBrands' | 'applicableProducts', id: string) => {
    setForm((prev) => {
      const exists = prev[field].includes(id);
      return {
        ...prev,
        [field]: exists ? prev[field].filter((x) => x !== id) : [...prev[field], id]
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      const payload = {
        code: form.code.trim().toUpperCase(),
        description: form.description.trim(),
        type: form.type,
        value: form.type === 'free_shipping' ? 0 : Number(form.value || 0),
        maxDiscount: form.maxDiscount.trim() ? Number(form.maxDiscount) : null,
        minOrderValue: Number(form.minOrderValue || 0),
        startDate: form.startDate,
        expiryDate: form.expiryDate,
        usageLimit: form.usageLimit.trim() ? Number(form.usageLimit) : null,
        perCustomerLimit: Number(form.perCustomerLimit || 1),
        applicableBrands: form.type === 'brand' ? form.applicableBrands : [],
        applicableProducts: form.type === 'product' ? form.applicableProducts : [],
        isPublic: form.isPublic,
        isActive: form.isActive
      };

      if (editingId) {
        await adminFetch(`/ops/coupons/${editingId}`, { method: 'PATCH', body: JSON.stringify(payload) });
        showToast(`Updated coupon ${payload.code}`);
      } else {
        await adminFetch('/ops/coupons', { method: 'POST', body: JSON.stringify(payload) });
        showToast(`Created coupon ${payload.code}`);
      }

      resetForm();
      setPage(1);
      await load(1, limit);
    } catch (err: any) {
      showToast(err.message || 'Could not save coupon', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (c: any) => {
    try {
      await adminFetch(`/ops/coupons/${c._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !c.isActive })
      });
      showToast(`${c.code} ${c.isActive ? 'paused' : 'activated'}`);
      load(page, limit);
    } catch (err: any) {
      showToast(err.message || 'Could not update status', 'error');
    }
  };

  const handleDelete = (c: any) => {
    setDeleteTarget(c);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await adminFetch(`/ops/coupons/${deleteTarget._id}`, { method: 'DELETE' });
      showToast(`Deleted coupon ${deleteTarget.code}`, 'info');
      if (editingId === deleteTarget._id) resetForm();
      setDeleteTarget(null);
      load(page, limit);
    } catch (err: any) {
      showToast(err.message || 'Delete failed', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const isPercentageType = ['percentage', 'brand', 'product'].includes(form.type);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-[#9E7E49] font-semibold">Promotions Engine</p>
          <h1 className="font-display text-3xl font-semibold">Coupons &amp; Promotions</h1>
        </div>
        {editingId && (
          <button
            type="button"
            onClick={resetForm}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#E9DFD0] bg-white text-xs font-semibold hover:border-[#171717] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" /> Cancel Edit
          </button>
        )}
      </div>

      {/* Create / Edit Coupon Form */}
      <form onSubmit={handleSubmit} className="bg-white border border-[#E9DFD0] rounded-2xl p-5 sm:p-6 space-y-4 text-xs">
        <div className="flex items-center justify-between border-b border-[#F2ECE1] pb-3">
          <h2 className="font-display text-xl font-semibold flex items-center gap-2">
            {editingId ? <Edit3 className="w-4 h-4 text-[#C5A46D]" /> : <Plus className="w-4 h-4 text-[#C5A46D]" />}
            {editingId ? `Edit Coupon (${form.code})` : 'Create New Coupon'}
          </h2>
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="accent-[#171717]"
              />
              Active
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
              <input
                type="checkbox"
                checked={form.isPublic}
                onChange={(e) => setForm({ ...form, isPublic: e.target.checked })}
                className="accent-[#171717]"
              />
              Show in Cart Offers
            </label>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className="block font-semibold mb-1">Coupon Code *</label>
            <input
              required
              placeholder="e.g. LUXE15"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg uppercase font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Discount Type *</label>
            <LuxurySelect
              value={form.type}
              onChange={(val) => setForm({ ...form, type: val as CouponFormState['type'] })}
              className="w-full"
              options={[
                { value: 'percentage', label: 'Percentage (%)' },
                { value: 'fixed', label: 'Fixed Amount (₹)' },
                { value: 'free_shipping', label: 'Free Shipping' },
                { value: 'brand', label: 'Brand Specific (%)' },
                { value: 'product', label: 'Product Specific (%)' }
              ]}
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">
              {form.type === 'free_shipping' ? 'Value (Free Shipping)' : form.type === 'fixed' ? 'Discount Amount (₹) *' : 'Discount (%) *'}
            </label>
            <input
              type="number"
              min={0}
              max={isPercentageType ? 100 : undefined}
              disabled={form.type === 'free_shipping'}
              value={form.type === 'free_shipping' ? 0 : form.value}
              onChange={(e) => setForm({ ...form, value: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg disabled:bg-[#FAF9F6]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Max Discount Cap (₹)</label>
            <input
              type="number"
              min={0}
              placeholder="Optional (e.g. 500)"
              disabled={!isPercentageType}
              value={isPercentageType ? form.maxDiscount : ''}
              onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })}
              className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg disabled:bg-[#FAF9F6]"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Min Order Value (₹)</label>
            <input
              type="number"
              min={0}
              value={form.minOrderValue}
              onChange={(e) => setForm({ ...form, minOrderValue: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Start Date *</label>
            <input
              type="date"
              required
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
              className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Expiry Date *</label>
            <input
              type="date"
              required
              value={form.expiryDate}
              onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
              className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold mb-1">Total Limit</label>
              <input
                type="number"
                min={1}
                placeholder="Unlimited"
                value={form.usageLimit}
                onChange={(e) => setForm({ ...form, usageLimit: e.target.value })}
                className="w-full px-2.5 py-2 border border-[#E9DFD0] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Per User</label>
              <input
                type="number"
                min={1}
                value={form.perCustomerLimit}
                onChange={(e) => setForm({ ...form, perCustomerLimit: Number(e.target.value) || 1 })}
                className="w-full px-2.5 py-2 border border-[#E9DFD0] rounded-lg"
              />
            </div>
          </div>

          <div className="sm:col-span-2 lg:col-span-4">
            <label className="block font-semibold mb-1">Customer-Facing Offer Description</label>
            <input
              placeholder="e.g. 15% off exclusively on DADA Perfumes orders above ₹299"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg"
            />
          </div>
        </div>

        {/* Scope Picker for Brand / Product Coupons */}
        {form.type === 'brand' && (
          <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0]">
            <p className="font-semibold mb-2">Select Applicable Brands ({form.applicableBrands.length} selected)</p>
            <div className="flex flex-wrap gap-2">
              {brands.map((b) => {
                const selected = form.applicableBrands.includes(b._id);
                return (
                  <button
                    key={b._id}
                    type="button"
                    onClick={() => toggleIdInList('applicableBrands', b._id)}
                    className={`px-3 py-1.5 rounded-full border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#171717] text-white border-[#171717]'
                        : 'bg-white text-[#171717] border-[#E9DFD0] hover:border-[#C5A46D]'
                    }`}
                  >
                    {b.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {form.type === 'product' && (
          <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0]">
            <p className="font-semibold mb-2">Select Applicable Perfumes ({form.applicableProducts.length} selected)</p>
            <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto">
              {products.map((p) => {
                const selected = form.applicableProducts.includes(p._id);
                return (
                  <button
                    key={p._id}
                    type="button"
                    onClick={() => toggleIdInList('applicableProducts', p._id)}
                    className={`px-3 py-1.5 rounded-full border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#171717] text-white border-[#171717]'
                        : 'bg-white text-[#171717] border-[#E9DFD0] hover:border-[#C5A46D]'
                    }`}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold hover:bg-[#C5A46D] hover:text-[#171717] transition-colors cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : editingId ? 'Save Coupon Changes' : 'Create Coupon'}
          </button>
        </div>
      </form>

      {/* Search & Status Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-3.5 h-3.5 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            placeholder="Search by code or description..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full pl-8 pr-3 py-2 border border-[#E9DFD0] rounded-full bg-white"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            { value: '', label: 'All' },
            { value: 'active', label: 'Active' },
            { value: 'inactive', label: 'Paused' },
            { value: 'expired', label: 'Expired' }
          ].map((tab) => (
            <button
              key={tab.value || 'all'}
              type="button"
              onClick={() => {
                setStatusFilter(tab.value);
                setPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-full border font-semibold cursor-pointer ${
                statusFilter === tab.value
                  ? 'bg-[#171717] text-white border-[#171717]'
                  : 'bg-white text-[#171717] border-[#E9DFD0]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Coupons Table */}
      <div className="bg-white border border-[#E9DFD0] rounded-2xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#FAF9F6] border-b border-[#E9DFD0] uppercase text-[11px] text-[#6F675C]">
            <tr>
              <th className="p-3.5">Code &amp; Offer</th>
              <th className="p-3.5">Type &amp; Value</th>
              <th className="p-3.5">Scope / Min</th>
              <th className="p-3.5">Validity</th>
              <th className="p-3.5">Usage</th>
              <th className="p-3.5">Discount / Revenue</th>
              <th className="p-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {coupons.map((c) => {
              const expired = c.expiryDate && new Date(c.expiryDate) < new Date();
              const scopeNames =
                c.type === 'brand'
                  ? (c.applicableBrands || []).map((b: any) => b?.name).filter(Boolean).join(', ')
                  : c.type === 'product'
                  ? (c.applicableProducts || []).map((p: any) => p?.name).filter(Boolean).join(', ')
                  : 'All Perfumes';
              return (
                <tr key={c._id} className="border-b border-[#F2ECE1] hover:bg-[#FAF9F6]/60">
                  <td className="p-3.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sm">{c.code}</span>
                      {c.isPublic !== false ? (
                        <span title="Visible in Cart Available Offers" className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <Eye className="w-2.5 h-2.5" /> Public
                        </span>
                      ) : (
                        <span title="Hidden VIP Code" className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 border border-stone-200">
                          <EyeOff className="w-2.5 h-2.5" /> Private
                        </span>
                      )}
                    </div>
                    {c.description && <p className="text-[#6F675C] mt-0.5 max-w-xs line-clamp-1">{c.description}</p>}
                  </td>
                  <td className="p-3.5">
                    <p className="capitalize font-semibold">
                      {c.type === 'free_shipping'
                        ? 'Free Shipping'
                        : c.type === 'fixed'
                        ? formatINR(c.value)
                        : `${c.value}% (${c.type})`}
                    </p>
                    {c.maxDiscount ? <p className="text-[11px] text-[#6F675C]">Cap: {formatINR(c.maxDiscount)}</p> : null}
                  </td>
                  <td className="p-3.5">
                    <p className="font-medium max-w-[160px] truncate">{scopeNames || 'Scoped'}</p>
                    <p className="text-[11px] text-[#6F675C]">Min: {formatINR(c.minOrderValue || 0)}</p>
                  </td>
                  <td className="p-3.5">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        expired
                          ? 'bg-red-50 text-red-700 border border-red-200'
                          : c.isActive
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      <CheckCircle2 className="w-2.5 h-2.5" />
                      {expired ? 'Expired' : c.isActive ? 'Active' : 'Paused'}
                    </span>
                    <p className="text-[11px] text-[#6F675C] mt-1">Ends {formatISTDate(c.expiryDate)}</p>
                  </td>
                  <td className="p-3.5">
                    <p className="font-semibold">
                      {c.usedCount || 0} / {c.usageLimit || '∞'}
                    </p>
                    <p className="text-[11px] text-[#6F675C]">{c.perCustomerLimit || 1} / customer</p>
                  </td>
                  <td className="p-3.5">
                    <p className="font-semibold text-emerald-700">{formatINR(c.totalDiscountGiven || 0)}</p>
                    <p className="text-[11px] text-[#6F675C]">Rev: {formatINR(c.totalAttributedRevenue || 0)}</p>
                  </td>
                  <td className="p-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleActive(c)}
                        title={c.isActive ? 'Pause coupon' : 'Activate coupon'}
                        className="p-1.5 rounded-lg border border-[#E9DFD0] hover:border-[#171717] cursor-pointer"
                      >
                        <Power className={`w-3.5 h-3.5 ${c.isActive ? 'text-emerald-700' : 'text-[#888]'}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(c)}
                        title="Edit coupon"
                        className="p-1.5 rounded-lg border border-[#E9DFD0] hover:border-[#171717] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(c)}
                        title="Delete coupon"
                        className="p-1.5 rounded-lg border border-[#E9DFD0] hover:border-red-500 text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {coupons.length === 0 && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-[#777777]">
                  No coupons match your filter.
                </td>
              </tr>
            )}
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
        itemLabel="coupons"
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete Coupon ${deleteTarget.code}?` : 'Delete Coupon?'}
        description="This action cannot be undone and the coupon will stop working immediately for customers."
        confirmLabel="Delete Coupon"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
