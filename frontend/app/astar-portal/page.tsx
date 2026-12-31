'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, BarChart3, ChevronRight, IndianRupee, Package, ShoppingCart, Truck } from 'lucide-react';
import { adminFetch } from '@/lib/adminApi';
import { formatINR, formatISTDate } from '@/lib/format';
import { useClientPagination } from '@/hooks/useClientPagination';
import { AdminPagination } from '@/components/admin/AdminPagination';

export default function AdminDashboardPage() {
  const [summary, setSummary] = useState<any>(null);
  const [timeline, setTimeline] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<{ lowStock: any[]; outOfStock: any[] }>({ lowStock: [], outOfStock: [] });
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      adminFetch<{ data: any }>('/reports/dashboard'),
      adminFetch<{ data: any[] }>(`/reports/timeline?period=${period}`),
      adminFetch<{ data: { lowStock: any[]; outOfStock: any[] } }>('/inventory/alerts')
    ])
      .then(([dash, tl, al]) => {
        setSummary(dash.data);
        setTimeline(tl.data || []);
        setAlerts(al.data || { lowStock: [], outOfStock: [] });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [period]);

  const combinedAlerts = [
    ...alerts.outOfStock.map((i) => ({ ...i, _alertType: 'out' as const })),
    ...alerts.lowStock.map((i) => ({ ...i, _alertType: 'low' as const }))
  ];
  const alertPager = useClientPagination(combinedAlerts, 5);
  const recentOrderPager = useClientPagination<any>(summary?.recentOrders || [], 5);

  if (loading) return <div className="text-sm text-[#6F675C]">Loading dashboard...</div>;

  const k = summary?.kpis || {};
  const maxRev = Math.max(1, ...timeline.map((t) => t.revenue || 0));

  const kpiCards = [
    {
      label: 'Net Sales',
      value: formatINR(k.netRevenue),
      sub: `Shipping Collected: ${formatINR(k.shippingCollected)}`,
      icon: IndianRupee
    },
    {
      label: 'Gross Profit',
      value: formatINR(k.grossProfit),
      sub: `COGS: ${formatINR(k.costOfGoodsSold)}`,
      icon: BarChart3
    },
    {
      label: 'Net Profit',
      value: formatINR(k.netProfit),
      sub: `All Exp, Ship & Fees: ${formatINR(
        k.totalOperatingExpenses ??
          (k.paymentGatewayFees || 0) +
            (k.packagingExpenses || 0) +
            (k.shippingExpenses || 0) +
            (k.otherOperatingExpenses || 0)
      )}`,
      icon: BarChart3
    },
    { label: 'Total Orders', value: String(k.totalOrders || 0), sub: `Avg Order: ${formatINR(k.averageOrderValue)}`, icon: ShoppingCart },
    { label: 'Pending Shipments', value: String(k.pendingShipments || 0), sub: `Pending Pay: ${k.pendingPayments || 0}`, icon: Truck },
    { label: 'Low / Out of Stock', value: `${k.lowStockCount || 0} / ${k.outOfStockCount || 0}`, sub: `Units Sold: ${k.totalProductsSold || 0}`, icon: Package }
  ];

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <p className="text-[11px] sm:text-xs uppercase tracking-[0.22em] text-[#9E7E49] font-semibold">Business Overview</p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold">Dashboard</h1>
        </div>
        <div className="grid grid-cols-2 sm:flex gap-2 w-full sm:w-auto">
          <Link href="/astar-portal/orders" className="px-4 py-2.5 sm:py-2 rounded-full bg-[#171717] text-[#FAF9F6] text-xs font-semibold text-center whitespace-nowrap">
            Manage Orders
          </Link>
          <Link href="/astar-portal/purchases" className="px-4 py-2.5 sm:py-2 rounded-full border border-[#D4C6B2] bg-white text-xs font-semibold text-center whitespace-nowrap">
            Add Purchase
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="bg-white border border-[#E9DFD0] rounded-2xl p-4 sm:p-5 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs uppercase tracking-wider text-[#6F675C] font-semibold">{card.label}</p>
                <p className="text-xl sm:text-2xl font-bold text-[#171717] mt-1 tabular-nums">{card.value}</p>
                <p className="text-xs text-[#8B7D6B] mt-1">{card.sub}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0] shrink-0">
                <Icon className="w-4 h-4 text-[#C5A46D]" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Interactive Revenue & Profit Chart */}
      <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="font-display text-2xl font-semibold">Revenue vs. Gross Profit</h2>
            <p className="text-xs text-[#6F675C]">Excludes failed, cancelled, and refunded orders</p>
          </div>
          <div className="flex gap-1.5">
            {(['daily', 'weekly', 'monthly'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1 rounded-full text-xs capitalize border ${
                  period === p ? 'bg-[#171717] text-[#FAF9F6] border-[#171717]' : 'border-[#E9DFD0]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {timeline.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#6F675C]">
            No paid orders in this period yet. Sales and profit charts will update automatically once orders come in.
          </div>
        ) : (
          <div className="flex items-end gap-3 h-52 pt-4 overflow-x-auto">
            {timeline.map((b) => {
              const revHeight = Math.max(8, Math.round((b.revenue / maxRev) * 160));
              const profHeight = Math.max(4, Math.round((Math.max(0, b.grossProfit) / maxRev) * 160));
              return (
                <div key={b.bucket} className="flex flex-col items-center gap-1.5 min-w-[56px]">
                  <div className="flex items-end gap-1 h-40">
                    <div
                      title={`Revenue: ${formatINR(b.revenue)}`}
                      style={{ height: `${revHeight}px` }}
                      className="w-4 rounded-t bg-[#171717]"
                    />
                    <div
                      title={`Gross Profit: ${formatINR(b.grossProfit)}`}
                      style={{ height: `${profHeight}px` }}
                      className="w-4 rounded-t bg-[#C5A46D]"
                    />
                  </div>
                  <span className="text-[10px] text-[#6F675C]">{b.bucket}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Low Stock Alerts & Recent Orders */}
      <div className="grid lg:grid-cols-2 gap-4 sm:gap-6">
        <div className="space-y-3">
          <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4 sm:p-6">
            <h2 className="font-display text-2xl font-semibold mb-4 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" /> Stock Alerts
            </h2>
            {combinedAlerts.length === 0 ? (
              <p className="text-xs text-emerald-700">All perfume size variants have healthy stock levels.</p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {alertPager.paginatedItems.map((i) => (
                  <div
                    key={i._id}
                    className={`flex justify-between p-2.5 rounded-lg border ${
                      i._alertType === 'out' ? 'bg-red-50 border-red-200' : 'bg-amber-50 border-amber-200'
                    }`}
                  >
                    <span>{i.product?.name} ({i.variant?.sizeLabel})</span>
                    {i._alertType === 'out' ? (
                      <span className="font-bold text-red-700">OUT OF STOCK</span>
                    ) : (
                      <span className="font-bold text-amber-800">{i.quantityOnHand} left</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
          {combinedAlerts.length > 5 && (
            <AdminPagination
              page={alertPager.page}
              totalPages={alertPager.totalPages}
              totalItems={alertPager.totalItems}
              limit={alertPager.limit}
              onPageChange={alertPager.setPage}
              itemLabel="alerts"
            />
          )}
        </div>

        <div className="space-y-3">
          <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-2xl font-semibold">Recent Orders</h2>
              <Link href="/astar-portal/orders" className="group inline-flex items-center gap-0.5 text-xs font-medium text-[#111111] hover:text-[#8A6A34] transition-colors">
                View All <ChevronRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            </div>
            {(summary?.recentOrders || []).length === 0 ? (
              <p className="text-xs text-[#6F675C]">No customer orders yet.</p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {recentOrderPager.paginatedItems.map((o: any) => (
                  <div key={o._id} className="flex items-center justify-between p-2.5 rounded-lg bg-[#FAF9F6] border border-[#E9DFD0]">
                    <div>
                      <p className="font-semibold">{o.orderNumber}</p>
                      <p className="text-[#6F675C]">{o.shippingAddress?.fullName} • {formatISTDate(o.placedAt)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">{formatINR(o.totalAmount)}</p>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-[#E9DFD0]">{o.orderStatus}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          {(summary?.recentOrders || []).length > 5 && (
            <AdminPagination
              page={recentOrderPager.page}
              totalPages={recentOrderPager.totalPages}
              totalItems={recentOrderPager.totalItems}
              limit={recentOrderPager.limit}
              onPageChange={recentOrderPager.setPage}
              itemLabel="recent orders"
            />
          )}
        </div>
      </div>
    </div>
  );
}
