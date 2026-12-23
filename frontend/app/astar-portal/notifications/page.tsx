'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  Bell,
  CheckCheck,
  CreditCard,
  MessageSquareWarning,
  ShoppingCart,
  Star,
  Truck,
  UserPlus
} from 'lucide-react';
import { adminFetch } from '@/lib/adminApi';
import { useStore } from '@/context/StoreContext';
import { formatISTDate } from '@/lib/format';
import { AdminPagination } from '@/components/admin/AdminPagination';

const CATEGORIES = [
  { key: '', label: 'All Activity' },
  { key: 'order', label: 'Orders' },
  { key: 'payment', label: 'Payments' },
  { key: 'shipment', label: 'Shipments' },
  { key: 'customer', label: 'Customers' },
  { key: 'review', label: 'Reviews' },
  { key: 'complaint', label: 'Complaints' }
];

const CAT_META: Record<string, { badge: string; icon: React.ComponentType<{ className?: string }> }> = {
  order: { badge: 'bg-red-100 text-red-700 border-red-200', icon: ShoppingCart },
  payment: { badge: 'bg-emerald-100 text-emerald-700 border-emerald-200', icon: CreditCard },
  shipment: { badge: 'bg-sky-100 text-sky-700 border-sky-200', icon: Truck },
  customer: { badge: 'bg-purple-100 text-purple-700 border-purple-200', icon: UserPlus },
  review: { badge: 'bg-amber-100 text-amber-800 border-amber-200', icon: Star },
  complaint: { badge: 'bg-orange-100 text-orange-800 border-orange-200', icon: MessageSquareWarning },
  system: { badge: 'bg-stone-100 text-stone-700 border-stone-200', icon: Activity }
};

export default function AdminNotificationsPage() {
  const router = useRouter();
  const { showToast } = useStore();
  const [items, setItems] = useState<any[]>([]);
  const [category, setCategory] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const q = new URLSearchParams({
        channel: 'in_app',
        page: String(page),
        limit: String(limit)
      });
      if (category) q.set('category', category);
      if (unreadOnly) q.set('unreadOnly', 'true');
      const res = await adminFetch<{
        data: { items: any[]; unreadCount: number; pagination: { total: number; totalPages: number } };
      }>(`/ops/notifications?${q.toString()}`);
      setItems(res.data?.items || []);
      setUnreadCount(res.data?.unreadCount ?? 0);
      setTotal(res.data?.pagination?.total ?? 0);
      setTotalPages(res.data?.pagination?.totalPages ?? 1);
    } catch (err: any) {
      showToast(err.message || 'Could not load notifications', 'error');
    } finally {
      setLoading(false);
    }
  }, [category, unreadOnly, page, limit, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const markOneRead = async (item: any, navigate = false) => {
    if (!item.isRead) {
      await adminFetch(`/ops/notifications/${item._id}/read`, { method: 'PATCH' }).catch(() => {});
      window.dispatchEvent(new CustomEvent('astar:admin-alerts-refresh'));
      await load();
    }
    if (navigate && item.link) {
      router.push(item.link);
    }
  };

  const markAllRead = async () => {
    await adminFetch('/ops/notifications/read-all', {
      method: 'POST',
      body: JSON.stringify(category ? { category } : {})
    });
    window.dispatchEvent(new CustomEvent('astar:admin-alerts-refresh'));
    showToast('Notifications marked as read');
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold flex items-center gap-2.5">
            <Bell className="w-6 h-6 text-[#C5A46D]" /> Notification Center
            {unreadCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-red-600 text-white text-xs font-bold">
                {unreadCount} unread
              </span>
            )}
          </h1>
          <p className="text-xs text-[#6F675C] mt-1">
            Real-time log for new orders, payments, shipments, customer sign-ups, reviews, and complaints.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => {
              setPage(1);
              setUnreadOnly((v) => !v);
            }}
            className={`px-3.5 py-2.5 sm:py-2 rounded-full text-xs font-semibold border cursor-pointer text-center ${
              unreadOnly
                ? 'bg-red-600 text-white border-red-600'
                : 'bg-white text-[#171717] border-[#E9DFD0]'
            }`}
          >
            {unreadOnly ? 'Showing Unread Only' : 'Unread Only'}
          </button>
          <button
            type="button"
            disabled={unreadCount === 0}
            onClick={markAllRead}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-full bg-[#171717] text-[#FAF9F6] text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" /> Mark All Read
          </button>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => {
          const active = category === c.key;
          return (
            <button
              key={c.label}
              type="button"
              onClick={() => {
                setPage(1);
                setCategory(c.key);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#171717] text-[#C5A46D] border-[#171717]'
                  : 'bg-white text-[#555555] border-[#E9DFD0] hover:border-[#C5A46D]'
              }`}
            >
              {c.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="text-sm text-[#6F675C]">Loading activity...</div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-[#E9DFD0] rounded-2xl p-10 text-center text-sm text-[#6F675C]">
          No notifications found for this filter.
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {items.map((item) => {
              const meta = CAT_META[item.category] || CAT_META.system;
              const Icon = meta.icon;
              return (
                <div
                  key={item._id}
                  className={`bg-white border rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 transition-colors ${
                    !item.isRead ? 'border-[#E9DFD0] border-l-4 border-l-red-600' : 'border-[#E9DFD0]'
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${meta.badge}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {!item.isRead && <span className="w-2 h-2 rounded-full bg-red-600 shrink-0" />}
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${meta.badge}`}>
                          {item.category}
                        </span>
                        <span className="font-semibold text-sm text-[#171717]">{item.subject}</span>
                      </div>
                      <p className="text-xs text-[#555555] mt-1">{item.message}</p>
                      <p className="text-[11px] text-[#888888] mt-1">{formatISTDate(item.createdAt)}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!item.isRead && (
                      <button
                        type="button"
                        onClick={() => markOneRead(item, false)}
                        className="px-3 py-1.5 rounded-lg border border-[#E9DFD0] text-xs hover:bg-[#FAF9F6] cursor-pointer"
                      >
                        Mark Read
                      </button>
                    )}
                    {item.link && (
                      <button
                        type="button"
                        onClick={() => markOneRead(item, true)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#171717] text-[#C5A46D] text-xs font-semibold cursor-pointer"
                      >
                        Open →
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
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
            itemLabel="notifications"
          />
        </>
      )}
    </div>
  );
}
