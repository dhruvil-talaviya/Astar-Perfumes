'use client';

import React, { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/adminApi';
import { useStore } from '@/context/StoreContext';
import { LuxurySelect } from '@/components/ui/LuxurySelect';
import { AdminPagination } from '@/components/admin/AdminPagination';

export default function AdminComplaintsPage() {
  const { showToast } = useStore();
  const [complaints, setComplaints] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const load = (targetPage = page, targetLimit = limit, targetStatus = statusFilter) => {
    const q = new URLSearchParams({ page: String(targetPage), limit: String(targetLimit) });
    if (targetStatus) q.set('status', targetStatus);
    return adminFetch<{ data: { items: any[]; pagination?: { total: number; totalPages: number } } }>(
      `/ops/complaints?${q.toString()}`
    ).then((r) => {
      setComplaints(r.data?.items || []);
      setTotal(r.data?.pagination?.total ?? (r.data?.items?.length || 0));
      setTotalPages(r.data?.pagination?.totalPages ?? 1);
    });
  };

  useEffect(() => {
    load(page, limit, statusFilter).catch(() => {});
  }, [page, limit, statusFilter]);

  const updateStatus = async (id: string, status: string) => {
    try {
      await adminFetch(`/ops/complaints/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      showToast(`Claim updated to ${status}`);
      load(page, limit, statusFilter);
    } catch (err: any) {
      showToast(err.message || 'Update failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">No-Return Policy Exception Claims</h1>
        <LuxurySelect
          value={statusFilter}
          onChange={(val) => {
            setStatusFilter(val);
            setPage(1);
          }}
          align="right"
          className="min-w-[175px]"
          options={[
            { value: '', label: 'All Claims' },
            ...['open', 'under_review', 'approved_replacement', 'approved_refund', 'rejected', 'resolved'].map((s) => ({
              value: s,
              label: s.replace('_', ' ')
            }))
          ]}
        />
      </div>

      {complaints.length === 0 ? (
        <div className="bg-white border border-[#E9DFD0] rounded-2xl p-8 text-sm text-[#6F675C]">No customer claims submitted.</div>
      ) : (
        <>
          <div className="space-y-3">
            {complaints.map((c) => (
              <div key={c._id} className="bg-white border border-[#E9DFD0] rounded-2xl p-5 text-xs space-y-2">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <p className="font-bold text-sm">{c.ticketNumber} — Order {c.orderNumber}</p>
                  <LuxurySelect
                    value={c.status}
                    onChange={(val) => updateStatus(c._id, val)}
                    align="right"
                    className="min-w-[180px]"
                    options={['open', 'under_review', 'approved_replacement', 'approved_refund', 'rejected', 'resolved'].map((s) => ({
                      value: s,
                      label: s.replace('_', ' ')
                    }))}
                  />
                </div>
                <p><strong>Issue:</strong> {c.issueType} • <strong>Customer:</strong> {c.customerName} ({c.customerEmail})</p>
                <p className="text-[#4A443B]">{c.description}</p>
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
            itemLabel="claims"
          />
        </>
      )}
    </div>
  );
}
