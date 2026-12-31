'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Edit3, Image as ImageIcon, Plus, Search, Trash2, X } from 'lucide-react';
import { adminFetch } from '@/lib/adminApi';
import { formatINR } from '@/lib/format';
import { useStore } from '@/context/StoreContext';
import { CloudinaryImageUpload, deleteUploadedMediaIfManaged } from '@/components/admin/CloudinaryImageUpload';
import { LuxurySelect } from '@/components/ui/LuxurySelect';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { AdminPagination } from '@/components/admin/AdminPagination';

interface DraftVariant {
  sizeLabel: string;
  sizeMl: number;
  sku: string;
  purchasePrice: number;
  sellingPrice: number;
  mrp: number;
  stockQuantity: number;
  weightGrams: number;
}

const DEFAULT_VARIANT_PRESET: DraftVariant[] = [
  { sizeLabel: '30ml', sizeMl: 30, sku: '', purchasePrice: 150, sellingPrice: 299, mrp: 399, stockQuantity: 25, weightGrams: 180 },
  { sizeLabel: '50ml', sizeMl: 50, sku: '', purchasePrice: 220, sellingPrice: 449, mrp: 599, stockQuantity: 20, weightGrams: 260 },
  { sizeLabel: '100ml', sizeMl: 100, sku: '', purchasePrice: 350, sellingPrice: 699, mrp: 999, stockQuantity: 15, weightGrams: 420 }
];

const EMPTY_FORM = {
  name: '',
  brand: '',
  supplier: '',
  category: '',
  gender: 'unisex',
  fragranceFamily: 'Woody',
  concentration: 'Eau de Parfum',
  shortDescription: '',
  description: '',
  topNotes: 'Bergamot, Black Pepper',
  heartNotes: 'Rose, Vetiver',
  baseNotes: 'Amber, Sandalwood',
  countryOfOrigin: 'India',
  manufacturerDetails: '',
  ingredients: 'Alcohol Denat., Parfum (Fragrance), Aqua.',
  longevity: '8–10 Hours',
  sillage: 'Moderate to Strong',
  isBestSeller: false,
  isNewArrival: true,
  isFeatured: false,
  isActive: true,
  imageUrl: '/images/perfumes/dada-noir.svg'
};

