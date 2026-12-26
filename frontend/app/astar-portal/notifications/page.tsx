'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  Bell,
  BellRing,
  CheckCheck,
  CheckCircle2,
  CreditCard,
  MessageSquareWarning,
  Send,
  ShoppingCart,
  Smartphone,
  Star,
  Trash2,
  Truck,
  UserPlus
} from 'lucide-react';
import { adminFetch } from '@/lib/adminApi';
import { useStore } from '@/context/StoreContext';
import { formatISTDate } from '@/lib/format';
import { AdminPagination } from '@/components/admin/AdminPagination';
import {
  ADMIN_PUSH_CATEGORY_OPTIONS,
  disableAdminDevicePush,
  enableAdminDevicePush,
  fetchAdminPushStatus,
  getCurrentBrowserPushEndpoint,
  getPushEnvironmentInfo,
  sendAdminDeviceTestPush,
  updateAdminDevicePushCategories
} from '@/lib/adminPush';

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

  const [pushLoading, setPushLoading] = useState(true);
  const [pushBusy, setPushBusy] = useState(false);
  const [currentEndpoint, setCurrentEndpoint] = useState<string | null>(null);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushDevices, setPushDevices] = useState<
    Array<{
      _id: string;
      endpoint: string;
      deviceLabel: string;
      categories: string[];
      lastSuccessAt?: string | null;
      lastError?: string;
      updatedAt?: string;
    }>
  >([]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>(['order', 'payment']);
  const [pushEnv, setPushEnv] = useState(() => getPushEnvironmentInfo());

  const loadPushStatus = useCallback(async () => {
    try {
      setPushLoading(true);
      const envInfo = getPushEnvironmentInfo();
      setPushEnv(envInfo);
      const endpoint = await getCurrentBrowserPushEndpoint();
      setCurrentEndpoint(endpoint);
      const data = await fetchAdminPushStatus(endpoint);
      setPushDevices(data.devices || []);
      setPushSubscribed(Boolean(data.isCurrentDeviceSubscribed));
      if (data.currentDevice?.categories?.length) {
        setSelectedCategories(data.currentDevice.categories);
      }
    } catch {
      // ignore initial push status load error
    } finally {
      setPushLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPushStatus();
  }, [loadPushStatus]);

  const handleEnableMobileAlerts = async () => {
    try {
      setPushBusy(true);
      await enableAdminDevicePush(selectedCategories);
      showToast('Mobile order alerts enabled on this device');
      await loadPushStatus();
      window.dispatchEvent(new CustomEvent('astar:admin-push-updated'));
    } catch (err: any) {
      showToast(err.message || 'Could not enable mobile alerts', 'error');
      setPushEnv(getPushEnvironmentInfo());
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisableMobileAlerts = async (endpointToRemove?: string) => {
    try {
      setPushBusy(true);
      await disableAdminDevicePush(endpointToRemove);
      showToast(endpointToRemove ? 'Device removed from alerts' : 'Alerts disabled on this device');
      await loadPushStatus();
      window.dispatchEvent(new CustomEvent('astar:admin-push-updated'));
    } catch (err: any) {
      showToast(err.message || 'Could not disable mobile alerts', 'error');
    } finally {
      setPushBusy(false);
    }
  };

  const handleToggleCategory = async (categoryKey: string) => {
    const exists = selectedCategories.includes(categoryKey);
    const next = exists
      ? selectedCategories.filter((c) => c !== categoryKey)
      : [...selectedCategories, categoryKey];
    if (next.length === 0) {
      showToast('Keep at least one alert category selected', 'error');
      return;
    }
    setSelectedCategories(next);
    if (pushSubscribed && currentEndpoint) {
      try {
        setPushBusy(true);
        await updateAdminDevicePushCategories(currentEndpoint, next);
        showToast('Alert preferences updated');
        await loadPushStatus();
      } catch (err: any) {
        showToast(err.message || 'Failed to update preferences', 'error');
      } finally {
        setPushBusy(false);
      }
    }
  };

  const handleSendTestPush = async () => {
    try {
      setPushBusy(true);
      const res = await sendAdminDeviceTestPush(currentEndpoint || undefined);
      if (res.sentCount > 0) {
        showToast(`Test notification sent to ${res.sentCount} device(s)`);
      } else {
        showToast('Could not deliver test alert. Check device browser permission.', 'error');
      }
      await loadPushStatus();
    } catch (err: any) {
      showToast(err.message || 'Failed to send test alert', 'error');
    } finally {
      setPushBusy(false);
    }
  };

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

      {/* Admin-Only Mobile & Background Push Alerts */}
      <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#171717] text-[#C5A46D] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-semibold text-[#171717]">
                  Admin Mobile Order Alerts (Background Push)
                </h2>
                {pushSubscribed ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                    <CheckCircle2 className="w-3 h-3" /> Active on This Device
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                    Not Enabled Here
                  </span>
                )}
              </div>
              <p className="text-xs text-[#6F675C] mt-1">
                Receive instant notifications on your phone &amp; desktop for new orders even when the browser or website is closed. Strictly limited to signed-in Admin accounts.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!pushLoading && !pushSubscribed && !pushEnv.needsHomeScreenForIOS && pushEnv.supported && (
              <button
                type="button"
                disabled={pushBusy}
                onClick={handleEnableMobileAlerts}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#171717] text-[#C5A46D] text-xs font-semibold hover:bg-[#2A2621] disabled:opacity-60 cursor-pointer"
              >
                <BellRing className="w-3.5 h-3.5" />
                {pushBusy ? 'Enabling...' : 'Enable Alerts on This Device'}
              </button>
            )}
            {pushSubscribed && (
              <>
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={handleSendTestPush}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#C5A46D] text-[#171717] bg-[#FAF7F0] hover:bg-[#F3ECE0] text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 text-[#9E7E49]" />
                  {pushBusy ? 'Sending...' : 'Send Test Alert'}
                </button>
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={() => handleDisableMobileAlerts()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  Turn Off Here
                </button>
              </>
            )}
          </div>
        </div>

        {pushEnv.needsHomeScreenForIOS && (
          <div className="rounded-xl bg-[#FAF7F0] border border-[#C5A46D]/50 px-4 py-3 text-xs text-[#3D362B] space-y-1">
            <p className="font-semibold text-[#171717]">iPhone / iPad Setup Required:</p>
            <p>
              Apple iOS delivers background web notifications only after adding the Admin Portal to your Home Screen:
              tap the Safari <strong>Share</strong> icon → choose <strong>&ldquo;Add to Home Screen&rdquo;</strong> → open <strong>ASTAR Admin</strong> from your Home Screen and tap <strong>Enable Alerts</strong>.
            </p>
          </div>
        )}

        {!pushEnv.needsHomeScreenForIOS && pushEnv.permission === 'denied' && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
            Browser notification permission is currently blocked for this site. Allow notifications in your browser site settings and tap <strong>Enable Alerts on This Device</strong> again.
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {ADMIN_PUSH_CATEGORY_OPTIONS.map((opt) => {
            const checked = selectedCategories.includes(opt.key);
            return (
              <button
                key={opt.key}
                type="button"
                disabled={pushBusy}
                onClick={() => handleToggleCategory(opt.key)}
                className={`text-left rounded-xl border px-3 py-2.5 transition-colors cursor-pointer ${
                  checked
                    ? 'border-[#C5A46D] bg-[#FAF7F0]'
                    : 'border-[#EAE4D9] bg-white hover:bg-[#FAF9F6]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#171717]">{opt.label}</span>
                  <span
                    className={`w-4 h-4 rounded flex items-center justify-center text-[10px] font-bold ${
                      checked ? 'bg-[#171717] text-[#C5A46D]' : 'border border-[#D5CCC0] text-transparent'
                    }`}
                  >
                    ✓
                  </span>
                </div>
                <p className="text-[11px] text-[#6F675C] mt-0.5 leading-snug">{opt.description}</p>
              </button>
            );
          })}
        </div>

        {pushDevices.length > 0 && (
          <div className="pt-2 border-t border-[#F2EDE4]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6F675C] mb-2">
              Connected Admin Devices ({pushDevices.length})
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {pushDevices.map((dev) => {
                const isThisDevice = dev.endpoint === currentEndpoint;
                return (
                  <div
                    key={dev._id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#EAE4D9] px-3 py-2 text-xs bg-[#FCFBF8]"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#171717] truncate">
                        {dev.deviceLabel}{' '}
                        {isThisDevice && (
                          <span className="text-[10px] font-semibold text-emerald-700 ml-1">(This device)</span>
                        )}
                      </p>
                      <p className="text-[11px] text-[#777777] truncate">
                        Alerts: {(dev.categories || []).join(', ')}
                        {dev.lastSuccessAt ? ` · Last delivered ${formatISTDate(dev.lastSuccessAt)}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={pushBusy}
                      onClick={() => handleDisableMobileAlerts(dev.endpoint)}
                      title="Remove device"
                      className="p-1.5 rounded-lg text-[#888888] hover:text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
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
