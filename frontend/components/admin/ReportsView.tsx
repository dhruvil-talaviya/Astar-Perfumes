'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { adminFetch } from '@/lib/adminApi';
import { formatINR } from '@/lib/format';
import { useClientPagination } from '@/hooks/useClientPagination';
import { AdminPagination } from '@/components/admin/AdminPagination';

const EXPENSE_LABELS: Array<{ key: string; label: string }> = [
  { key: 'marketing', label: 'Marketing & Ads' },
  { key: 'rent_utilities', label: 'Rent & Utilities' },
  { key: 'salaries', label: 'Salaries' },
  { key: 'software', label: 'Software & Tools' },
  { key: 'other', label: 'Other Operating' }
];

export function ReportsView({ title, focusTab = 'pnl' }: { title: string; focusTab?: 'sales' | 'pnl' | 'reports' }) {
  const [summary, setSummary] = useState<any>(null);
  const [timeline, setTimeline] = useState<any[]>([]);
  const [detailed, setDetailed] = useState<any>(null);
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('daily');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);

  const timelinePager = useClientPagination(timeline, 10);
  const productPager = useClientPagination<any>(detailed?.productWise || [], 8);
  const brandPager = useClientPagination<any>(detailed?.brandWise || [], 8);
  const sizePager = useClientPagination<any>(detailed?.sizeWise || [], 8);
  const supplierPager = useClientPagination<any>(detailed?.supplierWise || [], 8);
  const couponPager = useClientPagination<any>(detailed?.couponPerformance || [], 8);

  const load = useCallback(async () => {
    try {
      setLoading(true);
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
    } finally {
      setLoading(false);
    }
  }, [period, startDate, endDate]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const k = summary?.kpis || {};
  const breakdown = k.expenseBreakdown || {};
  const totalIncome = Number(k.totalIncomeWithShipping ?? Number(k.netRevenue || 0) + Number(k.shippingCollected || 0));

  return (
    <div className="space-y-6" data-focus-tab={focusTab}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-[#9E7E49] font-semibold">Real Financial Data</p>
          <h1 className="font-display text-3xl font-semibold">{title}</h1>
        </div>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 text-xs w-full sm:w-auto">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full sm:w-auto px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full sm:w-auto px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white"
          />
          <button
            type="button"
            onClick={() => load()}
            className="col-span-2 sm:w-auto px-4 py-2.5 sm:py-2 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold cursor-pointer"
          >
            {loading ? 'Loading...' : 'Apply Range'}
          </button>
          {(startDate || endDate) && (
            <button
              type="button"
              onClick={() => {
                setStartDate('');
                setEndDate('');
              }}
              className="col-span-2 sm:w-auto px-3.5 py-2 rounded-full border border-[#E9DFD0] bg-white font-semibold cursor-pointer"
            >
              Reset Dates
            </button>
          )}
        </div>
      </div>

      {/* P&L Waterfall */}
      <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-semibold">Profit &amp; Loss Statement</h2>
          <Link
            href="/astar-portal/expenses"
            className="text-xs font-semibold text-[#9E7E49] hover:underline"
          >
            + Add Real Expense →
          </Link>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0]">
            <p className="text-[#6F675C]">Product Net Sales</p>
            <p className="text-xl font-bold mt-1">{formatINR(k.netRevenue)}</p>
            <p className="text-[11px] text-[#8B7D6B] mt-1">
              {k.totalOrders || 0} orders • Discounts: {formatINR(k.discounts)}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0]">
            <p className="text-[#6F675C]">Shipping (Collected vs Paid)</p>
            <p className="text-xl font-bold mt-1">{formatINR(k.shippingCollected)}</p>
            <p className={`text-[11px] mt-1 font-semibold ${(k.netShipping || 0) >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
              Paid: {formatINR(k.shippingExpenses)} • Net: {(k.netShipping || 0) >= 0 ? '+' : ''}
              {formatINR(k.netShipping)}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0]">
            <p className="text-[#6F675C]">Gross Profit (Sales − COGS)</p>
            <p className="text-xl font-bold text-emerald-700 mt-1">{formatINR(k.grossProfit)}</p>
            <p className="text-[11px] text-[#8B7D6B] mt-1">Product COGS: {formatINR(k.costOfGoodsSold)}</p>
          </div>
          <div className="p-4 rounded-xl bg-[#171717] text-[#FAF9F6]">
            <p className="text-[#C5A46D]">Real Net Profit</p>
            <p className={`text-xl font-bold mt-1 ${(k.netProfit || 0) < 0 ? 'text-red-400' : 'text-white'}`}>
              {formatINR(k.netProfit)}
            </p>
            <p className="text-[11px] text-[#B8AFA2] mt-1">
              Income {formatINR(totalIncome)} − Costs {formatINR(Number(k.costOfGoodsSold || 0) + Number(k.totalOperatingExpenses || 0))}
            </p>
          </div>
        </div>

        {/* All Real Expense & Order Cost Line Items */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-2 border-t border-[#F1ECE5] text-xs">
          <div className="p-3 rounded-xl bg-[#FCFBF8] border border-[#EAE4D9]">
            <p className="text-[#6F675C]">Courier &amp; Shipping Paid</p>
            <p className="font-bold text-sm mt-0.5">{formatINR(k.shippingExpenses)}</p>
            <p className="text-[10px] text-[#8B7D6B]">
              Order: {formatINR(k.orderShippingActual)} + Exp: {formatINR(breakdown.shipping)}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#FCFBF8] border border-[#EAE4D9]">
            <p className="text-[#6F675C]">Packaging Expenses</p>
            <p className="font-bold text-sm mt-0.5">{formatINR(k.packagingExpenses)}</p>
          </div>
          <div className="p-3 rounded-xl bg-[#FCFBF8] border border-[#EAE4D9]">
            <p className="text-[#6F675C]">Payment Gateway Fees</p>
            <p className="font-bold text-sm mt-0.5">{formatINR(k.paymentGatewayFees)}</p>
          </div>
          {EXPENSE_LABELS.map((item) => (
            <div key={item.key} className="p-3 rounded-xl bg-[#FCFBF8] border border-[#EAE4D9]">
              <p className="text-[#6F675C]">{item.label}</p>
              <p className="font-bold text-sm mt-0.5">{formatINR(breakdown[item.key])}</p>
            </div>
          ))}
          <div className="p-3 rounded-xl bg-[#FCFBF8] border border-[#EAE4D9]">
            <p className="text-[#6F675C]">Total OpEx &amp; Fees</p>
            <p className="font-bold text-sm text-red-700 mt-0.5">{formatINR(k.totalOperatingExpenses)}</p>
          </div>
          <div className="p-3 rounded-xl bg-[#FCFBF8] border border-[#EAE4D9]">
            <p className="text-[#6F675C]">GST / Tax Collected</p>
            <p className="font-bold text-sm mt-0.5">{formatINR(k.taxCollected)}</p>
          </div>
          <div className="p-3 rounded-xl bg-[#FCFBF8] border border-[#EAE4D9]">
            <p className="text-[#6F675C]">Stock Purchases (POs)</p>
            <p className="font-bold text-sm mt-0.5">{formatINR(k.totalPurchaseCost)}</p>
            <p className="text-[10px] text-[#8B7D6B]">Paid: {formatINR(k.totalPaidPurchases)}</p>
          </div>
          <div className="p-3 rounded-xl bg-[#FCFBF8] border border-[#EAE4D9]">
            <p className="text-[#6F675C]">Refunds / Retained Fees</p>
            <p className="font-bold text-sm mt-0.5">{formatINR(k.refunds)}</p>
            <p className="text-[10px] text-emerald-700">Retained: {formatINR(k.retainedFromCancellations)}</p>
          </div>
        </div>
      </div>

      {/* Period Timeline */}
      <div className="space-y-3">
        <div className="bg-white border border-[#E9DFD0] rounded-2xl p-6 overflow-x-auto">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="font-display text-2xl font-semibold">Sales, Shipping &amp; Net Profit ({period})</h2>
            <div className="flex flex-wrap gap-1.5">
              {(['daily', 'weekly', 'monthly', 'yearly'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`px-3 py-1 rounded-full text-xs capitalize border cursor-pointer ${
                    period === p ? 'bg-[#171717] text-white border-[#171717]' : 'border-[#E9DFD0]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
          {timeline.length === 0 ? (
            <p className="text-xs text-[#6F675C]">No transactions or logged expenses in this date range.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E9DFD0] text-[#6F675C]">
                <tr>
                  <th className="py-2 pr-3">Period</th>
                  <th className="py-2 pr-3">Orders</th>
                  <th className="py-2 pr-3">Product Sales</th>
                  <th className="py-2 pr-3">Shipping (+)</th>
                  <th className="py-2 pr-3">COGS (−)</th>
                  <th className="py-2 pr-3">Shipping &amp; Exp (−)</th>
                  <th className="py-2 pr-3">Gross Profit</th>
                  <th className="py-2">Net Profit</th>
                </tr>
              </thead>
              <tbody>
                {timelinePager.paginatedItems.map((row) => (
                  <tr key={row.bucket} className="border-b border-[#F2ECE1]">
                    <td className="py-2 pr-3 font-medium">{row.bucket}</td>
                    <td className="py-2 pr-3">{row.orders}</td>
                    <td className="py-2 pr-3">{formatINR(row.revenue)}</td>
                    <td className="py-2 pr-3">{formatINR(row.shippingCollected)}</td>
                    <td className="py-2 pr-3">{formatINR(row.cogs)}</td>
                    <td className="py-2 pr-3 text-red-700">{formatINR(row.totalExpenses)}</td>
                    <td className="py-2 pr-3 text-emerald-700 font-semibold">{formatINR(row.grossProfit)}</td>
                    <td className={`py-2 font-bold ${(row.netProfit || 0) >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                      {formatINR(row.netProfit)}
                    </td>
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
        <div className="space-y-6">
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="space-y-3">
              <div className="bg-white border border-[#E9DFD0] rounded-2xl p-5 overflow-x-auto">
                <h3 className="font-display text-xl font-semibold mb-3">Brand-Wise Sales &amp; Profit</h3>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E9DFD0] text-[#6F675C]">
                    <tr>
                      <th className="py-2 pr-3">Brand</th>
                      <th className="py-2 pr-3">Units</th>
                      <th className="py-2 pr-3">Revenue</th>
                      <th className="py-2">Profit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(detailed.brandWise || []).length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-4 text-[#6F675C]">No brand sales in this range.</td>
                      </tr>
                    ) : (
                      brandPager.paginatedItems.map((b: any) => (
                        <tr key={b._id} className="border-b border-[#F2ECE1]">
                          <td className="py-2 pr-3 font-semibold">{b._id}</td>
                          <td className="py-2 pr-3">{b.unitsSold}</td>
                          <td className="py-2 pr-3">{formatINR(b.revenue)}</td>
                          <td className="py-2 text-emerald-700 font-semibold">{formatINR(b.profit)}</td>
                        </tr>
                      ))
                    )}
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
                  <thead className="border-b border-[#E9DFD0] text-[#6F675C]">
                    <tr>
                      <th className="py-2 pr-3">Size</th>
                      <th className="py-2 pr-3">Units</th>
                      <th className="py-2 pr-3">Revenue</th>
                      <th className="py-2">Profit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(detailed.sizeWise || []).length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-4 text-[#6F675C]">No size breakdown in this range.</td>
                      </tr>
                    ) : (
                      sizePager.paginatedItems.map((s: any) => (
                        <tr key={s._id} className="border-b border-[#F2ECE1]">
                          <td className="py-2 pr-3 font-semibold">{s._id}</td>
                          <td className="py-2 pr-3">{s.unitsSold}</td>
                          <td className="py-2 pr-3">{formatINR(s.revenue)}</td>
                          <td className="py-2 text-emerald-700 font-semibold">{formatINR(s.profit)}</td>
                        </tr>
                      ))
                    )}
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

          {/* Product-Wise & Supplier Purchase Tables */}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="space-y-3">
              <div className="bg-white border border-[#E9DFD0] rounded-2xl p-5 overflow-x-auto">
                <h3 className="font-display text-xl font-semibold mb-3">Product-Wise Sales &amp; Margin</h3>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E9DFD0] text-[#6F675C]">
                    <tr>
                      <th className="py-2 pr-3">Perfume</th>
                      <th className="py-2 pr-3">Units</th>
                      <th className="py-2 pr-3">Revenue</th>
                      <th className="py-2">Profit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(detailed.productWise || []).length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-4 text-[#6F675C]">No product sales in this range.</td>
                      </tr>
                    ) : (
                      productPager.paginatedItems.map((p: any) => (
                        <tr key={String(p._id)} className="border-b border-[#F2ECE1]">
                          <td className="py-2 pr-3">
                            <p className="font-semibold">{p.productName}</p>
                            <p className="text-[10px] text-[#777777]">{p.brandName}</p>
                          </td>
                          <td className="py-2 pr-3">{p.unitsSold}</td>
                          <td className="py-2 pr-3">{formatINR(p.revenue)}</td>
                          <td className="py-2 text-emerald-700 font-semibold">{formatINR(p.profit)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {(detailed.productWise || []).length > 0 && (
                <AdminPagination
                  page={productPager.page}
                  totalPages={productPager.totalPages}
                  totalItems={productPager.totalItems}
                  limit={productPager.limit}
                  onPageChange={productPager.setPage}
                  itemLabel="products"
                />
              )}
            </div>

            <div className="space-y-3">
              <div className="bg-white border border-[#E9DFD0] rounded-2xl p-5 overflow-x-auto">
                <h3 className="font-display text-xl font-semibold mb-3">Supplier Purchases</h3>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E9DFD0] text-[#6F675C]">
                    <tr>
                      <th className="py-2 pr-3">Supplier</th>
                      <th className="py-2 pr-3">POs</th>
                      <th className="py-2 pr-3">Total</th>
                      <th className="py-2 pr-3">Paid</th>
                      <th className="py-2">Due</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(detailed.supplierWise || []).length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-4 text-[#6F675C]">No supplier purchase orders in this range.</td>
                      </tr>
                    ) : (
                      supplierPager.paginatedItems.map((sup: any) => (
                        <tr key={String(sup._id)} className="border-b border-[#F2ECE1]">
                          <td className="py-2 pr-3 font-semibold">{sup.companyName}</td>
                          <td className="py-2 pr-3">{sup.poCount}</td>
                          <td className="py-2 pr-3">{formatINR(sup.totalPurchased)}</td>
                          <td className="py-2 pr-3 text-emerald-700">{formatINR(sup.paidAmount)}</td>
                          <td className="py-2 text-amber-700 font-semibold">{formatINR(sup.outstandingAmount)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {(detailed.supplierWise || []).length > 0 && (
                <AdminPagination
                  page={supplierPager.page}
                  totalPages={supplierPager.totalPages}
                  totalItems={supplierPager.totalItems}
                  limit={supplierPager.limit}
                  onPageChange={supplierPager.setPage}
                  itemLabel="suppliers"
                />
              )}
            </div>
          </div>

          {/* Coupon Performance */}
          {(detailed.couponPerformance || []).length > 0 && (
            <div className="space-y-3">
              <div className="bg-white border border-[#E9DFD0] rounded-2xl p-5 overflow-x-auto">
                <h3 className="font-display text-xl font-semibold mb-3">Coupon Performance</h3>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E9DFD0] text-[#6F675C]">
                    <tr>
                      <th className="py-2 pr-3">Code</th>
                      <th className="py-2 pr-3">Uses</th>
                      <th className="py-2 pr-3">Discount Given</th>
                      <th className="py-2 pr-3">Attributed Sales</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {couponPager.paginatedItems.map((c: any) => (
                      <tr key={c._id} className="border-b border-[#F2ECE1]">
                        <td className="py-2 pr-3 font-mono font-bold">{c.code}</td>
                        <td className="py-2 pr-3">{c.usedCount || 0}</td>
                        <td className="py-2 pr-3">{formatINR(c.totalDiscountGiven)}</td>
                        <td className="py-2 pr-3">{formatINR(c.totalAttributedRevenue)}</td>
                        <td className="py-2">{c.isActive ? 'Active' : 'Inactive'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <AdminPagination
                page={couponPager.page}
                totalPages={couponPager.totalPages}
                totalItems={couponPager.totalItems}
                limit={couponPager.limit}
                onPageChange={couponPager.setPage}
                itemLabel="coupons"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
