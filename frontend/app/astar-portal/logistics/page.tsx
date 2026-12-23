'use client';

import React, { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/adminApi';
import { useStore } from '@/context/StoreContext';
import { AdminPagination } from '@/components/admin/AdminPagination';

export default function AdminLogisticsPage() {
  const { showToast } = useStore();
  const [shipments, setShipments] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const load = (targetPage = page, targetLimit = limit) =>
    adminFetch<{ data: { items: any[]; pagination?: { total: number; totalPages: number } } }>(
      `/shipments?page=${targetPage}&limit=${targetLimit}`
    ).then((r) => {
      setShipments(r.data?.items || []);
      setTotal(r.data?.pagination?.total ?? (r.data?.items?.length || 0));
      setTotalPages(r.data?.pagination?.totalPages ?? 1);
    });

  useEffect(() => {
    load(page, limit).catch(() => {});
  }, [page, limit]);

  const sync = async (id: string) => {
    try {
      await adminFetch(`/shipments/${id}/sync`, { method: 'POST' });
      showToast('Tracking synced from Shiprocket');
      load(page, limit);
    } catch (err: any) {
      showToast(err.message || 'Sync failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-semibold">Shiprocket Logistics & AWB Tracking</h1>
      {shipments.length === 0 ? (
        <div className="bg-white border border-[#E9DFD0] rounded-2xl p-8 text-sm text-[#6F675C]">
          No shipments dispatched yet. Use &ldquo;Ship Now / AWB&rdquo; on any paid order in the Orders screen.
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {shipments.map((s) => (
              <div key={s._id} className="bg-white border border-[#E9DFD0] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-bold text-sm">{s.orderNumber}</p>
                  <p className="text-[#6F675C]">Courier: {s.courierName || 'N/A'} • AWB: <span className="font-mono">{s.awbCode || 'Pending'}</span></p>
                  {s.lastError && <p className="text-red-600 mt-1">Error: {s.lastError}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-full bg-[#E9DFD0] font-semibold">{s.currentStatus}</span>
                  {s.awbCode && (
                    <button type="button" onClick={() => sync(s._id)} className="px-3 py-1.5 rounded-full bg-[#171717] text-[#FAF9F6] cursor-pointer">
                      Sync Tracking
                    </button>
                  )}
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
            itemLabel="shipments"
          />
        </>
      )}
    </div>
  );
}
