'use client';

import React, { useEffect, useState } from 'react';
import { Edit3, Trash2, X } from 'lucide-react';
import { adminFetch } from '@/lib/adminApi';
import { formatINR, formatISTDate } from '@/lib/format';
import { useStore } from '@/context/StoreContext';
import { LuxurySelect } from '@/components/ui/LuxurySelect';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { AdminPagination } from '@/components/admin/AdminPagination';

export default function AdminPurchasesPage() {
  const { showToast } = useStore();
  const [purchases, setPurchases] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [variants, setVariants] = useState<any[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [form, setForm] = useState({
    supplierId: '',
    invoiceNumber: '',
    variantId: '',
    quantity: 10,
    unitCost: 150,
    gstPercent: 18,
    additionalCosts: 0,
    paidAmount: 0,
    markReceived: true
  });

  const [editingPo, setEditingPo] = useState<any>(null);
  const [editForm, setEditForm] = useState({
    supplierId: '',
    invoiceNumber: '',
    additionalCosts: 0,
    paidAmount: 0,
    notes: ''
  });
  const [saving, setSaving] = useState(false);

  const loadRefs = async () => {
    const [supRes, varRes] = await Promise.all([
      adminFetch<{ data: any[] }>('/suppliers'),
      adminFetch<{ data: any[] }>('/variants')
    ]);
    setSuppliers(supRes.data || []);
    setVariants(varRes.data || []);
    if (supRes.data?.[0]?._id && !form.supplierId) setForm((p) => ({ ...p, supplierId: supRes.data[0]._id }));
    if (varRes.data?.[0]?._id && !form.variantId) setForm((p) => ({ ...p, variantId: varRes.data[0]._id, unitCost: varRes.data[0].purchasePrice }));
  };

  const loadPurchases = async (targetPage = page, targetLimit = limit) => {
    const poRes = await adminFetch<{ data: { items: any[]; pagination?: { total: number; totalPages: number } } }>(
      `/purchases?page=${targetPage}&limit=${targetLimit}`
    );
    setPurchases(poRes.data?.items || []);
    setTotal(poRes.data?.pagination?.total ?? (poRes.data?.items?.length || 0));
    setTotalPages(poRes.data?.pagination?.totalPages ?? 1);
  };

  useEffect(() => {
    loadRefs().catch(() => {});
  }, []);

  useEffect(() => {
    loadPurchases(page, limit).catch(() => {});
  }, [page, limit]);

  const createPO = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await adminFetch('/purchases', {
        method: 'POST',
        body: JSON.stringify({
          supplierId: form.supplierId,
          invoiceNumber: form.invoiceNumber,
          additionalCosts: Number(form.additionalCosts || 0),
          paidAmount: Number(form.paidAmount || 0),
          markReceived: form.markReceived,
          items: [
            {
              variantId: form.variantId,
              quantity: Number(form.quantity),
              unitCost: Number(form.unitCost),
              gstPercent: Number(form.gstPercent)
            }
          ]
        })
      });
      showToast('Purchase order recorded' + (form.markReceived ? ' and stock increased!' : ''));
      setForm((p) => ({ ...p, invoiceNumber: '', additionalCosts: 0, paidAmount: 0 }));
      setPage(1);
      loadPurchases(1, limit);
    } catch (err: any) {
      showToast(err.message || 'Purchase entry failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const receivePO = async (id: string) => {
    try {
      await adminFetch(`/purchases/${id}/receive`, { method: 'POST' });
      showToast('Purchase received — stock increased automatically!');
      loadPurchases(page, limit);
    } catch (err: any) {
      showToast(err.message || 'Error', 'error');
    }
  };

  const openEditPO = (po: any) => {
    setEditingPo(po);
    setEditForm({
      supplierId: po.supplier?._id || '',
      invoiceNumber: po.invoiceNumber || '',
      additionalCosts: Number(po.additionalCosts || 0),
      paidAmount: Number(po.paidAmount || 0),
      notes: po.notes || ''
    });
  };

  const saveEditPO = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPo) return;
    try {
      setSaving(true);
      await adminFetch(`/purchases/${editingPo._id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          supplierId: editForm.supplierId || undefined,
          invoiceNumber: editForm.invoiceNumber,
          additionalCosts: Number(editForm.additionalCosts || 0),
          paidAmount: Number(editForm.paidAmount || 0),
          notes: editForm.notes
        })
      });
      showToast('Purchase order updated');
      setEditingPo(null);
      loadPurchases(page, limit);
    } catch (err: any) {
      showToast(err.message || 'Update failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const deletePO = (po: any) => {
    setDeleteTarget(po);
  };

  const confirmDeletePO = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      const res = await adminFetch<{ message?: string }>(`/purchases/${deleteTarget._id}`, { method: 'DELETE' });
      showToast(res.message || 'Purchase order deleted');
      setDeleteTarget(null);
      loadPurchases(page, limit);
    } catch (err: any) {
      showToast(err.message || 'Could not delete purchase order', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.25em] text-[#9E7E49] font-semibold">Stock Procurement &amp; Payables</p>
        <h1 className="font-display text-3xl font-semibold">Supplier Purchases &amp; Invoices</h1>
      </div>

      <form onSubmit={createPO} className="bg-white border border-[#E9DFD0] rounded-2xl p-5 grid sm:grid-cols-4 gap-3 text-xs">
        <div>
          <label className="block font-semibold mb-1">Supplier *</label>
          <LuxurySelect
            value={form.supplierId}
            onChange={(val) => setForm({ ...form, supplierId: val })}
            className="w-full"
            options={suppliers.map((s) => ({ value: s._id, label: s.companyName }))}
          />
        </div>
        <div>
          <label className="block font-semibold mb-1">Supplier Invoice #</label>
          <input placeholder="INV-2026-001" value={form.invoiceNumber} onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg" />
        </div>
        <div className="sm:col-span-2">
          <label className="block font-semibold mb-1">Perfume Variant *</label>
          <LuxurySelect
            value={form.variantId}
            onChange={(val) => {
              const found = variants.find((v) => v._id === val);
              setForm({ ...form, variantId: val, unitCost: found?.purchasePrice ?? form.unitCost });
            }}
            className="w-full"
            options={variants.map((v) => ({
              value: v._id,
              label: `${v.product?.name} (${v.sizeLabel}) — ${v.sku}`
            }))}
          />
        </div>
        <div>
          <label className="block font-semibold mb-1">Qty *</label>
          <input type="number" min={1} required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg" />
        </div>
        <div>
          <label className="block font-semibold mb-1">Unit Cost ₹ *</label>
          <input type="number" min={0} required value={form.unitCost} onChange={(e) => setForm({ ...form, unitCost: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg" />
        </div>
        <div>
          <label className="block font-semibold mb-1">GST %</label>
          <input type="number" min={0} max={28} value={form.gstPercent} onChange={(e) => setForm({ ...form, gstPercent: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg" />
        </div>
        <div>
          <label className="block font-semibold mb-1">Paid Amount ₹</label>
          <input type="number" min={0} value={form.paidAmount} onChange={(e) => setForm({ ...form, paidAmount: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg" />
        </div>
        <label className="flex items-center gap-2 sm:col-span-2 cursor-pointer">
          <input type="checkbox" checked={form.markReceived} onChange={(e) => setForm({ ...form, markReceived: e.target.checked })} />
          Receive Immediately (+Increase Variant Stock)
        </label>
        <div className="sm:col-span-2 flex justify-end">
          <button type="submit" disabled={saving || !suppliers.length || !variants.length} className="px-5 py-2.5 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold cursor-pointer disabled:opacity-50">
            {saving ? 'Recording...' : 'Record Purchase'}
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {purchases.map((po) => (
          <div key={po._id} className="bg-white border border-[#E9DFD0] rounded-2xl p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-bold text-sm">{po.poNumber} <span className="text-[#6F675C] font-normal">({po.invoiceNumber || 'No Inv#'})</span></p>
                <p className="text-[#6F675C]">{po.supplier?.companyName || 'Supplier'} • {formatISTDate(po.purchaseDate)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="text-right mr-1">
                  <p className="font-bold">{formatINR(po.totalAmount)}</p>
                  <p className="text-[#6F675C]">Paid: {formatINR(po.paidAmount)} • Due: {formatINR(po.outstandingAmount)} ({po.paymentStatus})</p>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#E9DFD0] font-semibold uppercase">{po.status}</span>
                {po.status !== 'received' && po.status !== 'cancelled' && (
                  <button type="button" onClick={() => receivePO(po._id)} className="px-3 py-1.5 rounded-full bg-[#171717] text-[#C5A46D] font-semibold cursor-pointer">
                    Mark Received
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openEditPO(po)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#E9DFD0] hover:border-[#C5A46D] font-semibold cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => deletePO(po)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-red-200 text-red-700 hover:bg-red-50 font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> Delete
                </button>
              </div>
            </div>
            {(po.items || []).length > 0 && (
              <div className="pt-2 border-t border-[#F2ECE1] flex flex-wrap gap-3 text-[#4A443B]">
                {(po.items || []).map((it: any) => (
                  <span key={it._id} className="px-2.5 py-1 rounded-lg bg-[#FAF9F6] border border-[#E9DFD0]">
                    {it.product?.name} ({it.variant?.sizeLabel}) × {it.quantity} @ {formatINR(it.unitCost)}
                  </span>
                ))}
              </div>
            )}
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
        itemLabel="purchase orders"
      />

      {/* Edit PO Modal */}
      {editingPo && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setEditingPo(null)}>
          <div className="bg-[#FAF9F6] border border-[#E9DFD0] rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[#E9DFD0] pb-3">
              <h2 className="font-display text-2xl font-semibold">Edit {editingPo.poNumber}</h2>
              <button type="button" onClick={() => setEditingPo(null)} className="p-1.5 rounded-full hover:bg-[#E9DFD0] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={saveEditPO} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Supplier</label>
                <LuxurySelect
                  value={editForm.supplierId}
                  onChange={(val) => setEditForm({ ...editForm, supplierId: val })}
                  className="w-full"
                  options={suppliers.map((s) => ({ value: s._id, label: s.companyName }))}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Supplier Invoice #</label>
                <input value={editForm.invoiceNumber} onChange={(e) => setEditForm({ ...editForm, invoiceNumber: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Additional Freight / Packaging ₹</label>
                  <input type="number" min={0} value={editForm.additionalCosts} onChange={(e) => setEditForm({ ...editForm, additionalCosts: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Paid Amount ₹</label>
                  <input type="number" min={0} value={editForm.paidAmount} onChange={(e) => setEditForm({ ...editForm, paidAmount: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Notes</label>
                <textarea rows={2} value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingPo(null)} className="px-4 py-2 rounded-full border border-[#E9DFD0] cursor-pointer">Cancel</button>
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
        title={deleteTarget ? `Delete Purchase Order ${deleteTarget.poNumber}?` : 'Delete Purchase Order?'}
        description={
          deleteTarget?.status === 'received'
            ? 'Received stock quantities from this invoice will be reversed automatically. This cannot be undone.'
            : 'This purchase order will be permanently removed.'
        }
        confirmLabel="Delete Purchase"
        loading={deleting}
        onConfirm={confirmDeletePO}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
