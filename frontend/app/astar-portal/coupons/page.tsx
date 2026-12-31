'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Plus,
  Power,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Wand2,
  X
} from 'lucide-react';
import { adminFetch } from '@/lib/adminApi';
import { formatINR, formatISTDate } from '@/lib/format';
import { useStore } from '@/context/StoreContext';
import { LuxurySelect } from '@/components/ui/LuxurySelect';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { AdminPagination } from '@/components/admin/AdminPagination';

type ScopeMode = 'all' | 'brands' | 'products';
type GenderOption = 'men' | 'women' | 'unisex';

interface CouponFormState {
  code: string;
  description: string;
  type: 'percentage' | 'fixed' | 'free_shipping' | 'brand' | 'product';
  value: number;
  maxDiscount: string;
  minOrderValue: number;
  minQuantity: number;
  applyPerSet: boolean;
  firstOrderOnly: boolean;
  applicableGenders: GenderOption[];
  scopeMode: ScopeMode;
  applicableBrands: string[];
  applicableProducts: string[];
  startDate: string;
  expiryDate: string;
  usageLimit: string;
  perCustomerLimit: number;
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
  minQuantity: 0,
  applyPerSet: false,
  firstOrderOnly: false,
  applicableGenders: [],
  scopeMode: 'all',
  applicableBrands: [],
  applicableProducts: [],
  startDate: new Date().toISOString().slice(0, 10),
  expiryDate: new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
  usageLimit: '',
  perCustomerLimit: 1,
  isPublic: true,
  isActive: true
});

interface OfferTemplate {
  label: string;
  hint: string;
  apply: (base: CouponFormState) => Partial<CouponFormState>;
}

