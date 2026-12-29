'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Calendar,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  FileText,
  PackageCheck,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Truck,
  X
} from 'lucide-react';
import { API_URL } from '@/lib/api';
import { adminFetch, getAdminAccessToken } from '@/lib/adminApi';
import { formatINR, formatISTDate } from '@/lib/format';
import { useStore } from '@/context/StoreContext';
import { LuxurySelect } from '@/components/ui/LuxurySelect';
import { AdminPagination } from '@/components/admin/AdminPagination';

const ALL_TRACK_STATUSES = [
  'Pending Payment',
  'Confirmed',
  'Processing',
  'Packed',
  'Ready to Ship',
  'Shipped',
  'In Transit',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Failed',
  'Refund Requested',
  'Refunded'
];

function getPaymentBadgeClass(status: string) {
  if (status === 'paid') return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
  if (status === 'failed') return 'bg-red-50 text-red-700 border border-red-200';
  if (status === 'refunded' || status === 'partially_refunded') return 'bg-amber-50 text-amber-800 border border-amber-200';
  return 'bg-[#E9DFD0] text-[#171717]';
}

function getOrderStatusPillClass(status: string) {
  if (status === 'Failed' || status === 'Cancelled') return 'bg-red-600 text-white';
  if (status === 'Delivered') return 'bg-emerald-600 text-white';
  if (status === 'Shipped' || status === 'In Transit' || status === 'Out for Delivery') return 'bg-sky-700 text-white';
  if (status === 'Refund Requested' || status === 'Refunded') return 'bg-amber-600 text-white';
  if (status === 'Pending Payment') return 'bg-stone-200 text-stone-800';
  return 'bg-[#171717] text-[#C5A46D]';
}

function getISTDateString(d: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
}

function getISTDateHeading(iso: string) {
  const date = new Date(iso);
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(date);
}

