'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { PackageSearch, Truck } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatINR, formatISTDate } from '@/lib/format';
import { ButtonSpinner } from '@/components/ui/ButtonSpinner';

function TrackOrderInner() {
  const searchParams = useSearchParams();
  const initialOrder = searchParams.get('orderNumber') || '';
  const initialContact = searchParams.get('contact') || '';
  const [orderNumber, setOrderNumber] = useState(initialOrder);
  const [contact, setContact] = useState(initialContact);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ order: any; shipment: any } | null>(null);
  const [error, setError] = useState('');

  const fetchTracking = useCallback(async (ord: string, ct: string) => {
    if (!ord.trim() || !ct.trim()) return;
    try {
      setLoading(true);
      setError('');
      const res = await apiFetch<{ data: { order: any; shipment: any } }>(
        `/orders/track?orderNumber=${encodeURIComponent(ord.trim())}&contact=${encodeURIComponent(ct.trim())}`
      );
      setResult(res.data);
    } catch (err: any) {
      setResult(null);
      setError(err.message || 'Order not found');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialOrder && initialContact) {
      fetchTracking(initialOrder, initialContact);
    }
  }, [initialOrder, initialContact, fetchTracking]);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetchTracking(orderNumber, contact);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-14 space-y-6 sm:space-y-8">
      <div className="text-center border-b border-[#E8E3DA] pb-6 sm:pb-8">
        <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-[#C6A46A] font-medium">
          Order Tracking
        </p>
        <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-normal mt-1.5 mb-2 text-[#111111]">
          Track Your Order
        </h1>
        <p className="text-xs sm:text-sm text-[#777777] max-w-xl mx-auto leading-relaxed">
          Enter your ASTAR PERFUME order number and the email address or mobile number used at checkout.
        </p>
      </div>

      <form onSubmit={handleTrack} className="bg-white border border-[#E8E3DA] rounded-3xl p-5 sm:p-7 grid sm:grid-cols-12 gap-4 items-end">
        <div className="sm:col-span-5">
          <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5">
            Order Number
          </label>
          <input
            required
            placeholder="AST-739204"
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            className="w-full px-4 py-3 border border-[#E8E3DA] bg-[#F8F6F1]/60 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#C6A46A]"
          />
        </div>
        <div className="sm:col-span-4">
          <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5">
            Email or Mobile
          </label>
          <input
            required
            placeholder="Email or 10-digit mobile"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            className="w-full px-4 py-3 border border-[#E8E3DA] bg-[#F8F6F1]/60 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#C6A46A]"
          />
        </div>
        <div className="sm:col-span-3">
          <button
            type="submit"
            disabled={loading}
            className="w-full h-[46px] inline-flex items-center justify-center gap-2 px-5 rounded-full bg-[#111111] text-white font-label text-[11px] font-semibold uppercase tracking-[0.18em] hover:bg-[#C6A46A] hover:text-[#111111] transition-colors cursor-pointer disabled:opacity-70"
          >
            {loading ? (
              <ButtonSpinner />
            ) : (
              <>
                <PackageSearch className="w-4 h-4" /> Track
              </>
            )}
          </button>
        </div>
      </form>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700">
          {error}
        </div>
      )}

      {result && (
        <div className="bg-white border border-[#E8E3DA] rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap justify-between items-center gap-3 border-b border-[#F1EDE5] pb-5">
            <div>
              <p className="font-label text-[10px] uppercase tracking-[0.2em] text-[#C6A46A] font-medium">
                Order Number
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-normal text-[#111111] mt-0.5">
                {result.order.orderNumber}
              </h2>
              <p className="text-xs text-[#777777] mt-0.5">Placed {formatISTDate(result.order.placedAt)}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-4 py-1.5 rounded-full font-label text-[10px] uppercase tracking-[0.14em] font-semibold ${
                  result.order.orderStatus === 'Failed' || result.order.orderStatus === 'Cancelled'
                    ? 'bg-red-600 text-white'
                    : 'bg-[#111111] text-[#C6A46A]'
                }`}
              >
                {result.order.orderStatus}
              </span>
              <span
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium capitalize border ${
                  result.order.paymentStatus === 'failed'
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : result.order.paymentStatus === 'paid'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-[#F8F6F1] text-[#555555] border-[#E8E3DA]'
                }`}
              >
                Payment: {result.order.paymentStatus}
              </span>
            </div>
          </div>

          {result.shipment && (
            <div className="p-4 sm:p-5 rounded-2xl bg-[#F8F6F1] border border-[#E8E3DA] text-xs sm:text-sm space-y-1.5">
              <p className="font-semibold text-[#111111] flex items-center gap-2">
                <Truck className="w-4 h-4 text-[#C6A46A]" /> Courier: {result.shipment.courierName || 'Assigning'}
              </p>
              <p className="text-[#555555]">
                AWB Number: <span className="font-mono text-[#111111]">{result.shipment.awbCode || 'Pending AWB'}</span>
              </p>
              <p className="text-[#555555]">
                Current Shipment Status: <strong className="text-[#111111]">{result.shipment.currentStatus}</strong>
              </p>
            </div>
          )}

          <div>
            <h3 className="font-label text-[10px] uppercase tracking-[0.22em] font-semibold text-[#C6A46A] mb-3.5">
              Order Updates
            </h3>
            <div className="space-y-3">
              {(result.order.statusHistory || []).map((step: any, i: number) => (
                <div
                  key={i}
                  className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1 text-xs border-l-2 border-[#C6A46A] pl-4 py-1"
                >
                  <div>
                    <p className="font-semibold text-[#111111]">{step.status}</p>
                    <p className="text-[#666666]">{step.note}</p>
                  </div>
                  <span className="text-[#888888] shrink-0">{formatISTDate(step.timestamp)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-[#F1EDE5] pt-4 flex justify-between items-center text-sm font-semibold text-[#111111]">
            <span>Order Total</span>
            <span>{formatINR(result.order.totalAmount)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TrackOrderPage() {
  return (
    <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center px-4 text-sm text-[#777777]">Loading tracking...</div>}>
      <TrackOrderInner />
    </Suspense>
  );
}
