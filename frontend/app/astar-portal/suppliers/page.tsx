'use client';

import React, { useEffect, useState } from 'react';
import { Edit3, Plus, Trash2, X } from 'lucide-react';
import { adminFetch } from '@/lib/adminApi';
import { useStore } from '@/context/StoreContext';
import { AdminPagination } from '@/components/admin/AdminPagination';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

const EMPTY_SUPPLIER = {
  name: '',
  companyName: '',
  supplierType: 'Perfume Manufacturer / Supplier',
  location: '',
  phone: '',
  email: '',
  gstin: '',
  paymentTerms: 'Net 15',
  notes: ''
};

export default function AdminSuppliersPage() {
  const { showToast } = useStore();
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState(EMPTY_SUPPLIER);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState(EMPTY_SUPPLIER);
  const [saving, setSaving] = useState(false);

  const load = (targetPage = page, targetLimit = limit) =>
    adminFetch<{ data: { items: any[]; pagination?: { total: number; totalPages: number } } }>(
      `/suppliers?page=${targetPage}&limit=${targetLimit}`
    ).then((r) => {
      setSuppliers(r.data?.items || []);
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
      await adminFetch('/suppliers', { method: 'POST', body: JSON.stringify(form) });
      setForm(EMPTY_SUPPLIER);
      showToast('Supplier added');
      setPage(1);
      load(1, limit);
    } catch (err: any) {
      showToast(err.message || 'Could not add supplier', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (s: any) => {
    setEditingId(s._id);
    setEditForm({
      name: s.name || '',
      companyName: s.companyName || '',
      supplierType: s.supplierType || 'Perfume Manufacturer / Supplier',
      location: s.location || [s.address?.city, s.address?.state, s.address?.country].filter(Boolean).join(', '),
      phone: s.phone || '',
      email: s.email || '',
      gstin: s.gstin || '',
      paymentTerms: s.paymentTerms || 'Net 15',
      notes: s.notes || ''
    });
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    try {
      setSaving(true);
      await adminFetch(`/suppliers/${editingId}`, { method: 'PATCH', body: JSON.stringify(editForm) });
      showToast('Supplier updated');
      setEditingId(null);
      load(page, limit);
    } catch (err: any) {
      showToast(err.message || 'Update failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (s: any) => {
    setDeleteTarget(s);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      const res = await adminFetch<{ message?: string }>(`/suppliers/${deleteTarget._id}`, { method: 'DELETE' });
      showToast(res.message || 'Supplier deleted');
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
      <div>
        <p className="text-xs uppercase tracking-[0.25em] text-[#9E7E49] font-semibold">Supplier Directory</p>
        <h1 className="font-display text-3xl font-semibold">Suppliers</h1>
      </div>

      {/* Add Supplier */}
      <form onSubmit={handleCreate} className="bg-white border border-[#E9DFD0] rounded-2xl p-5 grid sm:grid-cols-3 gap-3 text-xs">
        <input required placeholder="Contact Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="px-3 py-2 border border-[#E9DFD0] rounded-lg" />
        <input required placeholder="Supplier / Company Name *" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} className="px-3 py-2 border border-[#E9DFD0] rounded-lg" />
        <input placeholder="Location (e.g. Surat, Gujarat, India)" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="px-3 py-2 border border-[#E9DFD0] rounded-lg" />
        <input placeholder="Supplier Type" value={form.supplierType} onChange={(e) => setForm({ ...form, supplierType: e.target.value })} className="px-3 py-2 border border-[#E9DFD0] rounded-lg" />
        <input required placeholder="Phone *" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="px-3 py-2 border border-[#E9DFD0] rounded-lg" />
        <input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="px-3 py-2 border border-[#E9DFD0] rounded-lg" />
        <input placeholder="GSTIN" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} className="px-3 py-2 border border-[#E9DFD0] rounded-lg uppercase" />
        <div className="sm:col-span-2 flex gap-2">
          <input placeholder="Payment Terms (e.g. Net 15)" value={form.paymentTerms} onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })} className="flex-1 min-w-0 px-3 py-2 border border-[#E9DFD0] rounded-lg" />
          <button type="submit" disabled={saving} className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold cursor-pointer shrink-0">
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </div>
      </form>

      {/* Suppliers List */}
      <div className="grid sm:grid-cols-2 gap-4">
        {suppliers.map((s) => (
          <div key={s._id} className="bg-white border border-[#E9DFD0] rounded-2xl p-5 text-xs flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="font-display text-xl font-semibold text-[#111111]">{s.companyName}</p>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${s.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-100 text-stone-600'}`}>
                  {s.status || 'active'}
                </span>
              </div>
              {s.supplierType && <p className="text-[#9E7E49] font-semibold">{s.supplierType}</p>}
              {(s.location || s.address?.city) && (
                <p className="text-[#6F675C]">Location: {s.location || [s.address?.city, s.address?.state, s.address?.country].filter(Boolean).join(', ')}</p>
              )}
              <p>Contact: <strong>{s.name}</strong>{s.phone ? ` • ${s.phone}` : ''}</p>
              {s.brandsSupplied?.length > 0 && (
                <p className="text-[#6F675C]">Brands: {s.brandsSupplied.map((b: any) => b.name).filter(Boolean).join(', ')}</p>
              )}
              {s.email && <p className="text-[#6F675C]">Email: {s.email}</p>}
              <p className="text-[#6F675C]">GSTIN: {s.gstin || 'N/A'} • Terms: {s.paymentTerms}</p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#F2ECE1]">
              <button
                type="button"
                onClick={() => openEdit(s)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#E9DFD0] hover:border-[#C5A46D] font-semibold cursor-pointer"
              >
                <Edit3 className="w-3 h-3" /> Edit
              </button>
              <button
                type="button"
                onClick={() => handleDelete(s)}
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
        itemLabel="suppliers"
      />

      {/* Edit Supplier Modal */}
      {editingId && (
        <div className="fixed inset-0 z-50 bg-[#111111]/35 flex items-center justify-center p-4" onClick={() => setEditingId(null)}>
          <div className="bg-[#FAF9F6] border border-[#E9DFD0] rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[#E9DFD0] pb-3">
              <h2 className="font-display text-2xl font-semibold">Edit Supplier</h2>
              <button type="button" onClick={() => setEditingId(null)} className="p-1.5 rounded-full hover:bg-[#E9DFD0] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUpdate} className="space-y-3 text-xs">
              <div><label className="block font-semibold mb-1">Supplier / Company Name *</label><input required value={editForm.companyName} onChange={(e) => setEditForm({ ...editForm, companyName: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" /></div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div><label className="block font-semibold mb-1">Supplier Type</label><input value={editForm.supplierType} onChange={(e) => setEditForm({ ...editForm, supplierType: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" /></div>
                <div><label className="block font-semibold mb-1">Location</label><input value={editForm.location} onChange={(e) => setEditForm({ ...editForm, location: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" /></div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div><label className="block font-semibold mb-1">Contact Name *</label><input required value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" /></div>
                <div><label className="block font-semibold mb-1">Phone *</label><input required value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" /></div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div><label className="block font-semibold mb-1">Email</label><input type="email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" /></div>
                <div><label className="block font-semibold mb-1">GSTIN</label><input value={editForm.gstin} onChange={(e) => setEditForm({ ...editForm, gstin: e.target.value.toUpperCase() })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white uppercase" /></div>
              </div>
              <div><label className="block font-semibold mb-1">Payment Terms</label><input value={editForm.paymentTerms} onChange={(e) => setEditForm({ ...editForm, paymentTerms: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" /></div>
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
        title={deleteTarget ? `Delete ${deleteTarget.companyName}?` : 'Delete Supplier?'}
        description="This supplier record will be removed from your procurement directory."
        confirmLabel="Delete Supplier"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
