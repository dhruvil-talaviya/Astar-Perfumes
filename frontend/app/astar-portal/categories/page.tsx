'use client';

import React, { useEffect, useState } from 'react';
import { Edit3, Trash2, X } from 'lucide-react';
import { adminFetch } from '@/lib/adminApi';
import { useStore } from '@/context/StoreContext';
import { AdminPagination } from '@/components/admin/AdminPagination';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

export default function AdminCategoriesPage() {
  const { showToast } = useStore();
  const [categories, setCategories] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = (targetPage = page, targetLimit = limit) =>
    adminFetch<{ data: { items: any[]; pagination?: { total: number; totalPages: number } } }>(
      `/categories?page=${targetPage}&limit=${targetLimit}`
    ).then((r) => {
      setCategories(r.data?.items || []);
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
      await adminFetch('/categories', { method: 'POST', body: JSON.stringify({ name, description }) });
      setName('');
      setDescription('');
      showToast('Category created');
      setPage(1);
      load(1, limit);
    } catch (err: any) {
      showToast(err.message || 'Error', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (c: any) => {
    setEditingId(c._id);
    setEditName(c.name || '');
    setEditDescription(c.description || '');
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    try {
      setSaving(true);
      await adminFetch(`/categories/${editingId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: editName, description: editDescription })
      });
      showToast('Category updated');
      setEditingId(null);
      load(page, limit);
    } catch (err: any) {
      showToast(err.message || 'Update failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (c: any) => {
    setDeleteTarget(c);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      const res = await adminFetch<{ message?: string }>(`/categories/${deleteTarget._id}`, { method: 'DELETE' });
      showToast(res.message || 'Category deleted');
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
      <h1 className="font-display text-3xl font-semibold">Categories</h1>
      <form onSubmit={handleCreate} className="bg-white border border-[#E9DFD0] rounded-2xl p-5 grid sm:grid-cols-3 gap-3 text-xs">
        <input required placeholder="Category Name *" value={name} onChange={(e) => setName(e.target.value)} className="px-3 py-2 border border-[#E9DFD0] rounded-lg" />
        <input placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} className="px-3 py-2 border border-[#E9DFD0] rounded-lg" />
        <button type="submit" disabled={saving} className="px-4 py-2 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold cursor-pointer">Add Category</button>
      </form>
      <div className="grid sm:grid-cols-2 gap-4">
        {categories.map((c) => (
          <div key={c._id} className="bg-white border border-[#E9DFD0] rounded-2xl p-5 flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold">{c.name}</h2>
              <p className="text-xs text-[#6F675C] mt-1">{c.description || 'No description'}</p>
            </div>
            <div className="flex items-center gap-2 text-xs shrink-0">
              <button
                type="button"
                onClick={() => openEdit(c)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#E9DFD0] hover:border-[#C5A46D] font-semibold cursor-pointer"
              >
                <Edit3 className="w-3 h-3" /> Edit
              </button>
              <button
                type="button"
                onClick={() => handleDelete(c)}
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
        itemLabel="categories"
      />

      {/* Edit Category Modal */}
      {editingId && (
        <div className="fixed inset-0 z-50 bg-[#111111]/35 flex items-center justify-center p-4" onClick={() => setEditingId(null)}>
          <div className="bg-[#FAF9F6] border border-[#E9DFD0] rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[#E9DFD0] pb-3">
              <h2 className="font-display text-2xl font-semibold">Edit Category</h2>
              <button type="button" onClick={() => setEditingId(null)} className="p-1.5 rounded-full hover:bg-[#E9DFD0] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUpdate} className="space-y-3 text-xs">
              <div><label className="block font-semibold mb-1">Category Name *</label><input required value={editName} onChange={(e) => setEditName(e.target.value)} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" /></div>
              <div><label className="block font-semibold mb-1">Description</label><textarea rows={3} value={editDescription} onChange={(e) => setEditDescription(e.target.value)} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" /></div>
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
        title={deleteTarget ? `Delete Category ${deleteTarget.name}?` : 'Delete Category?'}
        description="This category will be removed permanently if unused."
        confirmLabel="Delete Category"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