export default function AdminProductsPage() {
  const { showToast } = useStore();
  const [products, setProducts] = useState<any[]>([]);
  const [brands, setBrands] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [cloudinaryOk, setCloudinaryOk] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [appliedSearch, setAppliedSearch] = useState('');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [images, setImages] = useState<Array<{ url: string; alt: string; publicId?: string }>>([]);
  const [variants, setVariants] = useState<DraftVariant[]>(DEFAULT_VARIANT_PRESET);
  const [saving, setSaving] = useState(false);

  const load = async (targetPage = page, targetLimit = limit, targetSearch = appliedSearch) => {
    const q = new URLSearchParams({ includeInactive: 'true', page: String(targetPage), limit: String(targetLimit) });
    if (targetSearch) q.set('search', targetSearch);
    const [pRes, bRes, sRes, cRes, hRes] = await Promise.all([
      adminFetch<{ data: { items: any[]; pagination?: { total: number; totalPages: number } } }>(`/products?${q.toString()}`),
      adminFetch<{ data: any[] }>('/brands?includeInactive=true'),
      adminFetch<{ data: any[] }>('/suppliers'),
      adminFetch<{ data: any[] }>('/categories'),
      adminFetch<{ integrations: { cloudinaryConfigured: boolean } }>('/health')
    ]);
    setProducts(pRes.data?.items || []);
    setTotal(pRes.data?.pagination?.total ?? (pRes.data?.items?.length || 0));
    setTotalPages(pRes.data?.pagination?.totalPages ?? 1);
    setBrands(bRes.data || []);
    setSuppliers(sRes.data || []);
    setCategories(cRes.data || []);
    setCloudinaryOk(Boolean(hRes?.integrations?.cloudinaryConfigured));
  };

  useEffect(() => {
    load(page, limit, appliedSearch).catch(() => {});
  }, [page, limit, appliedSearch]);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      brand: brands[0]?._id || '',
      supplier: suppliers[0]?._id || '',
      category: categories[0]?._id || ''
    });
    setImages([{ url: '/images/perfumes/dada-noir.svg', alt: 'Perfume bottle' }]);
    setVariants(DEFAULT_VARIANT_PRESET.map((v) => ({ ...v })));
    setDrawerOpen(true);
  };

  const openEdit = (p: any) => {
    setEditingId(p._id);
    setForm({
      name: p.name || '',
      brand: p.brand?._id || p.brand || '',
      supplier: p.supplier?._id || p.supplier || '',
      category: p.category?._id || p.category || '',
      gender: p.gender || 'unisex',
      fragranceFamily: p.fragranceFamily || 'Woody',
      concentration: p.concentration || 'Eau de Parfum',
      shortDescription: p.shortDescription || '',
      description: p.description || '',
      topNotes: (p.topNotes || []).join(', '),
      heartNotes: (p.heartNotes || []).join(', '),
      baseNotes: (p.baseNotes || []).join(', '),
      countryOfOrigin: p.countryOfOrigin || 'India',
      manufacturerDetails: p.manufacturerDetails || '',
      ingredients: p.ingredients || '',
      longevity: p.longevity || '8–10 Hours',
      sillage: p.sillage || 'Moderate to Strong',
      isBestSeller: Boolean(p.isBestSeller),
      isNewArrival: Boolean(p.isNewArrival),
      isFeatured: Boolean(p.isFeatured),
      isActive: Boolean(p.isActive),
      imageUrl: ''
    });
    setImages(Array.isArray(p.images) ? p.images : []);
    setDrawerOpen(true);
  };

  const addImageFromUrl = () => {
    if (!form.imageUrl.trim()) return;
    setImages((prev) => [...prev, { url: form.imageUrl.trim(), alt: form.name || 'Perfume' }]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      const payload: any = {
        name: form.name,
        brand: form.brand,
        supplier: form.supplier || null,
        category: form.category || null,
        gender: form.gender,
        fragranceFamily: form.fragranceFamily,
        concentration: form.concentration,
        shortDescription: form.shortDescription,
        description: form.description || form.shortDescription || form.name,
        topNotes: form.topNotes.split(',').map((s) => s.trim()).filter(Boolean),
        heartNotes: form.heartNotes.split(',').map((s) => s.trim()).filter(Boolean),
        baseNotes: form.baseNotes.split(',').map((s) => s.trim()).filter(Boolean),
        countryOfOrigin: form.countryOfOrigin,
        manufacturerDetails: form.manufacturerDetails,
        ingredients: form.ingredients,
        longevity: form.longevity,
        sillage: form.sillage,
        isBestSeller: form.isBestSeller,
        isNewArrival: form.isNewArrival,
        isFeatured: form.isFeatured,
        isActive: form.isActive,
        images
      };

      if (editingId) {
        await adminFetch(`/products/${editingId}`, { method: 'PATCH', body: JSON.stringify(payload) });
        showToast('Perfume details updated');
      } else {
        const cleanVariants = variants.filter((v) => v.sku.trim() && v.sizeLabel.trim());
        if (!cleanVariants.length) {
          showToast('Provide at least one size variant with SKU', 'error');
          setSaving(false);
          return;
        }
        payload.variants = cleanVariants.map((v) => ({ ...v, sku: v.sku.toUpperCase() }));
        await adminFetch('/products', { method: 'POST', body: JSON.stringify(payload) });
        showToast(`Created ${form.name} with ${cleanVariants.length} size variants`);
      }

      setDrawerOpen(false);
      await load();
    } catch (err: any) {
      showToast(err.message || 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (p: any) => {
    try {
      await adminFetch(`/products/${p._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !p.isActive })
      });
      showToast(`${p.name} ${!p.isActive ? 'activated' : 'hidden'}`);
      load();
    } catch (err: any) {
      showToast(err.message || 'Failed to update status', 'error');
    }
  };

  const handleDelete = (p: any) => {
    setDeleteTarget(p);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      const res = await adminFetch<{ message?: string }>(`/products/${deleteTarget._id}`, { method: 'DELETE' });
      showToast(res.message || 'Perfume deleted');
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-[#9E7E49] font-semibold">Catalog</p>
          <h1 className="font-display text-3xl font-semibold">Products</h1>
          <p className="text-xs text-[#6F675C] mt-0.5">
            Image Upload: {cloudinaryOk ? 'Connected & Ready' : 'Not configured in backend settings (URL option active)'}
          </p>
        </div>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setAppliedSearch(search.trim());
            }}
            className="col-span-2 flex items-center gap-1.5 flex-1 sm:flex-none"
          >
            <input
              placeholder="Search perfume..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full sm:w-44 px-3.5 py-2 rounded-full border border-[#D4C6B2] bg-white text-xs focus:outline-none focus:border-[#C6A46A]"
            />
            <button
              type="submit"
              aria-label="Search perfumes"
              className="p-2.5 sm:p-2 rounded-full bg-[#171717] text-[#FAF9F6] hover:bg-[#C5A46D] hover:text-[#171717] transition-colors cursor-pointer shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          </form>
          <Link href="/astar-portal/variants" className="px-3.5 py-2.5 sm:py-2 rounded-full border border-[#D4C6B2] bg-white text-xs font-semibold text-center whitespace-nowrap">
            Manage Size SKUs
          </Link>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-1.5 px-4 sm:px-5 py-2.5 sm:py-2.5 rounded-full bg-[#171717] text-[#FAF9F6] text-xs font-semibold hover:bg-[#C5A46D] hover:text-[#171717] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Add Perfume
          </button>
        </div>
      </div>

      {/* Product Cards Table */}
      <div className="bg-white border border-[#E9DFD0] rounded-2xl overflow-x-auto shadow-sm">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#FAF9F6] border-b border-[#E9DFD0] uppercase text-[11px] text-[#6F675C]">
            <tr>
              <th className="p-3.5">Perfume</th>
              <th className="p-3.5">House / Brand</th>
              <th className="p-3.5">Profile</th>
              <th className="p-3.5">Size Inventory</th>
              <th className="p-3.5">Retail Range</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p._id} className="border-b border-[#F2ECE1] hover:bg-[#FAF9F6]/60">
                <td className="p-3.5">
                  <div className="flex items-center gap-3">
                    <img
                      src={p.images?.[0]?.url || '/images/perfumes/dada-noir.svg'}
                      alt={p.name}
                      className="w-11 h-14 object-contain rounded-lg bg-[#F5F0E8] border border-[#E9DFD0] shrink-0"
                    />
                    <div>
                      <Link href={`/product/${p.slug}`} target="_blank" className="font-semibold text-[#171717] hover:underline block">
                        {p.name}
                      </Link>
                      <span className="text-[11px] text-[#8B7D6B]">{p.concentration}</span>
                    </div>
                  </div>
                </td>
                <td className="p-3.5 font-medium">
                  <div>{p.brand?.name}</div>
                  {p.supplier && (
                    <span className="text-[11px] text-[#8B7D6B] block">
                      Supplier: {p.supplier.companyName || p.supplier.name}
                    </span>
                  )}
                </td>
                <td className="p-3.5 capitalize">{p.gender} • {p.fragranceFamily}</td>
                <td className="p-3.5">
                  <div className="flex flex-wrap gap-1">
                    {(p.variants || []).map((v: any) => (
                      <span key={v._id} className="px-2 py-0.5 rounded bg-[#FAF9F6] border border-[#E9DFD0] text-[11px]">
                        {v.sizeLabel}: <strong>{v.stockQuantity}</strong>
                      </span>
                    ))}
                  </div>
                </td>
                <td className="p-3.5 font-semibold">{formatINR(p.minPrice)} – {formatINR(p.maxPrice)}</td>
                <td className="p-3.5">
                  <button
                    type="button"
                    onClick={() => toggleActive(p)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                      p.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {p.isActive ? 'Active' : 'Hidden'}
                  </button>
                </td>
                <td className="p-3.5 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#E9DFD0] hover:border-[#C5A46D] font-semibold cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-red-200 text-red-700 hover:bg-red-50 font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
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
        itemLabel="perfumes"
      />

      {/* Create / Edit Perfume Modal */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-[#111111]/35 flex items-center justify-center p-4" onClick={() => setDrawerOpen(false)}>
          <div
            className="bg-[#FAF9F6] border border-[#E9DFD0] rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E9DFD0] pb-4 mb-6">
              <div>
                <p className="text-[10px] uppercase tracking-[0.25em] text-[#9E7E49] font-semibold">Product Details</p>
                <h2 className="font-display text-3xl font-semibold">
                  {editingId ? `Edit ${form.name}` : 'Add New Perfume'}
                </h2>
              </div>
              <button type="button" onClick={() => setDrawerOpen(false)} className="p-2 rounded-full hover:bg-[#E9DFD0]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6 text-xs">
              {/* Basic Info */}
              <div className="bg-white border border-[#E9DFD0] rounded-2xl p-5 grid sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">Perfume Name *</label>
                  <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Brand *</label>
                  <LuxurySelect
                    value={form.brand}
                    onChange={(val) => setForm({ ...form, brand: val })}
                    className="w-full"
                    options={brands.map((b) => ({ value: b._id, label: b.name }))}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Supplier</label>
                  <LuxurySelect
                    value={form.supplier}
                    onChange={(val) => setForm({ ...form, supplier: val })}
                    className="w-full"
                    options={[
                      { value: '', label: 'Unassigned' },
                      ...suppliers.map((s) => ({ value: s._id, label: s.companyName || s.name }))
                    ]}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Gender</label>
                  <LuxurySelect
                    value={form.gender}
                    onChange={(val) => setForm({ ...form, gender: val })}
                    className="w-full"
                    options={[
                      { value: 'men', label: 'Men' },
                      { value: 'women', label: 'Women' },
                      { value: 'unisex', label: 'Unisex' }
                    ]}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Fragrance Family</label>
                  <LuxurySelect
                    value={form.fragranceFamily}
                    onChange={(val) => setForm({ ...form, fragranceFamily: val })}
                    className="w-full"
                    options={['Woody', 'Floral', 'Oriental', 'Fresh', 'Citrus', 'Aquatic', 'Gourmand', 'Spicy', 'Amber', 'Fougere', 'Oud', 'Musk'].map((f) => ({ value: f, label: f }))}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Concentration</label>
                  <LuxurySelect
                    value={form.concentration}
                    onChange={(val) => setForm({ ...form, concentration: val })}
                    className="w-full"
                    options={['Eau de Parfum', 'Extrait de Parfum', 'Parfum', 'Eau de Toilette', 'Eau de Cologne', 'Attar / Perfume Oil'].map((c) => ({ value: c, label: c }))}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-semibold mb-1">Short Tagline</label>
                  <input value={form.shortDescription} onChange={(e) => setForm({ ...form, shortDescription: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl" />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-semibold mb-1">Description *</label>
                  <textarea required rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl" />
                </div>
              </div>

              {/* Fragrance Notes & Specs */}
              <div className="bg-white border border-[#E9DFD0] rounded-2xl p-5 grid sm:grid-cols-3 gap-4">
                <div><label className="block font-semibold mb-1">Top Notes (comma-separated)</label><input value={form.topNotes} onChange={(e) => setForm({ ...form, topNotes: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl" /></div>
                <div><label className="block font-semibold mb-1">Heart Notes</label><input value={form.heartNotes} onChange={(e) => setForm({ ...form, heartNotes: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl" /></div>
                <div><label className="block font-semibold mb-1">Base Notes</label><input value={form.baseNotes} onChange={(e) => setForm({ ...form, baseNotes: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl" /></div>
                <div><label className="block font-semibold mb-1">Country of Origin</label><input value={form.countryOfOrigin} onChange={(e) => setForm({ ...form, countryOfOrigin: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl" /></div>
                <div><label className="block font-semibold mb-1">Longevity</label><input value={form.longevity} onChange={(e) => setForm({ ...form, longevity: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl" /></div>
                <div><label className="block font-semibold mb-1">Sillage</label><input value={form.sillage} onChange={(e) => setForm({ ...form, sillage: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl" /></div>
                <div className="sm:col-span-3 flex flex-wrap gap-5 pt-1">
                  <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={form.isBestSeller} onChange={(e) => setForm({ ...form, isBestSeller: e.target.checked })} /> Best Seller</label>
                  <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={form.isNewArrival} onChange={(e) => setForm({ ...form, isNewArrival: e.target.checked })} /> New Arrival</label>
                  <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={form.isFeatured} onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })} /> Featured</label>
                  <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Active on Storefront</label>
                </div>
              </div>

              {/* Cloudinary Photo Uploader */}
              <div className="bg-white border border-[#E9DFD0] rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold flex items-center gap-1.5">
                      <ImageIcon className="w-4 h-4 text-[#C5A46D]" /> Main &amp; Sub Photos Gallery
                    </span>
                    <p className="text-[11px] text-[#6F675C] mt-0.5">
                      First photo is the main image; additional photos appear as sub-photo thumbnails on the product page.
                    </p>
                  </div>
                  <CloudinaryImageUpload
                    folder="products"
                    onUploaded={(url, publicId) =>
                      setImages((prev) => [...prev, { url, alt: form.name || 'Perfume', publicId }])
                    }
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    placeholder="Paste sub-photo URL and click Add Photo"
                    value={form.imageUrl}
                    onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                    className="flex-1 px-3 py-2 border border-[#E9DFD0] rounded-xl"
                  />
                  <button type="button" onClick={addImageFromUrl} className="px-4 py-2 rounded-xl border border-[#E9DFD0] font-semibold cursor-pointer">
                    Add Photo
                  </button>
                </div>
                <div className="flex flex-wrap gap-3">
                  {images.map((img, i) => (
                    <div key={i} className="relative w-24 h-28 rounded-xl overflow-hidden border border-[#E9DFD0] bg-[#F5F0E8] group">
                      <img src={img.url} alt={img.alt} className="w-full h-full object-contain" />
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-white text-[9px]">
                        {i === 0 ? 'Main' : `Sub ${i}`}
                      </span>
                      {i > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setImages((prev) => [prev[i], ...prev.filter((_, idx) => idx !== i)])
                          }
                          className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#171717]/85 hover:bg-[#C5A46D] hover:text-[#171717] text-white text-[9px] font-semibold cursor-pointer"
                          title="Make Main Photo"
                        >
                          Main
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          void deleteUploadedMediaIfManaged(img.url);
                          setImages((prev) => prev.filter((_, idx) => idx !== i));
                        }}
                        className="absolute top-1 right-1 p-1 rounded-full bg-red-600/90 hover:bg-red-700 text-white cursor-pointer shadow"
                        aria-label="Delete photo"
                        title="Delete Photo"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Multi-Size Variant Builder on Create */}
              {!editingId && (
                <div className="bg-white border border-[#E9DFD0] rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Size Variants (Independent SKU, Cost, Price & Stock)</span>
                    <button
                      type="button"
                      onClick={() =>
                        setVariants((prev) => [
                          ...prev,
                          { sizeLabel: '200ml', sizeMl: 200, sku: '', purchasePrice: 590, sellingPrice: 1199, mrp: 1599, stockQuantity: 10, weightGrams: 680 }
                        ])
                      }
                      className="text-xs font-semibold text-[#9E7E49] hover:underline"
                    >
                      + Add Size Row
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {variants.map((v, idx) => (
                      <div key={idx} className="grid grid-cols-2 sm:grid-cols-8 gap-2 p-3 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0] items-center">
                        <input placeholder="Size (30ml)" value={v.sizeLabel} onChange={(e) => { const n = [...variants]; n[idx].sizeLabel = e.target.value; setVariants(n); }} className="px-2.5 py-1.5 border border-[#E9DFD0] rounded-lg bg-white" />
                        <input type="number" placeholder="ml" value={v.sizeMl} onChange={(e) => { const n = [...variants]; n[idx].sizeMl = Number(e.target.value); setVariants(n); }} className="px-2.5 py-1.5 border border-[#E9DFD0] rounded-lg bg-white" />
                        <input required placeholder="SKU *" value={v.sku} onChange={(e) => { const n = [...variants]; n[idx].sku = e.target.value.toUpperCase(); setVariants(n); }} className="px-2.5 py-1.5 border border-[#E9DFD0] rounded-lg bg-white uppercase sm:col-span-2" />
                        <input type="number" placeholder="Cost ₹" value={v.purchasePrice} onChange={(e) => { const n = [...variants]; n[idx].purchasePrice = Number(e.target.value); setVariants(n); }} className="px-2.5 py-1.5 border border-[#E9DFD0] rounded-lg bg-white" />
                        <input
                          type="number"
                          placeholder="Sell ₹"
                          value={v.sellingPrice}
                          onChange={(e) => {
                            const n = [...variants];
                            const sell = Number(e.target.value);
                            n[idx].sellingPrice = sell;
                            n[idx].mrp = Math.round(sell * 1.1);
                            setVariants(n);
                          }}
                          className="px-2.5 py-1.5 border border-[#E9DFD0] rounded-lg bg-white"
                        />
                        <input type="number" placeholder="Stock" value={v.stockQuantity} onChange={(e) => { const n = [...variants]; n[idx].stockQuantity = Number(e.target.value); setVariants(n); }} className="px-2.5 py-1.5 border border-[#E9DFD0] rounded-lg bg-white" />
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-semibold text-emerald-700" title="Gross Profit & Margin">
                            +{formatINR(v.sellingPrice - v.purchasePrice)} ({v.sellingPrice > 0 ? (((v.sellingPrice - v.purchasePrice) / v.sellingPrice) * 100).toFixed(0) : 0}%)
                          </span>
                          {variants.length > 1 && (
                            <button type="button" onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))} className="text-red-500">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3">
                <button type="button" onClick={() => setDrawerOpen(false)} className="w-full sm:w-auto px-5 py-2.5 rounded-full border border-[#E9DFD0] font-semibold">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-7 py-2.5 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-[#C5A46D]" />
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Publish Perfume'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete ${deleteTarget.name}?` : 'Delete Perfume?'}
        description="This perfume and its catalog entry will be permanently removed."
        confirmLabel="Delete Perfume"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
