'use client';

import React, { useEffect, useState } from 'react';
import { Edit3, Trash2, X } from 'lucide-react';
import { adminFetch } from '@/lib/adminApi';
import { useStore } from '@/context/StoreContext';
import { CloudinaryImageUpload } from '@/components/admin/CloudinaryImageUpload';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { AdminPagination } from '@/components/admin/AdminPagination';

const EMPTY_BRAND = {
  name: '',
  tagline: '',
  countryOfOrigin: 'India',
  logoUrl: '/images/brands/dada.svg',
  isFeatured: true
};

export default function AdminBrandsPage() {
  const { showToast } = useStore();
  const [brands, setBrands] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [form, setForm] = useState(EMPTY_BRAND);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState(EMPTY_BRAND);
  const [saving, setSaving] = useState(false);

  const load = (targetPage = page, targetLimit = limit) =>
    adminFetch<{ data: { items: any[]; pagination?: { total: number; totalPages: number } } }>(
      `/brands?page=${targetPage}&limit=${targetLimit}`
    ).then((r) => {
      setBrands(r.data?.items || []);
      setTotal(r.data?.pagination?.total ?? (r.data?.items?.length || 0));
      setTotalPages(r.data?.pagination?.totalPages ?? 1);
    });

  useEffect(() => {
    load(page, limit).catch(() => {});
  }, [page, limit]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await adminFetch('/brands', { method: 'POST', body: JSON.stringify(form) });
      setForm(EMPTY_BRAND);
      showToast('Brand added');
      setPage(1);
      load(1, limit);
    } catch (err: any) {
      showToast(err.message || 'Failed to add brand', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (b: any) => {
    setEditingId(b._id);
    setEditForm({
      name: b.name || '',
      tagline: b.tagline || '',
      countryOfOrigin: b.countryOfOrigin || 'India',
      logoUrl: b.logoUrl || '/images/brands/dada.svg',
      isFeatured: Boolean(b.isFeatured)
    });
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    try {
      setSaving(true);
      await adminFetch(`/brands/${editingId}`, { method: 'PATCH', body: JSON.stringify(editForm) });
      showToast('Brand updated');
      setEditingId(null);
      load(page, limit);
    } catch (err: any) {
      showToast(err.message || 'Update failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (b: any) => {
    setDeleteTarget(b);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      const res = await adminFetch<{ message?: string }>(`/brands/${deleteTarget._id}`, { method: 'DELETE' });
      showToast(res.message || 'Brand deleted');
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
      <h1 className="font-display text-3xl font-semibold">Partner Perfume Brands</h1>
      <form onSubmit={handleCreate} className="bg-white border border-[#E9DFD0] rounded-2xl p-5 space-y-3 text-xs">
        <div className="grid sm:grid-cols-4 gap-3">
          <input required placeholder="Brand Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="px-3 py-2 border border-[#E9DFD0] rounded-lg" />
          <input placeholder="Tagline" value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className="px-3 py-2 border border-[#E9DFD0] rounded-lg" />
          <input placeholder="Origin Country" value={form.countryOfOrigin} onChange={(e) => setForm({ ...form, countryOfOrigin: e.target.value })} className="px-3 py-2 border border-[#E9DFD0] rounded-lg" />
          <input placeholder="Logo URL" value={form.logoUrl} onChange={(e) => setForm({ ...form, logoUrl: e.target.value })} className="px-3 py-2 border border-[#E9DFD0] rounded-lg" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CloudinaryImageUpload
            folder="brands"
            label="Upload Brand Logo"
            currentUrl={form.logoUrl}
            onUploaded={(url) => setForm((p) => ({ ...p, logoUrl: url }))}
            onRemove={() => setForm((p) => ({ ...p, logoUrl: '' }))}
          />
          <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold cursor-pointer">
            Add Brand
          </button>
        </div>
      </form>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {brands.map((b) => (
          <div key={b._id} className="bg-white border border-[#E9DFD0] rounded-2xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center gap-4">
              <img
                src={b.logoUrl || '/images/brands/dada.svg'}
                alt={b.name}
                className="w-20 h-14 object-contain rounded-lg bg-[#FAF9F6] border border-[#E9DFD0] shrink-0"
              />
              <div className="min-w-0">
                <p className="font-display text-xl font-semibold truncate">{b.name}</p>
                <p className="text-xs text-[#6F675C] mt-0.5 line-clamp-1">{b.tagline}</p>
                <p className="text-xs text-[#9E7E49] mt-1">{b.countryOfOrigin} • {b.productCount || 0} products</p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#F2ECE1] text-xs">
              <button
                type="button"
                onClick={() => openEdit(b)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#E9DFD0] hover:border-[#C5A46D] font-semibold cursor-pointer"
              >
                <Edit3 className="w-3 h-3" /> Edit
              </button>
              <button
                type="button"
                onClick={() => handleDelete(b)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-red-200 text-red-700 hover:bg-red-50 font-semibold cursor-pointer"
              >
                <Trash2 className="w-3 h-3" /> Delete
              </button>
            </div>
          </div>
        ))}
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
        itemLabel="brands"
      />

      {/* Edit Brand Modal */}
      {editingId && (
        <div className="fixed inset-0 z-50 bg-[#111111]/35 flex items-center justify-center p-4" onClick={() => setEditingId(null)}>
          <div className="bg-[#FAF9F6] border border-[#E9DFD0] rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[#E9DFD0] pb-3">
              <h2 className="font-display text-2xl font-semibold">Edit Brand</h2>
              <button type="button" onClick={() => setEditingId(null)} className="p-1.5 rounded-full hover:bg-[#E9DFD0] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUpdate} className="space-y-3 text-xs">
              <div><label className="block font-semibold mb-1">Brand Name *</label><input required value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" /></div>
              <div><label className="block font-semibold mb-1">Tagline</label><input value={editForm.tagline} onChange={(e) => setEditForm({ ...editForm, tagline: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" /></div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div><label className="block font-semibold mb-1">Origin Country</label><input value={editForm.countryOfOrigin} onChange={(e) => setEditForm({ ...editForm, countryOfOrigin: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" /></div>
                <div><label className="block font-semibold mb-1">Logo URL</label><input value={editForm.logoUrl} onChange={(e) => setEditForm({ ...editForm, logoUrl: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" /></div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <CloudinaryImageUpload
                  folder="brands"
                  label="Upload New Logo"
                  currentUrl={editForm.logoUrl}
                  onUploaded={(url) => setEditForm((p) => ({ ...p, logoUrl: url }))}
                  onRemove={() => setEditForm((p) => ({ ...p, logoUrl: '' }))}
                />
                <label className="flex items-center gap-2 font-semibold">
                  <input type="checkbox" checked={editForm.isFeatured} onChange={(e) => setEditForm({ ...editForm, isFeatured: e.target.checked })} />
                  Featured House
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingId(null)} className="px-4 py-2 rounded-full border border-[#E9DFD0] cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold cursor-pointer">
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete Brand ${deleteTarget.name}?` : 'Delete Brand?'}
        description="This perfume house will be removed if no active fragrances reference it."
        confirmLabel="Delete Brand"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