const OFFER_TEMPLATES: OfferTemplate[] = [
  {
    label: 'Buy 2, Get ₹100 Off',
    hint: '₹100 off on 2+ bottles',
    apply: () => ({
      code: 'BUY2SAVE100',
      type: 'fixed',
      value: 100,
      maxDiscount: '',
      minOrderValue: 0,
      minQuantity: 2,
      applyPerSet: false,
      firstOrderOnly: false,
      scopeMode: 'all',
      applicableBrands: [],
      applicableProducts: [],
      applicableGenders: [],
      description: 'Buy any 2 perfumes and get ₹100 off automatically.'
    })
  },
  {
    label: 'Buy 3, Get ₹250 Off',
    hint: '₹250 off on 3+ bottles',
    apply: () => ({
      code: 'TRIO250',
      type: 'fixed',
      value: 250,
      maxDiscount: '',
      minOrderValue: 0,
      minQuantity: 3,
      applyPerSet: false,
      firstOrderOnly: false,
      scopeMode: 'all',
      applicableBrands: [],
      applicableProducts: [],
      applicableGenders: [],
      description: 'Buy any 3 perfumes and save ₹250 on your order.'
    })
  },
  {
    label: 'First Order 10% Off',
    hint: 'New customers only',
    apply: () => ({
      code: 'WELCOME10',
      type: 'percentage',
      value: 10,
      maxDiscount: '300',
      minOrderValue: 499,
      minQuantity: 0,
      applyPerSet: false,
      firstOrderOnly: true,
      perCustomerLimit: 1,
      scopeMode: 'all',
      applicableBrands: [],
      applicableProducts: [],
      applicableGenders: [],
      description: 'Enjoy 10% off up to ₹300 on your first Astar Perfume order.'
    })
  },
  {
    label: 'Free Shipping ₹999+',
    hint: 'Zero delivery fee',
    apply: () => ({
      code: 'FREESHIP999',
      type: 'free_shipping',
      value: 0,
      maxDiscount: '',
      minOrderValue: 999,
      minQuantity: 0,
      applyPerSet: false,
      firstOrderOnly: false,
      scopeMode: 'all',
      applicableBrands: [],
      applicableProducts: [],
      applicableGenders: [],
      description: 'Complimentary tracked delivery on orders above ₹999.'
    })
  }
];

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
    const brandIds = (c.applicableBrands || []).map((b: any) => String(b?._id || b));
    const productIds = (c.applicableProducts || []).map((p: any) => String(p?._id || p));
    const scopeMode: ScopeMode =
      c.type === 'brand' || brandIds.length > 0
        ? 'brands'
        : c.type === 'product' || productIds.length > 0
        ? 'products'
        : 'all';

    setEditingId(c._id);
    setForm({
      code: c.code || '',
      description: c.description || '',
      type: c.type || 'percentage',
      value: Number(c.value || 0),
      maxDiscount: c.maxDiscount !== null && c.maxDiscount !== undefined ? String(c.maxDiscount) : '',
      minOrderValue: Number(c.minOrderValue || 0),
      minQuantity: Number(c.minQuantity || 0),
      applyPerSet: Boolean(c.applyPerSet),
      firstOrderOnly: Boolean(c.firstOrderOnly),
      applicableGenders: Array.isArray(c.applicableGenders) ? c.applicableGenders : [],
      scopeMode,
      applicableBrands: brandIds,
      applicableProducts: productIds,
      startDate: c.startDate ? new Date(c.startDate).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
      expiryDate: c.expiryDate ? new Date(c.expiryDate).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
      usageLimit: c.usageLimit !== null && c.usageLimit !== undefined ? String(c.usageLimit) : '',
      perCustomerLimit: Number(c.perCustomerLimit || 1),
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

  const toggleGender = (gender: GenderOption) => {
    setForm((prev) => {
      const exists = prev.applicableGenders.includes(gender);
      return {
        ...prev,
        applicableGenders: exists
          ? prev.applicableGenders.filter((g) => g !== gender)
          : [...prev.applicableGenders, gender]
      };
    });
  };

  const isPercentageType = ['percentage', 'brand', 'product'].includes(form.type);

  const generatedOfferSummary = useMemo(() => {
    const reward =
      form.type === 'free_shipping'
        ? 'Free shipping'
        : form.type === 'fixed'
        ? `${formatINR(Number(form.value || 0))} off${
            form.applyPerSet && form.minQuantity >= 2 ? ` for every ${form.minQuantity} items` : ''
          }`
        : `${Number(form.value || 0)}% off${
            form.maxDiscount.trim() ? ` (up to ${formatINR(Number(form.maxDiscount))})` : ''
          }`;

    const parts: string[] = [];
    if (form.minQuantity > 0) {
      parts.push(`buy any ${form.minQuantity}+ item${form.minQuantity > 1 ? 's' : ''}`);
    }
    if (form.minOrderValue > 0) {
      parts.push(`orders ${formatINR(form.minOrderValue)}+`);
    }
    if (form.firstOrderOnly) {
      parts.push('first order only');
    }
    if (form.applicableGenders.length > 0) {
      parts.push(`${form.applicableGenders.map((g) => g.charAt(0).toUpperCase() + g.slice(1)).join(' / ')} collection`);
    }

    let scopeText = 'across all perfumes';
    if (form.scopeMode === 'brands') {
      const names = brands.filter((b) => form.applicableBrands.includes(b._id)).map((b) => b.name);
      scopeText = names.length ? `on ${names.join(', ')}` : 'on selected brands';
    } else if (form.scopeMode === 'products') {
      const names = products.filter((p) => form.applicableProducts.includes(p._id)).map((p) => p.name);
      scopeText = names.length ? `on ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` +${names.length - 3} more` : ''}` : 'on selected perfumes';
    }

    const condSentence = parts.length ? ` when ${parts.join(', ')}` : '';
    return `${reward} ${scopeText}${condSentence}`.replace(/\s+/g, ' ').trim();
  }, [form, brands, products]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      const effectiveBrands = form.scopeMode === 'brands' ? form.applicableBrands : [];
      const effectiveProducts = form.scopeMode === 'products' ? form.applicableProducts : [];

      if (form.scopeMode === 'brands' && effectiveBrands.length === 0) {
        showToast('Please select at least 1 brand for this offer', 'error');
        setSaving(false);
        return;
      }
      if (form.scopeMode === 'products' && effectiveProducts.length === 0) {
        showToast('Please select at least 1 perfume for this offer', 'error');
        setSaving(false);
        return;
      }

      const payload = {
        code: form.code.trim().toUpperCase(),
        description: form.description.trim() || generatedOfferSummary,
        type: form.type,
        value: form.type === 'free_shipping' ? 0 : Number(form.value || 0),
        maxDiscount: isPercentageType && form.maxDiscount.trim() ? Number(form.maxDiscount) : null,
        minOrderValue: Number(form.minOrderValue || 0),
        minQuantity: Math.max(0, Math.floor(Number(form.minQuantity || 0))),
        applyPerSet: form.type === 'fixed' && form.minQuantity >= 2 ? Boolean(form.applyPerSet) : false,
        firstOrderOnly: Boolean(form.firstOrderOnly),
        applicableGenders: form.applicableGenders,
        startDate: form.startDate,
        expiryDate: form.expiryDate,
        usageLimit: form.usageLimit.trim() ? Number(form.usageLimit) : null,
        perCustomerLimit: Number(form.perCustomerLimit || 1),
        applicableBrands: effectiveBrands,
        applicableProducts: effectiveProducts,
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
      try {
        localStorage.setItem('astar_coupons_updated', String(Date.now()));
      } catch {
        // ignore storage errors
      }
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
      try {
        localStorage.setItem('astar_coupons_updated', String(Date.now()));
      } catch {
        // ignore storage errors
      }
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
      try {
        localStorage.setItem('astar_coupons_updated', String(Date.now()));
      } catch {
        // ignore storage errors
      }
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-[#9E7E49] font-semibold">Discount Codes &amp; Deals</p>
          <h1 className="font-display text-3xl font-semibold">Coupons &amp; Offers</h1>
          <p className="text-xs text-[#6F675C] mt-1">
            Create flat discounts, percentage deals, or multi-buy offers like Buy Any 2 Get ₹100 Off.
          </p>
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
      <form onSubmit={handleSubmit} className="bg-white border border-[#E9DFD0] rounded-2xl p-5 sm:p-6 space-y-5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F2ECE1] pb-3.5">
          <h2 className="font-display text-xl font-semibold flex items-center gap-2">
            {editingId ? <Edit3 className="w-4 h-4 text-[#C5A46D]" /> : <Plus className="w-4 h-4 text-[#C5A46D]" />}
            {editingId ? `Edit Offer (${form.code})` : 'Create New Offer'}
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

        {/* Quick 1-Click Offer Templates */}
        {!editingId && (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8A6A34] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#C5A46D]" /> Quick Offer Templates (Click to prefill &amp; customize)
            </p>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
              {OFFER_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, ...tpl.apply(prev) }))}
                  className="text-left p-2.5 rounded-xl border border-[#E9DFD0] bg-[#FAF9F6] hover:border-[#C5A46D] hover:bg-white transition-colors cursor-pointer"
                >
                  <p className="font-semibold text-[#111111]">{tpl.label}</p>
                  <p className="text-[11px] text-[#6F675C] mt-0.5">{tpl.hint}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Core Discount Row */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className="block font-semibold mb-1">Coupon Code *</label>
            <input
              required
              placeholder="e.g. BUY2SAVE100"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg uppercase font-mono bg-white"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Discount Type *</label>
            <LuxurySelect
              value={form.type}
              onChange={(val) => {
                const nextType = val as CouponFormState['type'];
                setForm((prev) => ({
                  ...prev,
                  type: nextType,
                  scopeMode:
                    nextType === 'brand'
                      ? 'brands'
                      : nextType === 'product'
                      ? 'products'
                      : prev.scopeMode
                }));
              }}
              className="w-full"
              options={[
                { value: 'fixed', label: 'Fixed Amount (₹ Off)' },
                { value: 'percentage', label: 'Percentage (% Off)' },
                { value: 'free_shipping', label: 'Free Shipping' },
                { value: 'brand', label: 'Brand Specific (% Off)' },
                { value: 'product', label: 'Product Specific (% Off)' }
              ]}
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">
              {form.type === 'free_shipping'
                ? 'Value (Free Shipping)'
                : form.type === 'fixed'
                ? 'Discount Amount (₹) *'
                : 'Discount (%) *'}
            </label>
            <input
              type="number"
              min={0}
              max={isPercentageType ? 100 : undefined}
              disabled={form.type === 'free_shipping'}
              value={form.type === 'free_shipping' ? 0 : form.value}
              onChange={(e) => setForm({ ...form, value: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg disabled:bg-[#FAF9F6] bg-white"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Max Discount Cap (₹)</label>
            <input
              type="number"
              min={0}
              placeholder={isPercentageType ? 'Optional (e.g. 500)' : 'Not used for fixed ₹'}
              disabled={!isPercentageType}
              value={isPercentageType ? form.maxDiscount : ''}
              onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })}
              className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg disabled:bg-[#FAF9F6] bg-white"
            />
          </div>
        </div>

        {/* Clean Condition Builder Section */}
        <div className="rounded-xl border border-[#E9DFD0] bg-[#FAF9F6]/80 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-[#111111] flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-[#C5A46D]" /> Offer Conditions &amp; Rules
            </p>
            <span className="text-[11px] text-[#6F675C]">
              Leave a condition at 0 or &ldquo;All&rdquo; if not required
            </span>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block font-semibold mb-1">Min Items in Bag (Qty)</label>
              <input
                type="number"
                min={0}
                placeholder="0 = Any qty (e.g. 2)"
                value={form.minQuantity}
                onChange={(e) => setForm({ ...form, minQuantity: Math.max(0, Number(e.target.value) || 0) })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white"
              />
              <p className="text-[10px] text-[#6F675C] mt-1">Set to 2 for &ldquo;Buy any 2&rdquo; deals</p>
            </div>

            <div>
              <label className="block font-semibold mb-1">Min Order Value (₹)</label>
              <input
                type="number"
                min={0}
                placeholder="0 = No minimum"
                value={form.minOrderValue}
                onChange={(e) => setForm({ ...form, minOrderValue: Math.max(0, Number(e.target.value) || 0) })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Applies To Scope</label>
              <LuxurySelect
                value={form.scopeMode}
                onChange={(val) => setForm({ ...form, scopeMode: val as ScopeMode })}
                className="w-full"
                options={[
                  { value: 'all', label: 'All Perfumes' },
                  { value: 'brands', label: 'Selected Brands Only' },
                  { value: 'products', label: 'Selected Perfumes Only' }
                ]}
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Collection Filter</label>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {(['men', 'women', 'unisex'] as GenderOption[]).map((gender) => {
                  const selected = form.applicableGenders.includes(gender);
                  return (
                    <button
                      key={gender}
                      type="button"
                      onClick={() => toggleGender(gender)}
                      className={`px-2.5 py-1.5 rounded-lg border capitalize font-medium transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#171717] text-white border-[#171717]'
                          : 'bg-white text-[#171717] border-[#E9DFD0] hover:border-[#C5A46D]'
                      }`}
                    >
                      {gender}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 pt-1">
            <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
              <input
                type="checkbox"
                checked={form.firstOrderOnly}
                onChange={(e) => setForm({ ...form, firstOrderOnly: e.target.checked })}
                className="accent-[#171717]"
              />
              First Order Only (Valid only on a customer&apos;s first purchase)
            </label>

            {form.type === 'fixed' && form.minQuantity >= 2 && (
              <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={form.applyPerSet}
                  onChange={(e) => setForm({ ...form, applyPerSet: e.target.checked })}
                  className="accent-[#171717]"
                />
                Repeat per set of {form.minQuantity} (e.g. Buy {form.minQuantity} = {formatINR(form.value)} off, Buy{' '}
                {form.minQuantity * 2} = {formatINR(form.value * 2)} off)
              </label>
            )}
          </div>

          {/* Scope Picker for Selected Brands or Perfumes */}
          {form.scopeMode === 'brands' && (
            <div className="p-3 rounded-xl bg-white border border-[#E9DFD0]">
              <p className="font-semibold mb-2">Select Eligible Brands ({form.applicableBrands.length} selected)</p>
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
                          : 'bg-[#FAF9F6] text-[#171717] border-[#E9DFD0] hover:border-[#C5A46D]'
                      }`}
                    >
                      {b.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {form.scopeMode === 'products' && (
            <div className="p-3 rounded-xl bg-white border border-[#E9DFD0]">
              <p className="font-semibold mb-2">Select Eligible Perfumes ({form.applicableProducts.length} selected)</p>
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
                          : 'bg-[#FAF9F6] text-[#171717] border-[#E9DFD0] hover:border-[#C5A46D]'
                      }`}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Live Offer Rule Summary */}
          <div className="rounded-lg bg-white border border-[#E8DEC8] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-[#3F3A33]">
              <strong className="text-[#8A6A34] uppercase tracking-wider mr-1.5">Rule Preview:</strong>
              {generatedOfferSummary}
            </p>
          </div>
        </div>

        {/* Dates, Limits & Description */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className="block font-semibold mb-1">Start Date *</label>
            <input
              type="date"
              required
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
              className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Expiry Date *</label>
            <input
              type="date"
              required
              value={form.expiryDate}
              onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
              className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Total Usage Limit</label>
            <input
              type="number"
              min={1}
              placeholder="Unlimited"
              value={form.usageLimit}
              onChange={(e) => setForm({ ...form, usageLimit: e.target.value })}
              className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Per Customer Limit</label>
            <input
              type="number"
              min={1}
              value={form.perCustomerLimit}
              onChange={(e) => setForm({ ...form, perCustomerLimit: Number(e.target.value) || 1 })}
              className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4">
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block font-semibold">Customer-Facing Offer Description</label>
              <button
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, description: generatedOfferSummary }))}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8A6A34] hover:underline cursor-pointer"
              >
                <Wand2 className="w-3 h-3" /> Auto-fill from rules
              </button>
            </div>
            <input
              placeholder="e.g. Buy any 2 perfumes and get ₹100 off automatically"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold hover:bg-[#C5A46D] hover:text-[#171717] transition-colors cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : editingId ? 'Save Offer Changes' : 'Create Offer'}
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
              <th className="p-3.5">Conditions &amp; Scope</th>
              <th className="p-3.5">Validity</th>
              <th className="p-3.5">Usage</th>
              <th className="p-3.5">Discount / Revenue</th>
              <th className="p-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {coupons.map((c) => {
              const expired = c.expiryDate && new Date(c.expiryDate) < new Date();
              const brandNames = (c.applicableBrands || []).map((b: any) => b?.name).filter(Boolean);
              const productNames = (c.applicableProducts || []).map((p: any) => p?.name).filter(Boolean);
              const scopeNames = [...brandNames, ...productNames].join(', ') || 'All Perfumes';
              const genders = Array.isArray(c.applicableGenders) && c.applicableGenders.length
                ? c.applicableGenders.map((g: string) => g.charAt(0).toUpperCase() + g.slice(1)).join(', ')
                : '';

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
                        ? `${formatINR(c.value)} Off${c.applyPerSet && c.minQuantity ? ` / ${c.minQuantity}` : ''}`
                        : `${c.value}% (${c.type})`}
                    </p>
                    {c.maxDiscount ? <p className="text-[11px] text-[#6F675C]">Cap: {formatINR(c.maxDiscount)}</p> : null}
                  </td>
                  <td className="p-3.5">
                    <p className="font-medium max-w-[180px] truncate">{scopeNames}</p>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {Number(c.minQuantity || 0) > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-[#FAF9F6] border border-[#E9DFD0] text-[10px] font-medium">
                          {c.applyPerSet ? `Every ${c.minQuantity} items` : `Min ${c.minQuantity} items`}
                        </span>
                      )}
                      {Number(c.minOrderValue || 0) > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-[#FAF9F6] border border-[#E9DFD0] text-[10px] font-medium">
                          Min {formatINR(c.minOrderValue)}
                        </span>
                      )}
                      {c.firstOrderOnly && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-medium">
                          First Order
                        </span>
                      )}
                      {genders && (
                        <span className="px-1.5 py-0.5 rounded bg-[#FAF9F6] border border-[#E9DFD0] text-[10px] font-medium">
                          {genders}
                        </span>
                      )}
                    </div>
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
