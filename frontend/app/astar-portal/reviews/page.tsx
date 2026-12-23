'use client';

import React, { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/adminApi';
import { useStore } from '@/context/StoreContext';
import { AdminPagination } from '@/components/admin/AdminPagination';

export default function AdminReviewsPage() {
  const { showToast } = useStore();
  const [reviews, setReviews] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const load = (targetPage = page, targetLimit = limit) =>
    adminFetch<{ data: { items: any[]; pagination?: { total: number; totalPages: number } } }>(
      `/reviews/admin?page=${targetPage}&limit=${targetLimit}`
    ).then((r) => {
      setReviews(r.data?.items || []);
      setTotal(r.data?.pagination?.total ?? (r.data?.items?.length || 0));
      setTotalPages(r.data?.pagination?.totalPages ?? 1);
    });

  useEffect(() => {
    load(page, limit).catch(() => {});
  }, [page, limit]);

  const toggle = async (r: any) => {
    try {
      await adminFetch(`/reviews/${r._id}/moderate`, {
        method: 'PATCH',
        body: JSON.stringify({ isApproved: !r.isApproved })
      });
      showToast('Review visibility updated');
      load(page, limit);
    } catch (err: any) {
      showToast(err.message || 'Error', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-semibold">Customer Reviews Moderation</h1>
      {reviews.length === 0 ? (
        <div className="bg-white border border-[#E9DFD0] rounded-2xl p-8 text-sm text-[#6F675C]">No reviews submitted yet.</div>
      ) : (
        <>
          <div className="space-y-3">
            {reviews.map((r) => (
              <div key={r._id} className="bg-white border border-[#E9DFD0] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                <div className="min-w-0">
                  <p className="font-bold">{r.product?.name} — {r.rating}★ by {r.authorName}</p>
                  <p className="text-[#4A443B] mt-1">{r.comment}</p>
                </div>
                <button type="button" onClick={() => toggle(r)} className="px-3 py-1.5 rounded-full border border-[#E9DFD0] font-semibold cursor-pointer shrink-0">
                  {r.isApproved ? 'Hide' : 'Approve'}
                </button>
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
            itemLabel="reviews"
          />
        </>
      )}
    </div>
  );
}
