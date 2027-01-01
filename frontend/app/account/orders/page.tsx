'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { FileText, LifeBuoy, Package, RotateCcw, Truck } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { API_URL, apiFetch, getAccessToken } from '@/lib/api';
import { formatINR, formatISTDate } from '@/lib/format';

const RETRY_WINDOW_MS = 4 * 60 * 1000;
const COMPLETE_WINDOW_MS = (4 * 60 + 20) * 1000;

function formatCountdown(ms: number) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

function getOrderStatusBadge(order: any) {
  if (order.paymentStatus === 'failed' || order.orderStatus === 'Failed') {
    return {
      label: 'Payment Failed',
      cls: 'bg-red-50 text-red-700 border-red-200'
    };
  }
  if (order.orderStatus === 'Cancelled') {
    return {
      label: order.paymentStatus === 'refunded' ? 'Cancelled • Refunded' : 'Cancelled',
      cls: 'bg-red-50 text-red-700 border-red-200'
    };
  }
  if (order.orderStatus === 'Refunded' || order.paymentStatus === 'refunded') {
    return { label: 'Refunded', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
  }
  if (order.orderStatus === 'Pending Payment') {
    return { label: 'Awaiting Payment', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
  }
  if (order.orderStatus === 'Delivered' || order.orderStatus === 'Confirmed') {
    return { label: order.orderStatus, cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  }
  return { label: order.orderStatus, cls: 'bg-[#F8F6F1] text-[#111111] border-[#E8E3DA]' };
}

export default function MyOrdersPage() {
  const { user, authLoading, openAuthModal } = useStore();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const expiredSyncRef = useRef<Set<string>>(new Set());

  const loadOrders = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    try {
      const res = await apiFetch<{ data: any[] }>('/orders/my');
      setOrders(res.data || []);
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    const hasActivePending = orders.some(
      (o) =>
        ['pending', 'failed'].includes(o.paymentStatus) &&
        ['Pending Payment', 'Failed'].includes(o.orderStatus) &&
        new Date(o.placedAt || o.createdAt).getTime() + COMPLETE_WINDOW_MS > Date.now()
    );
    if (!hasActivePending) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [orders]);

  useEffect(() => {
    const newlyExpired = orders.find(
      (o) =>
        o.paymentStatus === 'pending' &&
        o.orderStatus === 'Pending Payment' &&
        new Date(o.placedAt || o.createdAt).getTime() + COMPLETE_WINDOW_MS <= nowMs &&
        !expiredSyncRef.current.has(o._id)
    );
    if (newlyExpired) {
      expiredSyncRef.current.add(newlyExpired._id);
      loadOrders();
    }
  }, [orders, nowMs, loadOrders]);

  const openInvoice = async (orderId: string) => {
    const token = getAccessToken();
    const res = await fetch(`${API_URL}/orders/${orderId}/invoice`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include'
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
  };

  if (authLoading || loading) {
    return <div className="p-16 text-center text-sm text-[#777777]">Loading your orders...</div>;
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-12 sm:py-20 text-center space-y-5">
        <Package className="w-8 h-8 sm:w-9 sm:h-9 text-[#C6A46A] mx-auto" />
        <div>
          <h1 className="font-display text-xl sm:text-4xl font-normal text-[#111111]">My Orders</h1>
          <p className="text-[11px] sm:text-sm text-[#777777] mt-1.5">
            Sign in to view your orders or track a parcel with your order number.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="px-5 py-2.5 sm:px-7 sm:py-3 rounded-xl bg-[#111111] text-white font-label text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.16em] hover:bg-[#C6A46A] hover:text-[#111111] transition-colors cursor-pointer"
          >
            Sign In
          </button>
          <Link
            href="/track-order"
            className="px-5 py-2.5 sm:px-7 sm:py-3 rounded-xl bg-white border border-[#E8E3DA] font-label text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.16em] text-[#111111] hover:border-[#C6A46A] transition-colors"
          >
            Track Order
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-14 space-y-6 sm:space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E8E3DA] pb-5 sm:pb-6">
        <div>
          <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-[#C6A46A] font-medium">
            Order History
          </p>
          <h1 className="font-display text-2xl sm:text-4xl font-normal text-[#111111] mt-1">
            My Orders
          </h1>
        </div>
        <Link
          href="/no-return-policy"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-[#E8E3DA] font-label text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.14em] text-[#111111] hover:border-[#C6A46A] transition-colors"
        >
          <LifeBuoy className="w-3.5 h-3.5 text-[#9E7E49]" /> Report Issue
        </Link>
      </div>

      {orders.length === 0 ? (
        <div className="bg-white border border-[#E8E3DA] rounded-3xl p-10 text-center space-y-3">
          <Package className="w-8 h-8 text-[#C6A46A] mx-auto" />
          <p className="font-display text-2xl text-[#111111]">No orders yet</p>
          <Link
            href="/shop"
            className="inline-block px-6 py-3 rounded-xl bg-[#111111] text-white font-label text-[11px] font-semibold uppercase tracking-[0.16em] hover:bg-[#C6A46A] hover:text-[#111111] transition-colors"
          >
            Shop Perfumes
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const badge = getOrderStatusBadge(order);
            const remainingRetryMs =
              new Date(order.placedAt || order.createdAt).getTime() + RETRY_WINDOW_MS - nowMs;
            const canRetry =
              ['pending', 'failed'].includes(order.paymentStatus) &&
              ['Pending Payment', 'Failed'].includes(order.orderStatus) &&
              remainingRetryMs > 0;
            const shippingCost = Number(order.shippingCharge || 0);
            const discountAmount = Number(order.discountAmount || 0);
            const trackContact = order.customerEmail || order.customerPhone || '';

            return (
              <div
                key={order._id}
                className="bg-white border border-[#E8E3DA] rounded-2xl p-4 sm:p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#F1EDE5] pb-3.5">
                  <div>
                    <p className="text-sm sm:text-base font-semibold text-[#111111] tabular-nums tracking-tight">
                      {order.orderNumber}
                    </p>
                    <p className="text-xs text-[#777777] mt-0.5 tabular-nums">{formatISTDate(order.placedAt)}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${badge.cls}`}>
                      {badge.label}
                    </span>

                    {order.paymentStatus === 'paid' && (
                      <>
                        <Link
                          href={`/track-order?orderNumber=${encodeURIComponent(order.orderNumber)}&contact=${encodeURIComponent(trackContact)}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#E8E3DA] bg-[#F8F6F1] text-[#111111] font-label text-[10px] font-semibold uppercase tracking-[0.12em] hover:border-[#C6A46A] transition-colors"
                        >
                          <Truck className="w-3 h-3 text-[#9E7E49]" /> Track
                        </Link>
                        <button
                          type="button"
                          onClick={() => openInvoice(order._id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#111111] text-white font-label text-[10px] font-semibold uppercase tracking-[0.12em] hover:bg-[#C6A46A] hover:text-[#111111] transition-colors cursor-pointer"
                        >
                          <FileText className="w-3 h-3" /> Invoice
                        </button>
                      </>
                    )}

                    {canRetry && (
                      <Link
                        href={`/checkout?retryOrderId=${order._id}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#111111] text-[#C6A46A] font-semibold text-xs hover:bg-[#C6A46A] hover:text-[#111111] transition-colors tabular-nums"
                      >
                        <RotateCcw className="w-3 h-3" /> Pay Now ({formatCountdown(remainingRetryMs)})
                      </Link>
                    )}
                  </div>
                </div>

                <div className="space-y-2 text-xs sm:text-sm text-[#4A443B]">
                  {(order.items || []).map((item: any) => (
                    <div key={item._id} className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate">
                        {item.productName} ({item.sizeLabel}) × {item.quantity}
                      </span>
                      <span className="font-medium text-[#111111] shrink-0 tabular-nums">
                        {formatINR(item.lineTotal)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-[#F1EDE5] space-y-1.5 text-xs sm:text-sm">
                  {discountAmount > 0 && (
                    <div className="flex items-center justify-between text-emerald-700">
                      <span>Discount{order.couponCode ? ` (${order.couponCode})` : ''}</span>
                      <span className="tabular-nums font-medium">-{formatINR(discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-[#777777]">
                    <span>Shipping</span>
                    <span className="tabular-nums font-medium text-[#111111]">
                      {shippingCost === 0 ? 'Free' : formatINR(shippingCost)}
                    </span>
                  </div>
                  {order.gstEnabled && Number(order.taxAmount || 0) > 0 && (
                    <div className="flex items-center justify-between text-[#777777]">
                      <span>{order.taxInclusive === false ? 'GST' : 'Included GST'}</span>
                      <span className="tabular-nums">{formatINR(order.taxAmount)}</span>
                    </div>
                  )}
                  <div className="pt-2 border-t border-[#F5F1EA] flex items-center justify-between text-sm font-semibold text-[#111111]">
                    <span>{order.paymentStatus === 'paid' ? 'Total Paid' : 'Order Total'}</span>
                    <span className="tabular-nums text-base">{formatINR(order.totalAmount)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
