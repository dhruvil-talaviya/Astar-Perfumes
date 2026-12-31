'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  CalendarCheck2,
  FileText,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Truck,
  XCircle
} from 'lucide-react';
import Link from 'next/link';
import { API_URL } from '@/lib/api';
import { adminFetch, getAdminAccessToken } from '@/lib/adminApi';
import { formatINR, formatISTDate } from '@/lib/format';
import { useStore } from '@/context/StoreContext';
import { AdminPagination } from '@/components/admin/AdminPagination';
import { LuxurySelect } from '@/components/ui/LuxurySelect';

const SHIPMENT_STATUSES = [
  'Pending Creation',
  'AWB Generated',
  'Ready to Ship',
  'Shipped',
  'In Transit',
  'Out for Delivery',
  'Delivered',
  'RTO',
  'Cancelled'
];

function getISTDateString(d: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
}

export default function AdminLogisticsPage() {
  const { showToast } = useStore();
  const [shipments, setShipments] = useState<any[]>([]);
  const [partnerStatus, setPartnerStatus] = useState<any>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState('');
  const [providerFilter, setProviderFilter] = useState('');
  const [courierFilter, setCourierFilter] = useState('');
  const [pickupPendingOnly, setPickupPendingOnly] = useState(false);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [totalAll, setTotalAll] = useState(0);
  const [pickupPendingCount, setPickupPendingCount] = useState(0);
  const [couriers, setCouriers] = useState<string[]>([]);

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const hasActiveFilters = Boolean(
    statusFilter ||
      providerFilter ||
      courierFilter ||
      pickupPendingOnly ||
      fromDate ||
      toDate ||
      appliedSearch
  );

  const load = useCallback(
    async (targetPage = page, targetLimit = limit) => {
      try {
        setLoading(true);
        const q = new URLSearchParams({
          page: String(targetPage),
          limit: String(targetLimit)
        });
        if (statusFilter) q.set('status', statusFilter);
        if (providerFilter) q.set('provider', providerFilter);
        if (courierFilter) q.set('courier', courierFilter);
        if (pickupPendingOnly) q.set('pickupPending', 'true');
        if (fromDate) q.set('fromDate', fromDate);
        if (toDate) q.set('toDate', toDate);
        if (appliedSearch) q.set('search', appliedSearch);

        const r = await adminFetch<{
          data: {
            items: any[];
            pagination?: { total: number; totalPages: number };
            statusCounts?: Record<string, number>;
            totalAll?: number;
            pickupPendingCount?: number;
            couriers?: string[];
          };
        }>(`/shipments?${q.toString()}`);

        setShipments(r.data?.items || []);
        setTotal(r.data?.pagination?.total ?? (r.data?.items?.length || 0));
        setTotalPages(r.data?.pagination?.totalPages ?? 1);
        setStatusCounts(r.data?.statusCounts || {});
        setTotalAll(r.data?.totalAll ?? (r.data?.pagination?.total || 0));
        setPickupPendingCount(r.data?.pickupPendingCount || 0);
        setCouriers(r.data?.couriers || []);
      } finally {
        setLoading(false);
      }
    },
    [page, limit, statusFilter, providerFilter, courierFilter, pickupPendingOnly, fromDate, toDate, appliedSearch]
  );

  useEffect(() => {
    load(page, limit).catch(() => {});
  }, [load, page, limit]);

  useEffect(() => {
    adminFetch<{ data: any }>('/shipments/partner/status')
      .then((r) => setPartnerStatus(r.data))
      .catch(() => {});
  }, []);

  const applyDatePreset = (preset: 'all' | 'today' | '7d' | 'month') => {
    const now = new Date();
    setPage(1);
    if (preset === 'all') {
      setFromDate('');
      setToDate('');
      return;
    }
    const todayStr = getISTDateString(now);
    if (preset === 'today') {
      setFromDate(todayStr);
      setToDate(todayStr);
      return;
    }
    if (preset === '7d') {
      const d = new Date(now);
      d.setDate(d.getDate() - 6);
      setFromDate(getISTDateString(d));
      setToDate(todayStr);
      return;
    }
    const [y, m] = todayStr.split('-');
    setFromDate(`${y}-${m}-01`);
    setToDate(todayStr);
  };

  const resetFilters = () => {
    setStatusFilter('');
    setProviderFilter('');
    setCourierFilter('');
    setPickupPendingOnly(false);
    setFromDate('');
    setToDate('');
    setSearch('');
    setAppliedSearch('');
    setPage(1);
  };

  const sync = async (id: string) => {
    try {
      setBusyId(id);
      await adminFetch(`/shipments/${id}/sync`, { method: 'POST' });
      showToast('Tracking synced from courier partner');
      load(page, limit);
    } catch (err: any) {
      showToast(err.message || 'Sync failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openShipmozoLabel = async (s: any) => {
    try {
      setBusyId(s._id);
      if (s.labelUrl && s.labelUrl.startsWith('http')) {
        window.open(s.labelUrl, '_blank');
        return;
      }
      const token = getAdminAccessToken();
      const res = await fetch(`${API_URL}/shipments/${s._id}/label`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include'
      });
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/pdf')) {
        const blob = await res.blob();
        window.open(URL.createObjectURL(blob), '_blank');
        return;
      }
      const json = await res.json();
      if (!res.ok) throw new Error(json?.message || 'Could not fetch shipping label');
      if (json?.data?.labelUrl) {
        window.open(json.data.labelUrl, '_blank');
        load(page, limit);
      }
    } catch (err: any) {
      showToast(err.message || 'Label not ready yet', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openShipmozoManifest = async (s: any) => {
    try {
      setBusyId(s._id);
      if (s.manifestUrl && s.manifestUrl.startsWith('http')) {
        window.open(s.manifestUrl, '_blank');
        return;
      }
      const token = getAdminAccessToken();
      const res = await fetch(`${API_URL}/shipments/${s._id}/manifest`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include'
      });
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/pdf')) {
        const blob = await res.blob();
        window.open(URL.createObjectURL(blob), '_blank');
        return;
      }
      const json = await res.json();
      if (!res.ok) throw new Error(json?.message || 'Could not fetch manifest');
      if (json?.data?.manifestUrl) {
        window.open(json.data.manifestUrl, '_blank');
        load(page, limit);
      }
    } catch (err: any) {
      showToast(err.message || 'Manifest not ready yet', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openPackingSlip = async (orderId: string) => {
    const token = getAdminAccessToken();
    const res = await fetch(`${API_URL}/orders/${orderId}/packing-slip`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include'
    });
    if (!res.ok) return showToast('Could not open packing slip', 'error');
    const blob = await res.blob();
    window.open(URL.createObjectURL(blob), '_blank');
  };

  const cancel = async (s: any) => {
    try {
      setBusyId(s._id);
      await adminFetch(`/shipments/${s._id}/cancel`, { method: 'POST' });
      showToast(`Shipment cancelled for ${s.orderNumber}`);
      load(page, limit);
    } catch (err: any) {
      showToast(err.message || 'Cancel failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const schedulePickup = async (s: any) => {
    try {
      setBusyId(s._id);
      await adminFetch(`/shipments/${s._id}/pickup`, { method: 'POST' });
      showToast(`Courier pickup scheduled for ${s.orderNumber}`);
      load(page, limit);
    } catch (err: any) {
      showToast(err.message || 'Pickup scheduling failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const activeProvider = partnerStatus?.provider || 'ilogistics';
  const partnerLabel =
    activeProvider === 'ilogistics' ? 'iLogistics' : activeProvider === 'shipmozo' ? 'Shipmozo' : 'Shiprocket';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-[#9E7E49] font-semibold">Fulfillment &amp; Couriers</p>
          <h1 className="font-display text-3xl font-semibold">{partnerLabel} Packing, Labels &amp; Tracking</h1>
        </div>
        {partnerStatus && (
          <span
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold ${
              partnerStatus.verified ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            {partnerLabel}: {partnerStatus.verified ? 'Connected & Verified' : partnerStatus.message || 'Setup Required'}
          </span>
        )}
      </div>

      {partnerStatus && (!partnerStatus.verified || (activeProvider === 'ilogistics' && !partnerStatus.defaultWarehouseId)) && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
          <div>
            <p className="font-semibold">
              {partnerLabel} Account Status: {partnerStatus.message || 'Setup Pending'}
            </p>
            <p className="mt-0.5 text-amber-800">
              {activeProvider === 'ilogistics'
                ? 'Live courier rates are active. Add your iLogistics Pickup Warehouse ID in Delivery Rules to start booking AWBs and printing labels.'
                : 'Your API keys are connected, but live AWB booking, courier rates, and pickup will stay paused until KYC/warehouse approval and wallet top-up are complete.'}
            </p>
          </div>
          <Link
            href="/astar-portal/settings/shipping"
            className="px-3.5 py-2 rounded-full bg-[#171717] text-[#C5A46D] font-semibold shrink-0"
          >
            Check Shipping Setup
          </Link>
        </div>
      )}

      {/* Search, Partner, Courier & Date Filters Bar */}
      <div className="bg-white border border-[#E9DFD0] rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setAppliedSearch(search.trim());
            }}
            className="flex items-center gap-1.5 flex-1 min-w-[220px]"
          >
            <input
              placeholder="Search Order #, AWB, customer, phone, courier..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full px-3.5 py-2 border border-[#E9DFD0] rounded-full text-xs bg-[#FAF9F6] focus:outline-none focus:border-[#C6A46A]"
            />
            <button
              type="submit"
              aria-label="Search shipments"
              className="p-2 rounded-full bg-[#171717] text-[#FAF9F6] cursor-pointer shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <LuxurySelect
              value={providerFilter}
              onChange={(val) => {
                setPage(1);
                setProviderFilter(val);
              }}
              variant="pill"
              className="flex-1 sm:flex-none min-w-[140px]"
              ariaLabel="Filter by shipping partner"
              options={[
                { value: '', label: 'All Partners' },
                { value: 'ilogistics', label: 'iLogistics' },
                { value: 'shipmozo', label: 'Shipmozo' },
                { value: 'shiprocket', label: 'Shiprocket' }
              ]}
            />
            <LuxurySelect
              value={courierFilter}
              onChange={(val) => {
                setPage(1);
                setCourierFilter(val);
              }}
              variant="pill"
              className="flex-1 sm:flex-none min-w-[155px]"
              ariaLabel="Filter by courier"
              options={[
                { value: '', label: 'All Couriers' },
                { value: '__pending__', label: 'Pending Assignment' },
                ...couriers.map((c) => ({ value: c, label: c }))
              ]}
            />
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-[#E9DFD0] bg-[#FAF9F6] hover:border-[#C5A46D] text-xs font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs pt-2 border-t border-[#F2ECE1]">
          <span className="inline-flex items-center gap-1 text-[#6F675C] font-semibold">
            <Calendar className="w-3.5 h-3.5 text-[#9E7E49]" /> Date:
          </span>
          {[
            { id: 'all', label: 'All Dates' },
            { id: 'today', label: 'Today' },
            { id: '7d', label: 'Last 7 Days' },
            { id: 'month', label: 'This Month' }
          ].map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyDatePreset(preset.id as any)}
              className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer transition-colors ${
                preset.id === 'all' && !fromDate && !toDate
                  ? 'bg-[#171717] text-[#C5A46D] border-[#171717]'
                  : 'bg-[#FAF9F6] text-[#4A443B] border-[#E9DFD0] hover:border-[#C5A46D]'
              }`}
            >
              {preset.label}
            </button>
          ))}
          <input
            type="date"
            aria-label="From date"
            value={fromDate}
            onChange={(e) => {
              setPage(1);
              setFromDate(e.target.value);
            }}
            className="w-full sm:w-auto px-2.5 py-1.5 border border-[#E9DFD0] rounded-lg text-xs bg-[#FAF9F6]"
          />
          <input
            type="date"
            aria-label="To date"
            value={toDate}
            onChange={(e) => {
              setPage(1);
              setToDate(e.target.value);
            }}
            className="w-full sm:w-auto px-2.5 py-1.5 border border-[#E9DFD0] rounded-lg text-xs bg-[#FAF9F6]"
          />
        </div>
      </div>

      {/* Shipment Lifecycle Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => {
            setPage(1);
            setStatusFilter('');
            setPickupPendingOnly(false);
          }}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer ${
            !statusFilter && !pickupPendingOnly
              ? 'bg-[#171717] text-[#C5A46D] border-[#171717]'
              : 'bg-white text-[#555555] border-[#E9DFD0] hover:border-[#C5A46D]'
          }`}
        >
          All Shipments ({totalAll})
        </button>

        <button
          type="button"
          onClick={() => {
            setPage(1);
            setPickupPendingOnly((v) => !v);
          }}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer ${
            pickupPendingOnly
              ? 'bg-amber-600 text-white border-amber-600'
              : 'bg-white text-amber-800 border-amber-200 hover:bg-amber-50'
          }`}
        >
          Pickup Pending ({pickupPendingCount})
        </button>

        {SHIPMENT_STATUSES.map((s) => {
          const active = statusFilter === s;
          const count = statusCounts[s] || 0;
          return (
            <button
              key={s}
              type="button"
              onClick={() => {
                setPage(1);
                setStatusFilter(active ? '' : s);
              }}
              className={`px-3 py-1.5 rounded-full text-xs whitespace-nowrap border cursor-pointer transition-colors ${
                active
                  ? 'bg-[#171717] text-[#C5A46D] border-[#171717] font-semibold'
                  : 'bg-white text-[#555555] border-[#E9DFD0] hover:border-[#C5A46D]'
              }`}
            >
              {s} {count > 0 ? `(${count})` : ''}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="bg-white border border-[#E9DFD0] rounded-2xl p-8 text-sm text-[#6F675C]">
          Loading shipments...
        </div>
      ) : shipments.length === 0 ? (
        <div className="bg-white border border-[#E9DFD0] rounded-2xl p-8 text-sm text-[#6F675C] flex flex-wrap items-center justify-between gap-3">
          <span>
            {hasActiveFilters ? (
              'No shipments match your selected filters.'
            ) : (
              <>
                No shipments dispatched yet. Open any paid order in <strong>Orders</strong>, click{' '}
                <strong>Mark Packed</strong> or <strong>{partnerLabel} / AWB</strong>, and print the packing slip &amp;
                shipping label here.
              </>
            )}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-4 py-2 rounded-full bg-[#171717] text-[#FAF9F6] text-xs font-semibold cursor-pointer"
            >
              Clear All Filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {shipments.map((s) => {
            const ord = s.order || {};
            const addr = ord.shippingAddress || {};
            const rowProviderLabel =
              s.provider === 'ilogistics' ? 'iLogistics' : s.provider === 'shipmozo' ? 'Shipmozo' : s.provider || partnerLabel;
            return (
              <div key={s._id} className="bg-white border border-[#E9DFD0] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-sm">{s.orderNumber}</p>
                    <span className="px-2 py-0.5 rounded bg-[#171717] text-[#C5A46D] text-[10px] font-semibold uppercase">
                      {rowProviderLabel}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#E9DFD0] font-semibold">{s.currentStatus}</span>
                    {s.createdAt && <span className="text-[11px] text-[#6F675C]">{formatISTDate(s.createdAt)}</span>}
                  </div>
                  <p className="text-[#4A443B]">
                    {addr.fullName || 'Customer'} • {addr.city || ''}{addr.pincode ? ` - ${addr.pincode}` : ''} •{' '}
                    {ord.customerPhone || addr.phone || ''} {ord.totalAmount ? `• ${formatINR(ord.totalAmount)}` : ''}
                  </p>
                  <p className="text-[#6F675C]">
                    Courier: <strong>{s.courierName || 'Auto / Pending'}</strong> • AWB:{' '}
                    <span className="font-mono text-[#111111]">{s.awbCode || 'Pending'}</span> • Weight: {s.weightKg || 0.4}kg
                  </p>
                  {s.lastError && <p className="text-red-600 mt-1">Partner Note: {s.lastError}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {ord._id && (
                    <button
                      type="button"
                      onClick={() => openPackingSlip(ord._id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#E9DFD0] hover:bg-[#FAF9F6] font-semibold cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" /> Packing Slip
                    </button>
                  )}
                  {(s.awbCode || s.ilogisticsRefNo || s.shipmozoOrderId || s.labelUrl) && !s.isCancelled && (
                    <button
                      type="button"
                      disabled={busyId === s._id}
                      onClick={() => openShipmozoLabel(s)}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#171717] text-[#C5A46D] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <Printer className="w-3.5 h-3.5" /> Shipping Label
                    </button>
                  )}
                  {(s.awbCode || s.ilogisticsRefNo || s.shipmozoOrderId || s.manifestUrl) && !s.isCancelled && (
                    <button
                      type="button"
                      disabled={busyId === s._id}
                      onClick={() => openShipmozoManifest(s)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#E9DFD0] hover:bg-[#FAF9F6] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <FileText className="w-3.5 h-3.5" /> Manifest
                    </button>
                  )}
                  {(s.awbCode || s.ilogisticsRefNo || s.shipmozoOrderId) && !s.pickupScheduledDate && !s.isCancelled && (
                    <button
                      type="button"
                      disabled={busyId === s._id}
                      onClick={() => schedulePickup(s)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100 font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <CalendarCheck2 className="w-3.5 h-3.5" /> Schedule Pickup
                    </button>
                  )}
                  {(s.awbCode || s.ilogisticsRefNo || s.shipmozoOrderId) && !s.isCancelled && (
                    <button
                      type="button"
                      disabled={busyId === s._id}
                      onClick={() => sync(s._id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#E9DFD0] hover:bg-[#FAF9F6] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${busyId === s._id ? 'animate-spin' : ''}`} /> Sync Tracking
                    </button>
                  )}
                  {!s.isCancelled && (
                    <button
                      type="button"
                      disabled={busyId === s._id}
                      onClick={() => cancel(s)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-red-200 text-red-700 hover:bg-red-50 font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Cancel
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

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
    </div>
  );
}
