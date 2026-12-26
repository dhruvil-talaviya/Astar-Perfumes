'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  Boxes,
  Building2,
  CheckCheck,
  ClipboardList,
  CreditCard,
  FileSpreadsheet,
  FolderTree,
  LayoutDashboard,
  Layers,
  LogOut,
  Mail,
  Menu,
  MessageSquareWarning,
  Package,
  Percent,
  Receipt,
  Settings,
  ShoppingCart,
  Smartphone,
  Star,
  Store,
  TrendingUp,
  Truck,
  UserCheck,
  Users,
  Wallet,
  X
} from 'lucide-react';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { AdminLoginForm } from '@/components/admin/AdminLoginForm';
import { adminFetch } from '@/lib/adminApi';
import {
  enableAdminDevicePush,
  fetchAdminPushStatus,
  getCurrentBrowserPushEndpoint,
  getPushEnvironmentInfo
} from '@/lib/adminPush';
import { useStore } from '@/context/StoreContext';
import { formatISTDate } from '@/lib/format';

interface AdminNotificationItem {
  _id: string;
  category: string;
  subject: string;
  message: string;
  link?: string;
  isRead: boolean;
  createdAt: string;
}

const ADMIN_NAV = [
  { href: '/astar-portal', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/astar-portal/orders', label: 'Orders', icon: ShoppingCart },
  { href: '/astar-portal/notifications', label: 'Notifications', icon: Bell },
  { href: '/astar-portal/products', label: 'Products', icon: Package },
  { href: '/astar-portal/variants', label: 'Sizes & Pricing', icon: Layers },
  { href: '/astar-portal/brands', label: 'Brands', icon: Award },
  { href: '/astar-portal/categories', label: 'Categories', icon: FolderTree },
  { href: '/astar-portal/inventory', label: 'Inventory', icon: Boxes },
  { href: '/astar-portal/suppliers', label: 'Suppliers', icon: Building2 },
  { href: '/astar-portal/purchases', label: 'Purchases', icon: ClipboardList },
  { href: '/astar-portal/sales', label: 'Sales', icon: TrendingUp },
  { href: '/astar-portal/profit-loss', label: 'Profit & Loss', icon: BarChart3 },
  { href: '/astar-portal/customers', label: 'Customers', icon: Users },
  { href: '/astar-portal/coupons', label: 'Coupons', icon: Percent },
  { href: '/astar-portal/logistics', label: 'Shipping', icon: Truck },
  { href: '/astar-portal/messages', label: 'Messages', icon: Mail },
  { href: '/astar-portal/complaints', label: 'Claims', icon: MessageSquareWarning },
  { href: '/astar-portal/reviews', label: 'Reviews', icon: Star },
  { href: '/astar-portal/marketing', label: 'Emails & Logs', icon: Activity },
  { href: '/astar-portal/expenses', label: 'Expenses', icon: Wallet },
  { href: '/astar-portal/tax', label: 'Tax Settings', icon: Receipt },
  { href: '/astar-portal/reports', label: 'Reports', icon: FileSpreadsheet },
  { href: '/astar-portal/settings/website', label: 'Store Settings', icon: Settings },
  { href: '/astar-portal/settings/payment', label: 'Payments', icon: CreditCard },
  { href: '/astar-portal/settings/shipping', label: 'Delivery Rules', icon: Truck },
  { href: '/astar-portal/profile', label: 'Profile', icon: UserCheck },
  { href: '/astar-portal/audit-logs', label: 'Activity Logs', icon: Activity }
];

const CATEGORY_BADGES: Record<string, string> = {
  order: 'bg-red-100 text-red-700',
  payment: 'bg-emerald-100 text-emerald-700',
  shipment: 'bg-sky-100 text-sky-700',
  customer: 'bg-purple-100 text-purple-700',
  review: 'bg-amber-100 text-amber-800',
  complaint: 'bg-orange-100 text-orange-800',
  system: 'bg-stone-100 text-stone-700'
};

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { admin, adminLoading, logoutAdmin } = useAdminAuth();
  const { showToast } = useStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [notifications, setNotifications] = useState<AdminNotificationItem[]>([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [unreadOrderCount, setUnreadOrderCount] = useState(0);
  const [pushBannerMode, setPushBannerMode] = useState<'hidden' | 'enable' | 'ios_homescreen'>('hidden');
  const [pushEnabling, setPushEnabling] = useState(false);

  const prevCountsRef = useRef<{ notif: number; orders: number } | null>(null);
  const bellRef = useRef<HTMLDivElement>(null);

  const loadAlerts = useCallback(async () => {
    if (!admin) return;
    try {
      const res = await adminFetch<{
        data: {
          items: AdminNotificationItem[];
          unreadCount: number;
          unreadOrderCount: number;
        };
      }>('/ops/notifications?channel=in_app&page=1&limit=8');

      const nextNotif = res.data?.unreadCount ?? 0;
      const nextOrders = res.data?.unreadOrderCount ?? 0;

      if (prevCountsRef.current) {
        if (nextOrders > prevCountsRef.current.orders) {
          showToast(`New order received! (${nextOrders} unseen)`, 'info');
        } else if (nextNotif > prevCountsRef.current.notif && res.data?.items?.[0]) {
          showToast(res.data.items[0].subject || 'New admin activity', 'info');
        }
      }
      prevCountsRef.current = { notif: nextNotif, orders: nextOrders };
      setNotifications(res.data?.items || []);
      setUnreadNotifCount(nextNotif);
      setUnreadOrderCount(nextOrders);
    } catch {
      // silent background polling guard
    }
  }, [admin, showToast]);

  useEffect(() => {
    if (!admin) return;
    loadAlerts();
    const timer = window.setInterval(loadAlerts, 18000);
    const onRefresh = () => loadAlerts();
    window.addEventListener('astar:admin-alerts-refresh', onRefresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('astar:admin-alerts-refresh', onRefresh);
    };
  }, [admin, loadAlerts]);

  useEffect(() => {
    if (!admin) return;
    let active = true;
    const checkDevicePush = async () => {
      try {
        if (typeof window !== 'undefined' && window.localStorage.getItem('astar_admin_push_dismissed') === '1') {
          if (active) setPushBannerMode('hidden');
          return;
        }
        const envInfo = getPushEnvironmentInfo();
        if (envInfo.needsHomeScreenForIOS) {
          if (active) setPushBannerMode('ios_homescreen');
          return;
        }
        if (!envInfo.supported || envInfo.permission === 'denied') {
          if (active) setPushBannerMode('hidden');
          return;
        }
        const endpoint = await getCurrentBrowserPushEndpoint();
        const status = await fetchAdminPushStatus(endpoint);
        if (active) {
          setPushBannerMode(status.isCurrentDeviceSubscribed ? 'hidden' : 'enable');
        }
      } catch {
        // silent guard
      }
    };
    checkDevicePush();
    window.addEventListener('astar:admin-push-updated', checkDevicePush);
    return () => {
      active = false;
      window.removeEventListener('astar:admin-push-updated', checkDevicePush);
    };
  }, [admin]);

  useEffect(() => {
    setMobileMenuOpen(false);
    setBellOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  if (pathname === '/astar-portal/login') {
    return <>{children}</>;
  }

  if (adminLoading) {
    return (
      <div className="min-h-screen bg-[#111111] text-[#E9DFD0] flex items-center justify-center text-sm">
        Loading admin dashboard...
      </div>
    );
  }

  if (!admin) {
    return <AdminLoginForm />;
  }

  const handleAdminSignOut = async () => {
    await logoutAdmin();
    router.push('/astar-portal/login');
  };

  const handleNotificationClick = async (item: AdminNotificationItem) => {
    setBellOpen(false);
    if (!item.isRead) {
      await adminFetch(`/ops/notifications/${item._id}/read`, { method: 'PATCH' }).catch(() => {});
      loadAlerts();
    }
    if (item.link) {
      router.push(item.link);
    }
  };

  const markAllRead = async () => {
    await adminFetch('/ops/notifications/read-all', { method: 'POST', body: JSON.stringify({}) }).catch(() => {});
    loadAlerts();
  };

  const handleQuickEnablePush = async () => {
    try {
      setPushEnabling(true);
      await enableAdminDevicePush(['order', 'payment']);
      setPushBannerMode('hidden');
      showToast('Phone order alerts enabled!');
      window.dispatchEvent(new CustomEvent('astar:admin-push-updated'));
    } catch (err: any) {
      showToast(err.message || 'Could not enable phone alerts', 'error');
    } finally {
      setPushEnabling(false);
    }
  };

  const dismissPushBanner = () => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('astar_admin_push_dismissed', '1');
    }
    setPushBannerMode('hidden');
  };

  const activeNav = ADMIN_NAV.find((item) => item.href === pathname);

  return (
    <div className="min-h-screen bg-[#F7F4EE] flex flex-col lg:flex-row">
      <aside className="w-full lg:w-64 bg-[#171717] text-[#FAF9F6] shrink-0 lg:border-r border-b lg:border-b-0 border-[#2B2721] lg:sticky lg:top-0 lg:h-screen lg:flex lg:flex-col">
        <div className="p-4 sm:p-5 border-b border-[#2B2721] flex items-center justify-between gap-2">
          <Link href="/astar-portal/profile" onClick={() => setMobileMenuOpen(false)} className="min-w-0 group" title="Edit Admin Profile">
            <p className="text-[10px] uppercase tracking-[0.25em] text-[#C5A46D] font-semibold">ASTAR ADMIN</p>
            <p className="text-xs font-medium text-[#E9DFD0] group-hover:text-[#C5A46D] mt-0.5 truncate max-w-[140px] transition-colors">
              {admin.name}
            </p>
            <p className="text-[10px] text-[#9B9387]">
              Store Admin
              {activeNav ? <span className="lg:hidden"> • {activeNav.label}</span> : null}
            </p>
          </Link>
          <div className="flex items-center gap-1.5 shrink-0">
            <div ref={bellRef} className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((v) => !v)}
                aria-label="Admin Notification Center"
                title="Notification Center"
                className="relative w-9 h-9 inline-flex items-center justify-center rounded-lg bg-[#24211C] text-[#E9DFD0] hover:text-[#C5A46D] cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-red-600 text-white text-[9px] font-bold flex items-center justify-center">
                    {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="fixed left-3 right-3 top-[68px] lg:top-auto lg:absolute lg:left-0 lg:right-auto lg:mt-2 lg:w-80 bg-white text-[#171717] rounded-2xl border border-[#E8E3DA] shadow-2xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#F1EDE5] flex items-center justify-between bg-[#F8F6F1]">
                    <span className="text-xs font-semibold uppercase tracking-wider">Activity Alerts</span>
                    {unreadNotifCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#9E7E49] hover:underline cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#F5F1EA]">
                    {notifications.length === 0 ? (
                      <p className="p-5 text-center text-xs text-[#777777]">No notifications yet.</p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n._id}
                          type="button"
                          onClick={() => handleNotificationClick(n)}
                          className={`w-full text-left px-4 py-3 hover:bg-[#F8F6F1] transition-colors cursor-pointer flex items-start gap-2.5 ${
                            !n.isRead ? 'bg-red-50/40' : ''
                          }`}
                        >
                          <span
                            className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                              !n.isRead ? 'bg-red-600' : 'bg-transparent'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase ${
                                  CATEGORY_BADGES[n.category] || CATEGORY_BADGES.system
                                }`}
                              >
                                {n.category}
                              </span>
                              <span className="text-[10px] text-[#888888]">{formatISTDate(n.createdAt)}</span>
                            </div>
                            <p className="text-xs font-semibold text-[#111111] mt-1 line-clamp-1">{n.subject}</p>
                            <p className="text-[11px] text-[#666666] line-clamp-2">{n.message}</p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                  <Link
                    href="/astar-portal/notifications"
                    onClick={() => setBellOpen(false)}
                    className="block py-2.5 text-center text-xs font-semibold text-[#111111] bg-[#F8F6F1] border-t border-[#E8E3DA] hover:text-[#9E7E49]"
                  >
                    Open Full Notification Center →
                  </Link>
                </div>
              )}
            </div>

            <Link href="/" title="Open Customer Storefront" className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-[#24211C] text-[#C5A46D] hover:bg-[#322E27]">
              <Store className="w-4 h-4" />
            </Link>
            <button
              type="button"
              onClick={handleAdminSignOut}
              title="Sign out"
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-[#24211C] text-[#D6CFC4] hover:text-red-300 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle admin menu"
              className="lg:hidden w-9 h-9 inline-flex items-center justify-center rounded-lg bg-[#24211C] text-[#E9DFD0] hover:text-[#C5A46D] cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <nav className={`p-3 ${mobileMenuOpen ? 'grid' : 'hidden'} grid-cols-2 sm:grid-cols-3 lg:flex lg:flex-1 lg:flex-col gap-1.5 lg:gap-1 lg:overflow-y-auto max-h-[70vh] lg:max-h-none overflow-y-auto pb-5 lg:pb-16`}>
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            const badgeCount =
              item.href === '/astar-portal/orders'
                ? unreadOrderCount
                : item.href === '/astar-portal/notifications'
                ? unreadNotifCount
                : 0;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center justify-between gap-2 px-3 py-2.5 lg:py-2 rounded-xl lg:rounded-lg text-xs whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#C5A46D] text-[#171717] font-semibold'
                    : 'text-[#D6CFC4] bg-[#211E19] lg:bg-transparent hover:bg-[#24211C] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {badgeCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold leading-none shrink-0">
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="admin-portal-main flex-1 min-w-0 p-3.5 sm:p-6 lg:p-8 overflow-x-hidden">
        {pushBannerMode !== 'hidden' && pathname !== '/astar-portal/notifications' && (
          <div className="mb-4 rounded-xl border border-[#C5A46D]/60 bg-[#171717] text-[#FAF9F6] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0 text-xs">
              <Smartphone className="w-4 h-4 text-[#C5A46D] shrink-0" />
              {pushBannerMode === 'ios_homescreen' ? (
                <span>
                  On iPhone/iPad: tap <strong>Share → Add to Home Screen</strong> for instant background New Order notifications.
                </span>
              ) : (
                <span>
                  Turn on <strong>Admin Mobile Push Alerts</strong> to get notified on your phone when a new order arrives even with the site closed.
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {pushBannerMode === 'ios_homescreen' ? (
                <Link
                  href="/astar-portal/notifications"
                  className="px-3 py-1.5 rounded-lg bg-[#C5A46D] text-[#171717] text-[11px] font-semibold"
                >
                  Setup Guide
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={pushEnabling}
                  onClick={handleQuickEnablePush}
                  className="px-3 py-1.5 rounded-lg bg-[#C5A46D] text-[#171717] text-[11px] font-semibold hover:bg-[#D5B57D] disabled:opacity-60 cursor-pointer"
                >
                  {pushEnabling ? 'Enabling...' : 'Enable Phone Alerts'}
                </button>
              )}
              <button
                type="button"
                onClick={dismissPushBanner}
                aria-label="Dismiss phone alert prompt"
                className="p-1 text-[#9B9387] hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
