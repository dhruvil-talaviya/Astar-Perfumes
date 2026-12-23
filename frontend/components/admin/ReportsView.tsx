'use client';

import React, { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/adminApi';
import { formatINR } from '@/lib/format';
import { useClientPagination } from '@/hooks/useClientPagination';
import { AdminPagination } from '@/components/admin/AdminPagination';

export function ReportsView({ title, focusTab = 'pnl' }: { title: string; focusTab?: 'sales' | 'pnl' | 'reports' }) {
  const [summary, setSummary] = useState<any>(null);
  const [timeline, setTimeline] = useState<any[]>([]);
  const [detailed, setDetailed] = useState<any>(null);
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('daily');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const timelinePager = useClientPagination(timeline, 10);
  const brandPager = useClientPagination<any>(detailed?.brandWise || [], 10);
  const sizePager = useClientPagination<any>(detailed?.sizeWise || [], 10);

  const load = async () => {
    const q = new URLSearchParams();
    if (startDate) q.set('startDate', startDate);
    if (endDate) q.set('endDate', endDate);
    const [dash, tl, det] = await Promise.all([
      adminFetch<{ data: any }>(`/reports/dashboard?${q.toString()}`),
      adminFetch<{ data: any[] }>(`/reports/timeline?period=${period}&${q.toString()}`),
      adminFetch<{ data: any }>(`/reports/detailed?${q.toString()}`)
    ]);
    setSummary(dash.data);
    setTimeline(tl.data || []);
    setDetailed(det.data);
  };

  useEffect(() => {
    load().catch(() => {});
  }, [period]);

  const k = summary?.kpis || {};

  return (
    <div className="space-y-6" data-focus-tab={focusTab}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-[#9E7E49] font-semibold">Financial Reports</p>
          <h1 className="font-display text-3xl font-semibold">{title}</h1>
        </div>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 text-xs w-full sm:w-auto">
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full sm:w-auto px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" />
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full sm:w-auto px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white" />
          <button type="button" onClick={load} className="col-span-2 sm:w-auto px-4 py-2.5 sm:py-2 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold cursor-pointer">Apply Range</button>
        </div>
      </div>

      {/* P&L Waterfall */}
      <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4 sm:p-6">
        <h2 className="font-display text-2xl font-semibold mb-4">Profit &amp; Loss Statement</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0]"><p className="text-[#6F675C]">Net Sales (Excl. Cancelled/Refunded)</p><p className="text-xl font-bold mt-1">{formatINR(k.netRevenue)}</p></div>
          <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0]"><p className="text-[#6F675C]">Cost of Goods Sold (COGS)</p><p className="text-xl font-bold mt-1">{formatINR(k.costOfGoodsSold)}</p></div>
          <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0]"><p className="text-[#6F675C]">Gross Profit (Net Sales - COGS)</p><p className="text-xl font-bold text-emerald-700 mt-1">{formatINR(k.grossProfit)}</p></div>
          <div className="p-4 rounded-xl bg-[#171717] text-[#FAF9F6]"><p className="text-[#C5A46D]">Net Profit (After OpEx &amp; Fees)</p><p className="text-xl font-bold mt-1">{formatINR(k.netProfit)}</p></div>
        </div>
        <div className="mt-4 grid sm:grid-cols-4 gap-3 text-xs text-[#6F675C]">
          <div>Razorpay Fees: <strong>{formatINR(k.paymentGatewayFees)}</strong></div>
          <div>Packaging Costs: <strong>{formatINR(k.packagingExpenses)}</strong></div>
          <div>Shipping Expenses: <strong>{formatINR(k.shippingExpenses)}</strong></div>
          <div>Operating Expenses: <strong>{formatINR(k.otherOperatingExpenses)}</strong></div>
        </div>
      </div>

      {/* Period Timeline */}
      <div className="space-y-3">
        <div className="bg-white border border-[#E9DFD0] rounded-2xl p-6 overflow-x-auto">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="font-display text-2xl font-semibold">Sales Breakdown ({period})</h2>
            <div className="flex flex-wrap gap-1.5">
              {(['daily', 'weekly', 'monthly', 'yearly'] as const).map((p) => (
                <button key={p} type="button" onClick={() => setPeriod(p)} className={`px-3 py-1 rounded-full text-xs capitalize border cursor-pointer ${period === p ? 'bg-[#171717] text-white border-[#171717]' : 'border-[#E9DFD0]'}`}>{p}</button>
              ))}
            </div>
          </div>
          {timeline.length === 0 ? (
            <p className="text-xs text-[#6F675C]">No successful transactions in this range.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E9DFD0] text-[#6F675C]"><tr><th className="py-2 pr-3">Period</th><th className="py-2 pr-3">Orders</th><th className="py-2 pr-3">Revenue</th><th className="py-2 pr-3">COGS</th><th className="py-2">Gross Profit</th></tr></thead>
              <tbody>
                {timelinePager.paginatedItems.map((row) => (
                  <tr key={row.bucket} className="border-b border-[#F2ECE1]">
                    <td className="py-2 pr-3 font-medium">{row.bucket}</td>
                    <td className="py-2 pr-3">{row.orders}</td>
                    <td className="py-2 pr-3">{formatINR(row.revenue)}</td>
                    <td className="py-2 pr-3">{formatINR(row.cogs)}</td>
                    <td className="py-2 font-semibold text-emerald-700">{formatINR(row.grossProfit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {timeline.length > 0 && (
          <AdminPagination
            page={timelinePager.page}
            totalPages={timelinePager.totalPages}
            totalItems={timelinePager.totalItems}
            limit={timelinePager.limit}
            onPageChange={timelinePager.setPage}
            onLimitChange={timelinePager.setLimit}
            itemLabel="periods"
          />
        )}
      </div>

      {/* Multi-dimension tables */}
      {detailed && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            <div className="bg-white border border-[#E9DFD0] rounded-2xl p-5 overflow-x-auto">
              <h3 className="font-display text-xl font-semibold mb-3">Brand-Wise Sales &amp; Profit</h3>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E9DFD0] text-[#6F675C]"><tr><th className="py-2 pr-3">Brand</th><th className="py-2 pr-3">Units</th><th className="py-2 pr-3">Revenue</th><th className="py-2">Profit</th></tr></thead>
                <tbody>
                  {brandPager.paginatedItems.map((b: any) => (
                    <tr key={b._id} className="border-b border-[#F2ECE1]">
                      <td className="py-2 pr-3 font-semibold">{b._id}</td>
                      <td className="py-2 pr-3">{b.unitsSold}</td>
                      <td className="py-2 pr-3">{formatINR(b.revenue)}</td>
                      <td className="py-2 text-emerald-700 font-semibold">{formatINR(b.profit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {(detailed.brandWise || []).length > 0 && (
              <AdminPagination
                page={brandPager.page}
                totalPages={brandPager.totalPages}
                totalItems={brandPager.totalItems}
                limit={brandPager.limit}
                onPageChange={brandPager.setPage}
                itemLabel="brands"
              />
            )}
          </div>

          <div className="space-y-3">
            <div className="bg-white border border-[#E9DFD0] rounded-2xl p-5 overflow-x-auto">
              <h3 className="font-display text-xl font-semibold mb-3">Size-Wise Performance</h3>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E9DFD0] text-[#6F675C]"><tr><th className="py-2 pr-3">Size</th><th className="py-2 pr-3">Units</th><th className="py-2 pr-3">Revenue</th><th className="py-2">Profit</th></tr></thead>
                <tbody>
                  {sizePager.paginatedItems.map((s: any) => (
                    <tr key={s._id} className="border-b border-[#F2ECE1]">
                      <td className="py-2 pr-3 font-semibold">{s._id}</td>
                      <td className="py-2 pr-3">{s.unitsSold}</td>
                      <td className="py-2 pr-3">{formatINR(s.revenue)}</td>
                      <td className="py-2 text-emerald-700 font-semibold">{formatINR(s.profit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {(detailed.sizeWise || []).length > 0 && (
              <AdminPagination
                page={sizePager.page}
                totalPages={sizePager.totalPages}
                totalItems={sizePager.totalItems}
                limit={sizePager.limit}
                onPageChange={sizePager.setPage}
                itemLabel="sizes"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