export default function AdminOrdersPage() {
  const { showToast } = useStore();
  const [orders, setOrders] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [actionModal, setActionModal] = useState<{
    mode: 'cancel' | 'refund' | 'refund_request';
    order: any;
  } | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [processRefundNow, setProcessRefundNow] = useState(true);
  const [refundAmountInput, setRefundAmountInput] = useState('');
  const [refundMode, setRefundMode] = useState<'razorpay' | 'manual'>('razorpay');
  const [manualReference, setManualReference] = useState('');
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [shipModalOrder, setShipModalOrder] = useState<any | null>(null);
  const [shipWeightKg, setShipWeightKg] = useState('0.4');
  const [shipLengthCm, setShipLengthCm] = useState('14');
  const [shipBreadthCm, setShipBreadthCm] = useState('10');
  const [shipHeightCm, setShipHeightCm] = useState('18');
  const [shipWarehouseId, setShipWarehouseId] = useState('');
  const [shipCourierId, setShipCourierId] = useState('');
  const [shipProvider, setShipProvider] = useState('ilogistics');
  const [shipAutoMode, setShipAutoMode] = useState('lowest_cost');
  const [shipRecommended, setShipRecommended] = useState<{ courierCompanyId?: string | number; courierName?: string; rate?: number } | null>(null);
  const [shipWarehouseMissing, setShipWarehouseMissing] = useState(false);
  const [shipCouriers, setShipCouriers] = useState<Array<{ courierCompanyId: string | number; courierName: string; isSurface?: boolean; rate?: number; etd?: string }>>([]);
  const [loadingCouriers, setLoadingCouriers] = useState(false);
  const [shippingSubmitting, setShippingSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError('');
      const q = new URLSearchParams();
      if (statusFilter) q.set('status', statusFilter);
      if (unreadOnly) q.set('unreadOnly', 'true');
      if (fromDate) q.set('fromDate', fromDate);
      if (toDate) q.set('toDate', toDate);
      if (appliedSearch) q.set('search', appliedSearch);
      q.set('page', String(page));
      q.set('limit', String(limit));

      const res = await adminFetch<{
        data: {
          items: any[];
          unreadCount?: number;
          statusCounts?: Record<string, number>;
          pagination?: { total: number; totalPages: number };
        };
      }>(`/orders/admin?${q.toString()}`);

      setOrders(res.data?.items || []);
      setUnreadCount(res.data?.unreadCount ?? 0);
      setStatusCounts(res.data?.statusCounts || {});
      setTotal(res.data?.pagination?.total ?? (res.data?.items?.length || 0));
      setTotalPages(res.data?.pagination?.totalPages ?? 1);
    } catch (err: any) {
      const msg = err.message || 'Could not load orders';
      setLoadError(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, unreadOnly, fromDate, toDate, appliedSearch, page, limit, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const markOrderSeen = async (orderId: string) => {
    await adminFetch(`/orders/${orderId}/mark-seen`, { method: 'PATCH' }).catch(() => {});
    setOrders((prev) => prev.map((o) => (o._id === orderId ? { ...o, adminSeenAt: new Date().toISOString() } : o)));
    setUnreadCount((c) => Math.max(0, c - 1));
    window.dispatchEvent(new CustomEvent('astar:admin-alerts-refresh'));
  };

  const markAllSeen = async () => {
    await adminFetch('/orders/mark-all-seen', { method: 'POST' });
    setOrders((prev) => prev.map((o) => ({ ...o, adminSeenAt: o.adminSeenAt || new Date().toISOString() })));
    setUnreadCount(0);
    window.dispatchEvent(new CustomEvent('astar:admin-alerts-refresh'));
    showToast('All orders marked seen');
  };

  const applyDatePreset = (preset: 'all' | 'today' | '7d' | 'month') => {
    setPage(1);
    const now = new Date();
    const todayStr = getISTDateString(now);
    if (preset === 'all') {
      setFromDate('');
      setToDate('');
    } else if (preset === 'today') {
      setFromDate(todayStr);
      setToDate(todayStr);
    } else if (preset === '7d') {
      const start = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
      setFromDate(getISTDateString(start));
      setToDate(todayStr);
    } else {
      const [y, m] = todayStr.split('-');
      setFromDate(`${y}-${m}-01`);
      setToDate(todayStr);
    }
  };

  const openActionModal = (mode: 'cancel' | 'refund' | 'refund_request', order: any) => {
    const alreadyRefunded = Number(order.paymentSummary?.refundedAmount || 0);
    const maxRefundable = Math.max(0, Number((order.totalAmount - alreadyRefunded).toFixed(2)));
    setActionModal({ mode, order });
    setActionReason(
      mode === 'cancel'
        ? 'Customer requested cancellation'
        : mode === 'refund_request'
        ? 'Customer requested refund'
        : 'Order cancelled — refunding customer payment'
    );
    setProcessRefundNow(['paid', 'partially_refunded'].includes(order.paymentStatus) && maxRefundable > 0);
    setRefundAmountInput(String(maxRefundable || order.totalAmount || ''));
    setRefundMode('razorpay');
    setManualReference('');
  };

  const handleStatusSelect = (order: any, nextStatus: string) => {
    if (nextStatus === order.orderStatus) return;
    if (nextStatus === 'Cancelled') {
      openActionModal('cancel', order);
      return;
    }
    if (nextStatus === 'Refunded') {
      openActionModal('refund', order);
      return;
    }
    if (nextStatus === 'Refund Requested') {
      openActionModal('refund_request', order);
      return;
    }
    changeStatus(order._id, nextStatus);
  };

  const changeStatus = async (orderId: string, orderStatus: string) => {
    try {
      await adminFetch(`/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ orderStatus })
      });
      showToast(`Order updated to ${orderStatus}`);
      await markOrderSeen(orderId);
      load();
    } catch (err: any) {
      showToast(err.message || 'Status transition not allowed', 'error');
    }
  };

  const submitActionModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal) return;
    const { mode, order } = actionModal;
    const trimmedReason = actionReason.trim();
    if (trimmedReason.length < 3) {
      showToast('Please enter a brief reason (minimum 3 characters)', 'error');
      return;
    }

    try {
      setModalSubmitting(true);
      if (mode === 'cancel') {
        const isPaid = ['paid', 'partially_refunded'].includes(order.paymentStatus);
        const amountNum = Number(refundAmountInput);
        if (isPaid && processRefundNow && (!Number.isFinite(amountNum) || amountNum <= 0)) {
          showToast('Enter a valid refund amount greater than ₹0', 'error');
          setModalSubmitting(false);
          return;
        }
        await adminFetch(`/orders/${order._id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({
            orderStatus: 'Cancelled',
            note: trimmedReason,
            processRefund: isPaid && processRefundNow,
            refundAmountInr: isPaid && processRefundNow ? amountNum : undefined,
            refundMode,
            manualReference: manualReference.trim()
          })
        });
        showToast(
          isPaid && processRefundNow
            ? `Order ${order.orderNumber} cancelled & refund processed`
            : `Order ${order.orderNumber} cancelled & stock restored`
        );
      } else if (mode === 'refund_request') {
        await adminFetch(`/orders/${order._id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ orderStatus: 'Refund Requested', note: trimmedReason })
        });
        showToast(`Order ${order.orderNumber} marked Refund Requested`);
      } else {
        const amountNum = Number(refundAmountInput);
        if (!Number.isFinite(amountNum) || amountNum <= 0) {
          showToast('Enter a valid refund amount greater than ₹0', 'error');
          setModalSubmitting(false);
          return;
        }
        const res = await adminFetch<{ data: { refund?: { id?: string } } }>(`/orders/${order._id}/refund`, {
          method: 'POST',
          body: JSON.stringify({
            amountInr: amountNum,
            reason: trimmedReason,
            refundMode,
            manualReference: manualReference.trim()
          })
        });
        showToast(`Refund ₹${amountNum} processed (${res.data?.refund?.id || 'completed'})`);
      }

      await markOrderSeen(order._id);
      setActionModal(null);
      load();
    } catch (err: any) {
      showToast(err.message || 'Action failed', 'error');
    } finally {
      setModalSubmitting(false);
    }
  };

  const openShipModal = (order: any) => {
    const estGrams = (order.items || []).reduce((sum: number, i: any) => sum + 250 * Number(i.quantity || 1), 0);
    const estWeightKg = Math.max(0.2, Number((estGrams / 1000).toFixed(2)));
    setShipWeightKg(String(estWeightKg));
    setShipLengthCm('14');
    setShipBreadthCm('10');
    setShipHeightCm('18');
    setShipCourierId('');
    setShipCouriers([]);
    setShipRecommended(null);
    setShipWarehouseMissing(false);
    setShipModalOrder(order);

    adminFetch<{ data?: { defaultWarehouseId?: string; provider?: string } }>('/shipments/partner/status')
      .then((statusRes) => {
        const prov = statusRes.data?.provider || 'ilogistics';
        if (prov) setShipProvider(prov);
        setShipWarehouseMissing(!String(statusRes.data?.defaultWarehouseId || '').trim());
      })
      .catch(() => {});

    const pin = String(order.shippingAddress?.pincode || '').trim();
    if (/^[1-9][0-9]{5}$/.test(pin)) {
      setLoadingCouriers(true);
      adminFetch<{
        data?: {
          couriers?: any[];
          shippingProvider?: string;
          courierAllocationMode?: string;
          recommendedCourier?: { courierCompanyId?: string | number; courierName?: string; rate?: number } | null;
        };
      }>(
        `/shipments/estimate?pincode=${encodeURIComponent(pin)}&subtotal=${encodeURIComponent(String(order.totalAmount || 500))}&weightGrams=${Math.round(estWeightKg * 1000)}`
      )
        .then((res) => {
          setShipCouriers(Array.isArray(res.data?.couriers) ? res.data.couriers : []);
          if (res.data?.shippingProvider) setShipProvider(res.data.shippingProvider);
          if (res.data?.courierAllocationMode) setShipAutoMode(res.data.courierAllocationMode);
          setShipRecommended(res.data?.recommendedCourier || null);
        })
        .catch(() => {})
        .finally(() => setLoadingCouriers(false));
    }
  };

  const submitShipOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shipModalOrder) return;
    const selectedCourier = shipCouriers.find((c) => String(c.courierCompanyId) === String(shipCourierId));
    const partnerLabel = shipProvider === 'ilogistics' ? 'iLogistics' : shipProvider === 'shipmozo' ? 'Shipmozo' : 'Logistics';
    try {
      setShippingSubmitting(true);
      await adminFetch(`/shipments/orders/${shipModalOrder._id}/ship`, {
        method: 'POST',
        body: JSON.stringify({
          weightKg: Number(shipWeightKg) || 0.4,
          dimensionsCm: {
            length: Number(shipLengthCm) || 14,
            breadth: Number(shipBreadthCm) || 10,
            height: Number(shipHeightCm) || 18
          },
          ...(shipCourierId ? { courierId: shipCourierId } : {}),
          ...(selectedCourier?.courierName ? { courierName: selectedCourier.courierName } : {}),
          ...(shipWarehouseId.trim() ? { warehouseId: shipWarehouseId.trim() } : {})
        })
      });
      showToast(`${partnerLabel} shipment booked for ${shipModalOrder.orderNumber}`);
      await markOrderSeen(shipModalOrder._id);
      setShipModalOrder(null);
      load();
    } catch (err: any) {
      showToast(err.message || `${partnerLabel} dispatch failed`, 'error');
    } finally {
      setShippingSubmitting(false);
    }
  };

  const openPackingSlip = async (orderId: string) => {
    const token = getAdminAccessToken();
    const res = await fetch(`${API_URL}/orders/${orderId}/packing-slip`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include'
    });
    if (!res.ok) return showToast('Could not fetch packing slip', 'error');
    const blob = await res.blob();
    window.open(URL.createObjectURL(blob), '_blank');
  };

  const openShipmozoLabel = async (shipment: any) => {
    try {
      if (shipment.labelUrl && shipment.labelUrl.startsWith('http')) {
        window.open(shipment.labelUrl, '_blank');
        return;
      }
      const token = getAdminAccessToken();
      const res = await fetch(`${API_URL}/shipments/${shipment._id}/label`, {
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
        load();
      }
    } catch (err: any) {
      showToast(err.message || 'Shipping label not ready', 'error');
    }
  };

  const syncOrderTracking = async (shipmentId: string) => {
    try {
      await adminFetch(`/shipments/${shipmentId}/sync`, { method: 'POST' });
      showToast('Live courier tracking synced');
      load();
    } catch (err: any) {
      showToast(err.message || 'Tracking sync failed', 'error');
    }
  };

  const downloadDateWiseCsv = async () => {
    try {
      setExportingCsv(true);
      const q = new URLSearchParams();
      if (statusFilter) q.set('status', statusFilter);
      if (unreadOnly) q.set('unreadOnly', 'true');
      if (fromDate) q.set('fromDate', fromDate);
      if (toDate) q.set('toDate', toDate);
      if (appliedSearch) q.set('search', appliedSearch);

      const token = getAdminAccessToken();
      const res = await fetch(`${API_URL}/orders/admin/export?${q.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include'
      });
      if (!res.ok) throw new Error('Could not export orders CSV');
      const blob = await res.blob();
      const stamp = fromDate || new Date().toISOString().slice(0, 10);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `astar-supplier-orders-${stamp}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Supplier & date-wise orders CSV downloaded');
    } catch (err: any) {
      showToast(err.message || 'CSV export failed', 'error');
    } finally {
      setExportingCsv(false);
    }
  };

  const downloadSupplierPdf = async () => {
    try {
      setExportingPdf(true);
      const q = new URLSearchParams();
      if (statusFilter) q.set('status', statusFilter);
      if (unreadOnly) q.set('unreadOnly', 'true');
      if (fromDate) q.set('fromDate', fromDate);
      if (toDate) q.set('toDate', toDate);
      if (appliedSearch) q.set('search', appliedSearch);

      const token = getAdminAccessToken();
      const res = await fetch(`${API_URL}/orders/admin/supplier-pdf?${q.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include'
      });
      if (!res.ok) throw new Error('Could not generate Supplier Purchase Sheet PDF');
      const blob = await res.blob();
      window.open(URL.createObjectURL(blob), '_blank');
      showToast('Supplier Purchase Sheet PDF opened');
    } catch (err: any) {
      showToast(err.message || 'PDF generation failed', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const openInvoice = async (orderId: string) => {
    const token = getAdminAccessToken();
    const res = await fetch(`${API_URL}/orders/${orderId}/invoice`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include'
    });
    if (!res.ok) return showToast('Could not fetch invoice', 'error');
    const blob = await res.blob();
    window.open(URL.createObjectURL(blob), '_blank');
  };

  // Group current page orders by IST calendar date so orders are displayed date-wise cleanly
  const groupedByDate = useMemo(() => {
    const groups: Array<{ dateLabel: string; orders: any[]; dayTotal: number }> = [];
    for (const o of orders) {
      const dateLabel = getISTDateHeading(o.placedAt || o.createdAt);
      const last = groups[groups.length - 1];
      if (last && last.dateLabel === dateLabel) {
        last.orders.push(o);
        last.dayTotal += o.paymentStatus === 'paid' ? Number(o.totalAmount || 0) : 0;
      } else {
        groups.push({
          dateLabel,
          orders: [o],
          dayTotal: o.paymentStatus === 'paid' ? Number(o.totalAmount || 0) : 0
        });
      }
    }
    return groups;
  }, [orders]);

  return (
    <div className="space-y-5">
      {/* Header + Search + Status Dropdown */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-3xl font-semibold">Order Management</h1>
          {unreadCount > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-600 text-white text-xs font-bold">
              <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
              {unreadCount} New Unread
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllSeen}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 text-xs font-semibold cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Mark All Seen
            </button>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setAppliedSearch(search.trim());
            }}
            className="flex items-center gap-1.5 w-full sm:w-auto flex-1 sm:flex-none"
          >
            <input
              placeholder="Order # / email / phone"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full sm:w-52 px-3.5 py-2 border border-[#E9DFD0] rounded-xl text-xs bg-white focus:outline-none focus:border-[#C6A46A]"
            />
            <button
              type="submit"
              aria-label="Search orders"
              className="p-2.5 rounded-xl bg-[#111111] text-white hover:bg-[#C6A46A] hover:text-[#111111] transition-colors cursor-pointer shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          </form>
          <LuxurySelect
            value={statusFilter}
            onChange={(val) => {
              setPage(1);
              setStatusFilter(val);
            }}
            align="right"
            className="w-full sm:w-auto sm:min-w-[175px]"
            ariaLabel="Filter orders by track status"
            options={[
              { value: '', label: 'All Track Statuses' },
              ...ALL_TRACK_STATUSES.map((s) => ({
                value: s,
                label: `${s}${statusCounts[s] ? ` (${statusCounts[s]})` : ''}`
              }))
            ]}
          />
        </div>
      </div>

      {/* Date-Wise Filter Bar */}
      <div className="bg-white border border-[#E9DFD0] rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 font-semibold text-[#6F675C] mr-1">
            <Calendar className="w-3.5 h-3.5 text-[#C5A46D]" /> Date:
          </span>
          <button
            type="button"
            onClick={() => applyDatePreset('all')}
            className={`px-2.5 py-1 rounded-full border cursor-pointer ${
              !fromDate && !toDate ? 'bg-[#171717] text-[#C5A46D] border-[#171717] font-semibold' : 'border-[#E9DFD0] hover:border-[#C5A46D]'
            }`}
          >
            All Dates
          </button>
          <button
            type="button"
            onClick={() => applyDatePreset('today')}
            className="px-2.5 py-1 rounded-full border border-[#E9DFD0] hover:border-[#C5A46D] cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => applyDatePreset('7d')}
            className="px-2.5 py-1 rounded-full border border-[#E9DFD0] hover:border-[#C5A46D] cursor-pointer"
          >
            Last 7 Days
          </button>
          <button
            type="button"
            onClick={() => applyDatePreset('month')}
            className="px-2.5 py-1 rounded-full border border-[#E9DFD0] hover:border-[#C5A46D] cursor-pointer"
          >
            This Month
          </button>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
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
          <button
            type="button"
            disabled={exportingCsv}
            onClick={downloadDateWiseCsv}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#171717] text-[#C5A46D] hover:bg-[#2a2a2a] font-semibold cursor-pointer disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            {exportingCsv ? 'Exporting...' : 'Supplier & Orders CSV'}
          </button>
          <button
            type="button"
            disabled={exportingPdf}
            onClick={downloadSupplierPdf}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#C5A46D] text-[#171717] hover:bg-[#d5b57d] font-semibold cursor-pointer disabled:opacity-60"
          >
            <FileText className="w-3.5 h-3.5" />
            {exportingPdf ? 'Generating...' : 'Supplier Order PDF'}
          </button>
        </div>
      </div>

      {/* Quick Track Status Pills + Unread Red-Mark Filter */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => {
            setPage(1);
            setStatusFilter('');
            setUnreadOnly(false);
          }}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer ${
            !statusFilter && !unreadOnly
              ? 'bg-[#171717] text-[#C5A46D] border-[#171717]'
              : 'bg-white text-[#555555] border-[#E9DFD0] hover:border-[#C5A46D]'
          }`}
        >
          All Orders
        </button>

        <button
          type="button"
          onClick={() => {
            setPage(1);
            setUnreadOnly((v) => !v);
          }}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer ${
            unreadOnly
              ? 'bg-red-600 text-white border-red-600'
              : 'bg-white text-red-700 border-red-200 hover:bg-red-50'
          }`}
        >
          <span className={`w-2 h-2 rounded-full ${unreadOnly ? 'bg-white' : 'bg-red-600'}`} />
          Unread Red Mark ({unreadCount})
        </button>

        {ALL_TRACK_STATUSES.map((s) => {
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
        <div className="text-sm text-[#6F675C]">Loading orders...</div>
      ) : loadError ? (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-6 text-xs text-red-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#111111] text-white font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Retry
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white border border-[#E9DFD0] rounded-2xl p-10 text-center text-sm text-[#6F675C]">
          No orders match your filter.
        </div>
      ) : (
        <>
          <div className="space-y-6">
            {groupedByDate.map((group) => (
              <div key={group.dateLabel} className="space-y-3">
                {/* Date-wise Group Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#171717]">
                      {group.dateLabel}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#E9DFD0] text-[10px] font-semibold text-[#171717]">
                      {group.orders.length} {group.orders.length === 1 ? 'order' : 'orders'}
                    </span>
                  </div>
                  <span className="text-xs font-medium text-[#6F675C]">
                    Paid Day Total: <strong className="text-[#171717]">{formatINR(group.dayTotal)}</strong>
                  </span>
                </div>

                {group.orders.map((order) => {
                  const isUnread = !order.adminSeenAt;
                  const isFailedOrder = order.orderStatus === 'Failed' || order.paymentStatus === 'failed';
                  const hasBillablePayment =
                    !isFailedOrder &&
                    ['paid', 'partially_refunded', 'refunded'].includes(order.paymentStatus) &&
                    order.orderStatus !== 'Pending Payment';
                  const nextTransitions: string[] = Array.isArray(order.allowedNextStatuses)
                    ? order.allowedNextStatuses
                    : ALL_TRACK_STATUSES;
                  const statusOptions = [
                    { value: order.orderStatus, label: order.orderStatus },
                    ...nextTransitions.filter((s) => s !== order.orderStatus).map((s) => ({ value: s, label: s }))
                  ];

                  return (
                    <div
                      key={order._id}
                      className={`bg-white border rounded-2xl p-4 sm:p-5 space-y-3 transition-all ${
                        isUnread
                          ? 'border-[#E9DFD0] border-l-4 border-l-red-600 shadow-[0_8px_24px_-16px_rgba(220,38,38,0.28)]'
                          : 'border-[#E9DFD0]'
                      }`}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#F2ECE1] pb-3.5">
                        <div className="flex items-start gap-2.5 min-w-0">
                          {isUnread && (
                            <span
                              title="New unseen order"
                              className="mt-1.5 w-2.5 h-2.5 rounded-full bg-red-600 shrink-0 animate-pulse"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-bold text-sm">{order.orderNumber}</p>
                              {isUnread && (
                                <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold uppercase tracking-wider">
                                  NEW
                                </span>
                              )}
                              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${getOrderStatusPillClass(order.orderStatus)}`}>
                                {order.orderStatus}
                              </span>
                            </div>
                            <p className="text-xs text-[#6F675C] mt-0.5 break-all sm:break-normal">
                              {order.shippingAddress?.fullName} • {order.customerEmail} • {formatISTDate(order.placedAt)}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 text-xs w-full lg:w-auto">
                          <div className="col-span-2 sm:w-auto flex items-center justify-between sm:justify-start gap-2">
                            <span className="font-bold text-sm tabular-nums">{formatINR(order.totalAmount)}</span>
                            <span className={`px-2.5 py-1 rounded-full font-semibold capitalize ${getPaymentBadgeClass(order.paymentStatus)}`}>
                              Pay: {order.paymentStatus.replace('_', ' ')}
                            </span>
                          </div>
                          {nextTransitions.length > 0 && (
                            <LuxurySelect
                              value={order.orderStatus}
                              onChange={(val) => handleStatusSelect(order, val)}
                              align="right"
                              className="col-span-2 sm:w-auto sm:min-w-[155px]"
                              ariaLabel={`Status for ${order.orderNumber}`}
                              options={statusOptions}
                            />
                          )}
                          {['paid', 'partially_refunded'].includes(order.paymentStatus) &&
                            ['Cancelled', 'Refund Requested'].includes(order.orderStatus) && (
                              <button
                                type="button"
                                onClick={() => openActionModal('refund', order)}
                                className="inline-flex items-center justify-center gap-1 h-9 px-3 rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 font-semibold cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" /> Refund
                              </button>
                            )}
                          {isUnread && (
                            <button
                              type="button"
                              onClick={() => markOrderSeen(order._id)}
                              className="inline-flex items-center justify-center gap-1 h-9 px-2.5 rounded-lg bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 font-semibold cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" /> Mark Seen
                            </button>
                          )}
                          {hasBillablePayment && (
                            <>
                              <button
                                type="button"
                                onClick={() => openInvoice(order._id)}
                                className="inline-flex items-center justify-center gap-1 h-9 px-3 rounded-lg border border-[#E9DFD0] hover:bg-[#FAF9F6] cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5" /> Invoice
                              </button>
                              <button
                                type="button"
                                onClick={() => openPackingSlip(order._id)}
                                className="inline-flex items-center justify-center gap-1 h-9 px-3 rounded-lg border border-[#E9DFD0] hover:bg-[#FAF9F6] cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" /> Packing Slip
                              </button>
                            </>
                          )}
                          {hasBillablePayment &&
                            order.paymentStatus === 'paid' &&
                            ['Confirmed', 'Processing'].includes(order.orderStatus) && (
                              <button
                                type="button"
                                onClick={() => changeStatus(order._id, 'Packed')}
                                className="inline-flex items-center justify-center gap-1 h-9 px-3 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100 font-semibold cursor-pointer"
                              >
                                <PackageCheck className="w-3.5 h-3.5" /> Mark Packed
                              </button>
                            )}
                          {hasBillablePayment &&
                            order.paymentStatus === 'paid' &&
                            !['Cancelled', 'Failed', 'Refund Requested', 'Refunded', 'Delivered'].includes(order.orderStatus) &&
                            (!order.shipment?.awbCode || order.shipment?.isCancelled) && (
                              <button
                                type="button"
                                onClick={() => openShipModal(order)}
                                className="inline-flex items-center justify-center gap-1 h-9 px-3 rounded-lg bg-[#171717] text-[#C5A46D] font-semibold cursor-pointer"
                              >
                                <Truck className="w-3.5 h-3.5" /> Ship / Book AWB
                              </button>
                            )}
                          {hasBillablePayment &&
                            (order.shipment?.awbCode ||
                              order.shipment?.ilogisticsRefNo ||
                              order.shipment?.shipmozoOrderId ||
                              order.shipment?.labelUrl) && (
                            <button
                              type="button"
                              onClick={() => openShipmozoLabel(order.shipment)}
                              className="inline-flex items-center justify-center gap-1 h-9 px-3 rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 font-semibold cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" /> Shipping Label
                            </button>
                          )}
                          {hasBillablePayment &&
                            (order.shipment?.awbCode ||
                              order.shipment?.ilogisticsRefNo ||
                              order.shipment?.shipmozoOrderId) && (
                            <button
                              type="button"
                              onClick={() => syncOrderTracking(order.shipment._id)}
                              className="inline-flex items-center justify-center gap-1 h-9 px-3 rounded-lg border border-[#E9DFD0] hover:bg-[#FAF9F6] cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" /> Sync Track
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (isUnread) markOrderSeen(order._id);
                              setExpandedOrderId((cur) => (cur === order._id ? null : order._id));
                            }}
                            className="inline-flex items-center justify-center gap-1 h-9 px-3 rounded-lg border border-[#E9DFD0] hover:bg-[#FAF9F6] cursor-pointer"
                          >
                            {expandedOrderId === order._id ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            Details
                          </button>
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          {(order.items || []).map((i: any) => (
                            <p key={i._id} className="text-[#3A352E]">
                              {i.brandName} — {i.productName} ({i.sizeLabel}) × {i.quantity} = {formatINR(i.lineTotal)}
                            </p>
                          ))}
                        </div>
                        <div className="text-[#6F675C]">
                          <p>
                            Ship To: {order.shippingAddress?.line1}, {order.shippingAddress?.city}, {order.shippingAddress?.state} - {order.shippingAddress?.pincode}
                          </p>
                          {order.shipment?.awbCode && (
                            <p className="text-[#171717] font-medium mt-1">
                              AWB: {order.shipment.awbCode} ({order.shipment.courierName})
                            </p>
                          )}
                        </div>
                      </div>

                      {expandedOrderId === order._id && (
                        <div className="mt-3 pt-3 border-t border-[#F2ECE1] grid sm:grid-cols-3 gap-4 text-xs bg-[#FAF9F6] rounded-xl p-3.5">
                          <div className="space-y-1">
                            <p className="font-semibold text-[#111111]">Financial Breakdown</p>
                            <p>Subtotal: {formatINR(order.subtotal)}</p>
                            {order.discountAmount > 0 && (
                              <p className="text-emerald-700">Discount ({order.couponCode || 'Promo'}): -{formatINR(order.discountAmount)}</p>
                            )}
                            <p>Shipping: {order.shippingCharge === 0 ? 'FREE' : formatINR(order.shippingCharge)}</p>
                            {order.taxAmount > 0 && (
                              <p>
                                {order.taxInclusive === false ? 'GST' : 'Included GST'} ({order.taxRate || 18}%): {formatINR(order.taxAmount)}
                              </p>
                            )}
                            <p className="font-bold text-[#111111]">Grand Total: {formatINR(order.totalAmount)}</p>
                          </div>
                          <div className="space-y-1">
                            <p className="font-semibold text-[#111111]">
                              {isFailedOrder ? 'Payment Status & Logs' : 'Unit Economics & Payment'}
                            </p>
                            {isFailedOrder ? (
                              <p className="text-red-700 font-medium">
                                Payment failed — no invoice, bill, or dispatch slip generated.
                              </p>
                            ) : (
                              <>
                                <p>COGS: {formatINR(order.totalPurchaseCost)}</p>
                                <p className="text-emerald-700 font-semibold">
                                  Gross Profit: {formatINR((order.subtotal || 0) - (order.discountAmount || 0) - (order.totalPurchaseCost || 0))}
                                </p>
                              </>
                            )}
                            <p className="font-mono text-[11px] text-[#6F675C]">RZP Order: {order.razorpayOrderId || '—'}</p>
                            <p className="font-mono text-[11px] text-[#6F675C]">RZP Pay: {order.razorpayPaymentId || '—'}</p>
                            {order.paymentSummary?.refundedAmount > 0 && (
                              <p className="text-amber-800 font-semibold">
                                Refunded: {formatINR(order.paymentSummary.refundedAmount)} ({order.paymentSummary.refundId || 'Processed'})
                              </p>
                            )}
                            {['paid', 'partially_refunded'].includes(order.paymentStatus) && (
                              <button
                                type="button"
                                onClick={() => openActionModal('refund', order)}
                                className="mt-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 font-semibold cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" /> Issue / Partial Refund
                              </button>
                            )}
                          </div>
                          <div className="space-y-1">
                            <p className="font-semibold text-[#111111]">Latest Status Note</p>
                            {(order.statusHistory || []).slice(-3).map((h: any, idx: number) => (
                              <p key={idx} className="text-[#6F675C]">
                                <strong>{h.status}</strong>: {h.note || 'Updated'}
                              </p>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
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
            itemLabel="orders"
          />
        </>
      )}

      {/* Cancel Order & Process Refund Modal */}
      {actionModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          onClick={() => !modalSubmitting && setActionModal(null)}
        >
          <div
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto my-auto bg-white border border-[#E8E3DA] rounded-2xl sm:rounded-3xl p-4 sm:p-7 shadow-2xl space-y-5 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              disabled={modalSubmitting}
              onClick={() => setActionModal(null)}
              aria-label="Close dialog"
              className="absolute top-4 right-4 p-2 rounded-full text-[#777777] hover:text-[#111111] hover:bg-[#F8F6F1] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div>
              <p className="text-[10px] uppercase tracking-[0.22em] text-[#C5A46D] font-semibold">
                {actionModal.mode === 'cancel'
                  ? 'Order Cancellation'
                  : actionModal.mode === 'refund_request'
                  ? 'Refund Request'
                  : 'Razorpay Refund Processing'}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-normal text-[#111111] mt-1">
                {actionModal.mode === 'cancel'
                  ? `Cancel Order ${actionModal.order.orderNumber}`
                  : actionModal.mode === 'refund_request'
                  ? `Mark Refund Requested`
                  : `Process Refund — ${actionModal.order.orderNumber}`}
              </h2>
              <p className="text-xs text-[#6F675C] mt-1">
                {actionModal.order.shippingAddress?.fullName} • {actionModal.order.customerEmail}
              </p>
            </div>

            {/* Order Financial & Stock Snapshot */}
            <div className="p-4 rounded-2xl bg-[#FAF9F6] border border-[#E9DFD0] grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <p className="text-[#777777]">Order Total</p>
                <p className="font-bold text-sm text-[#111111]">{formatINR(actionModal.order.totalAmount)}</p>
              </div>
              <div>
                <p className="text-[#777777]">Payment Status</p>
                <p className="font-semibold capitalize text-[#111111]">{actionModal.order.paymentStatus.replace('_', ' ')}</p>
              </div>
              <div>
                <p className="text-[#777777]">Already Refunded</p>
                <p className="font-semibold text-[#111111]">
                  {formatINR(actionModal.order.paymentSummary?.refundedAmount || 0)}
                </p>
              </div>
            </div>

            <form onSubmit={submitActionModal} className="space-y-4">
              {/* Quick Reasons */}
              <div>
                <label className="block text-xs font-semibold text-[#111111] mb-1.5">
                  {actionModal.mode === 'cancel' ? 'Cancellation Reason *' : 'Refund / Status Note *'}
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {(actionModal.mode === 'cancel'
                    ? [
                        'Customer requested cancellation',
                        'Out of stock / fulfillment issue',
                        'Duplicate order',
                        'Unserviceable address'
                      ]
                    : [
                        'Order cancelled — full refund',
                        'Approved exception claim refund',
                        'Partial item adjustment'
                      ]
                  ).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setActionReason(preset)}
                      className={`px-2.5 py-1 rounded-full text-[11px] border cursor-pointer ${
                        actionReason === preset
                          ? 'bg-[#171717] text-[#C5A46D] border-[#171717] font-semibold'
                          : 'bg-white text-[#555555] border-[#E9DFD0] hover:border-[#C5A46D]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  required
                  rows={2}
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder="Enter reason for audit log and customer timeline..."
                  className="w-full px-3.5 py-2.5 border border-[#E9DFD0] rounded-xl text-xs bg-white focus:outline-none focus:border-[#C6A46A]"
                />
              </div>

              {/* Refund Toggle for Paid Cancellation */}
              {actionModal.mode === 'cancel' &&
                ['paid', 'partially_refunded'].includes(actionModal.order.paymentStatus) && (
                  <div className="p-4 rounded-2xl border border-[#E9DFD0] bg-[#FAF9F6] space-y-3 text-xs">
                    <p className="font-semibold text-[#111111]">Payment Refund Action</p>
                    <div className="grid sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setProcessRefundNow(true)}
                        className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                          processRefundNow
                            ? 'bg-[#171717] text-white border-[#171717]'
                            : 'bg-white text-[#111111] border-[#E9DFD0]'
                        }`}
                      >
                        <p className="font-semibold">Cancel &amp; Refund Now</p>
                        <p className={`text-[11px] mt-0.5 ${processRefundNow ? 'text-[#C5A46D]' : 'text-[#6F675C]'}`}>
                          Restore stock &amp; issue refund
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setProcessRefundNow(false)}
                        className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                          !processRefundNow
                            ? 'bg-[#171717] text-white border-[#171717]'
                            : 'bg-white text-[#111111] border-[#E9DFD0]'
                        }`}
                      >
                        <p className="font-semibold">Cancel Only (Refund Later)</p>
                        <p className={`text-[11px] mt-0.5 ${!processRefundNow ? 'text-[#C5A46D]' : 'text-[#6F675C]'}`}>
                          Restore stock, keep Refund button
                        </p>
                      </button>
                    </div>
                  </div>
                )}

              {/* Refund Amount & Channel Controls */}
              {(actionModal.mode === 'refund' ||
                (actionModal.mode === 'cancel' &&
                  processRefundNow &&
                  ['paid', 'partially_refunded'].includes(actionModal.order.paymentStatus))) && (
                <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 space-y-3 text-xs">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="block font-semibold text-[#111111]">
                          Refund Amount (INR) *
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const maxRef = Math.max(
                              0,
                              actionModal.order.totalAmount - Number(actionModal.order.paymentSummary?.refundedAmount || 0)
                            );
                            setRefundAmountInput((maxRef * 0.6).toFixed(2));
                          }}
                          className="text-[10px] font-semibold text-[#9E7E49] hover:underline cursor-pointer"
                        >
                          After 40% Maintenance Fee (60%)
                        </button>
                      </div>
                      <input
                        type="number"
                        step="0.01"
                        min="1"
                        max={Math.max(
                          1,
                          Number(
                            (
                              actionModal.order.totalAmount -
                              Number(actionModal.order.paymentSummary?.refundedAmount || 0)
                            ).toFixed(2)
                          )
                        )}
                        required
                        value={refundAmountInput}
                        onChange={(e) => setRefundAmountInput(e.target.value)}
                        className="w-full px-3.5 py-2 border border-[#E9DFD0] rounded-xl text-sm bg-white font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#111111] mb-1">
                        Refund Channel
                      </label>
                      <LuxurySelect
                        value={refundMode}
                        onChange={(v) => setRefundMode(v as 'razorpay' | 'manual')}
                        className="w-full"
                        ariaLabel="Refund channel"
                        options={[
                          { value: 'razorpay', label: 'Razorpay Instant Refund API' },
                          { value: 'manual', label: 'Manual / Dashboard Refund Ref' }
                        ]}
                      />
                    </div>
                  </div>

                  {refundMode === 'manual' && (
                    <div>
                      <label className="block font-semibold text-[#111111] mb-1">
                        Bank / Razorpay Dashboard Refund Reference (Optional)
                      </label>
                      <input
                        value={manualReference}
                        onChange={(e) => setManualReference(e.target.value)}
                        placeholder="e.g. rfnd_... or UTR reference"
                        className="w-full px-3.5 py-2 border border-[#E9DFD0] rounded-xl text-xs bg-white"
                      />
                    </div>
                  )}

                  <p className="text-[11px] text-emerald-800">
                    Inventory will automatically return to warehouse stock and any pending courier docket will be marked cancelled.
                  </p>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={modalSubmitting}
                  onClick={() => setActionModal(null)}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-full border border-[#E9DFD0] text-xs font-semibold text-[#555555] hover:text-[#111111] cursor-pointer"
                >
                  Keep Order
                </button>
                <button
                  type="submit"
                  disabled={modalSubmitting}
                  className={`w-full sm:w-auto px-6 py-2.5 rounded-full text-xs font-semibold text-white cursor-pointer disabled:opacity-50 ${
                    actionModal.mode === 'cancel' ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  {modalSubmitting
                    ? 'Processing...'
                    : actionModal.mode === 'cancel'
                    ? processRefundNow && ['paid', 'partially_refunded'].includes(actionModal.order.paymentStatus)
                      ? `Cancel & Refund ${formatINR(Number(refundAmountInput || actionModal.order.totalAmount))}`
                      : 'Confirm Cancellation'
                    : actionModal.mode === 'refund_request'
                    ? 'Mark Refund Requested'
                    : `Process Refund ${formatINR(Number(refundAmountInput || actionModal.order.totalAmount))}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Pack & Shipmozo Dispatch Modal */}
      {shipModalOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          onClick={() => !shippingSubmitting && setShipModalOrder(null)}
        >
          <div
            className="w-full max-w-md bg-white border border-[#E8E3DA] rounded-2xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              disabled={shippingSubmitting}
              onClick={() => setShipModalOrder(null)}
              aria-label="Close dispatch dialog"
              className="absolute top-4 right-4 p-2 rounded-full text-[#777777] hover:text-[#111111] hover:bg-[#F8F6F1] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <div>
              <p className="text-[10px] uppercase tracking-[0.22em] text-[#C5A46D] font-semibold">
                {shipProvider === 'ilogistics' ? 'iLogistics Dispatch' : shipProvider === 'shipmozo' ? 'Shipmozo Dispatch' : 'Logistics Dispatch'}
              </p>
              <h2 className="font-display text-2xl font-normal text-[#111111] mt-1">
                Book Parcel — {shipModalOrder.orderNumber}
              </h2>
              <p className="text-xs text-[#6F675C] mt-1">
                {shipModalOrder.shippingAddress?.fullName} • {shipModalOrder.shippingAddress?.city} ({shipModalOrder.shippingAddress?.pincode})
              </p>
            </div>
            <form onSubmit={submitShipOrder} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Parcel Weight (kg)</label>
                  <input
                    type="number"
                    step="0.05"
                    min="0.1"
                    required
                    value={shipWeightKg}
                    onChange={(e) => setShipWeightKg(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Warehouse ID {shipWarehouseMissing ? '(Required)' : '(Optional)'}</label>
                  <input
                    placeholder={shipWarehouseMissing ? 'Enter iLogistics Pickup ID' : 'Uses default warehouse'}
                    value={shipWarehouseId}
                    onChange={(e) => setShipWarehouseId(e.target.value)}
                    className={`w-full px-3 py-2 border rounded-xl ${
                      shipWarehouseMissing && !shipWarehouseId.trim() ? 'border-amber-400 bg-amber-50/40' : 'border-[#E9DFD0]'
                    }`}
                  />
                </div>
              </div>
              {shipWarehouseMissing && !shipWarehouseId.trim() && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex flex-wrap items-center justify-between gap-2">
                  <span>Paste your Pickup Address ID above, or save it once in Delivery Rules.</span>
                  <Link href="/astar-portal/settings/shipping" className="font-semibold underline text-[#111111]">
                    Open Delivery Rules →
                  </Link>
                </div>
              )}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Length (cm)</label>
                  <input type="number" min="1" required value={shipLengthCm} onChange={(e) => setShipLengthCm(e.target.value)} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Breadth (cm)</label>
                  <input type="number" min="1" required value={shipBreadthCm} onChange={(e) => setShipBreadthCm(e.target.value)} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Height (cm)</label>
                  <input type="number" min="1" required value={shipHeightCm} onChange={(e) => setShipHeightCm(e.target.value)} className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl" />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  Courier Partner {loadingCouriers ? '(Checking live rates...)' : ''}
                </label>
                <select
                  value={shipCourierId}
                  onChange={(e) => setShipCourierId(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl bg-white"
                >
                  <option value="">
                    {shipAutoMode === 'manual'
                      ? 'Use Partner Default Courier'
                      : shipAutoMode === 'fastest'
                      ? `Auto-select Fastest Courier${shipRecommended?.courierName ? ` (${shipRecommended.courierName}${shipRecommended.rate ? ` — ₹${shipRecommended.rate}` : ''})` : ''}`
                      : shipAutoMode === 'surface_lowest_cost'
                      ? `Auto-select Lowest Cost Surface${shipRecommended?.courierName ? ` (${shipRecommended.courierName}${shipRecommended.rate ? ` — ₹${shipRecommended.rate}` : ''})` : ''}`
                      : `Auto-assign Lowest Cost Partner${shipRecommended?.courierName ? ` (${shipRecommended.courierName}${shipRecommended.rate ? ` — ₹${shipRecommended.rate}` : ''})` : ''}`}
                  </option>
                  {shipCouriers.map((c) => (
                    <option key={String(c.courierCompanyId)} value={String(c.courierCompanyId)}>
                      {c.courierName}
                      {c.isSurface ? ' [Surface]' : ''}
                      {c.rate ? ` — ₹${c.rate}` : ''}
                      {c.etd ? ` (${c.etd}d)` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={shippingSubmitting}
                  onClick={() => setShipModalOrder(null)}
                  className="px-4 py-2 rounded-full border border-[#E9DFD0] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={shippingSubmitting}
                  className="px-5 py-2.5 rounded-full bg-[#171717] text-[#C5A46D] font-semibold cursor-pointer disabled:opacity-50"
                >
                  {shippingSubmitting
                    ? `Booking ${shipProvider === 'ilogistics' ? 'iLogistics' : shipProvider === 'shipmozo' ? 'Shipmozo' : 'Parcel'}...`
                    : 'Push & Assign AWB'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
