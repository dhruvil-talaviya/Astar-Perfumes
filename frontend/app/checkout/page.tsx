'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Script from 'next/script';
import { motion } from 'motion/react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertCircle,
  CheckCircle2,
  Lock,
  MapPin,
  RotateCcw
} from 'lucide-react';
import { ButtonSpinner } from '@/components/ui/ButtonSpinner';
import { useStore } from '@/context/StoreContext';
import { apiFetch } from '@/lib/api';
import { ensureRazorpayScript } from '@/lib/razorpayClient';
import { formatINR } from '@/lib/format';
import {
  INDIAN_MOBILE_REGEX,
  INDIAN_PINCODE_REGEX,
  isValidIndianPincode,
  isValidStrictEmail,
  sanitizeDigits
} from '@/lib/validation';
import { LuxurySelect } from '@/components/ui/LuxurySelect';
import { IndianCityInput } from '@/components/ui/IndianCityInput';
import { INDIAN_STATE_OPTIONS, lookupIndianPincode } from '@/lib/indiaLocations';
import type { Address } from '@/types';

declare global {
  interface Window {
    Razorpay: any;
  }
}

const checkoutSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter recipient full name'),
  email: z.string().trim().refine(isValidStrictEmail, 'Enter a valid email ID (e.g. name@domain.com)'),
  phone: z.string().trim().regex(INDIAN_MOBILE_REGEX, 'Enter a valid 10-digit Indian mobile number'),
  line1: z.string().trim().min(4, 'Enter street/flat address'),
  line2: z.string().optional(),
  landmark: z.string().optional(),
  city: z.string().trim().min(2, 'City is required'),
  state: z.string().trim().min(2, 'State is required'),
  pincode: z.string().trim().regex(INDIAN_PINCODE_REGEX, 'Enter a valid 6-digit Indian pincode'),
  noReturnAcknowledged: z.literal(true, {
    error: 'Please accept the No-Return Policy before proceeding to payment.'
  })
});

const RETRY_WINDOW_MS = 4 * 60 * 1000;
const COMPLETE_WINDOW_MS = (4 * 60 + 20) * 1000;
const RAZORPAY_TIMEOUT_SECONDS = 240;

function formatCountdown(ms: number) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

type CheckoutForm = z.infer<typeof checkoutSchema>;

export default function CheckoutPage() {
  const router = useRouter();
  const { user, authLoading, cart, refreshCart, removeCoupon, showToast } = useStore();
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);
  const [quote, setQuote] = useState<{
    subtotal: number;
    discountAmount: number;
    shippingCharge: number;
    gstEnabled?: boolean;
    taxRate?: number;
    taxInclusive?: boolean;
    taxAmount: number;
    totalAmount: number;
  } | null>(null);
  const [processing, setProcessing] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderNumber: string;
    totalAmount: number;
    paymentId: string;
    contact: string;
  } | null>(null);
  const [failedOrder, setFailedOrder] = useState<{
    orderId: string;
    orderNumber: string;
    totalAmount: number;
    reason: string;
    paymentId?: string;
    placedAt?: string;
    items?: Array<{ productName: string; sizeLabel: string; quantity: number; lineTotal: number }>;
    addressSummary?: string;
    prefill?: { name: string; email: string; contact: string };
  } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const skipNextPinLookupRef = useRef(false);
  const expiredSyncOrderRef = useRef<string | null>(null);
  const latestFailureRef = useRef<{
    orderId: string;
    orderNumber: string;
    totalAmount: number;
    reason: string;
    paymentId?: string;
    placedAt?: string;
  } | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors }
  } = useForm<CheckoutForm>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      fullName: user?.name || '',
      email: user?.email || '',
      phone: user?.phone || '',
      line1: '',
      line2: '',
      landmark: '',
      city: '',
      state: '',
      pincode: ''
    }
  });

  const watchedState = watch('state');
  const watchedCity = watch('city');
  const watchedPincode = watch('pincode');

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login?redirect=/checkout');
      return;
    }
    if (user) {
      setValue('fullName', user.name);
      setValue('email', user.email);
      if (user.phone) setValue('phone', user.phone);
      apiFetch<{ data: Address[] }>('/auth/addresses')
        .then((res) => {
          const list = res.data || [];
          setSavedAddresses(list);
          const def = list.find((a) => a.isDefault) || list[0];
          if (def) fillAddress(def);
        })
        .catch(() => {});
    }
  }, [authLoading, user, router, setValue]);

  useEffect(() => {
    if (confirmedOrder || failedOrder) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [confirmedOrder, failedOrder]);

  useEffect(() => {
    if (!failedOrder?.placedAt) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [failedOrder?.placedAt]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (confirmedOrder) {
        sessionStorage.removeItem('astar_pending_checkout_order');
      } else if (failedOrder?.orderId) {
        sessionStorage.setItem('astar_pending_checkout_order', JSON.stringify(failedOrder));
      }
    } catch {
      // ignore storage errors
    }
  }, [failedOrder, confirmedOrder]);

  useEffect(() => {
    if (!failedOrder?.orderId || !failedOrder.placedAt) return;
    const placedMs = new Date(failedOrder.placedAt).getTime();
    const failAtMs = placedMs + COMPLETE_WINDOW_MS;
    if (nowMs >= failAtMs && expiredSyncOrderRef.current !== failedOrder.orderId) {
      expiredSyncOrderRef.current = failedOrder.orderId;
      apiFetch(`/orders/${failedOrder.orderId}`).catch(() => {});
    }
  }, [failedOrder?.orderId, failedOrder?.placedAt, nowMs]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const retryId = new URLSearchParams(window.location.search).get('retryOrderId');
    let savedPending: any = null;
    if (!retryId) {
      try {
        const raw = sessionStorage.getItem('astar_pending_checkout_order');
        if (raw) savedPending = JSON.parse(raw);
      } catch {
        savedPending = null;
      }
    }
    const targetId = retryId || savedPending?.orderId;
    if (!targetId) return;
    apiFetch<{ data: { order: any } }>(`/orders/${targetId}`)
      .then((res) => {
        const ord = res.data?.order;
        if (!ord || ord.paymentStatus === 'paid' || !['Pending Payment', 'Failed'].includes(ord.orderStatus)) {
          try {
            sessionStorage.removeItem('astar_pending_checkout_order');
          } catch {
            // ignore
          }
          return;
        }
        const placedAt = ord.placedAt || ord.createdAt;
        if (placedAt && Date.now() - new Date(placedAt).getTime() > COMPLETE_WINDOW_MS) {
          try {
            sessionStorage.removeItem('astar_pending_checkout_order');
          } catch {
            // ignore
          }
          if (retryId) {
            showToast(`Payment window ended for ${ord.orderNumber}. You can place a new order below.`, 'info');
            window.history.replaceState({}, '', '/checkout');
          }
          return;
        }
        const lastNote = ord.statusHistory?.[ord.statusHistory.length - 1]?.note;
        setFailedOrder({
          orderId: ord._id,
          orderNumber: ord.orderNumber,
          totalAmount: ord.totalAmount,
          reason: lastNote || savedPending?.reason || 'Payment was not completed.',
          placedAt,
          items: (ord.items || []).map((i: any) => ({
            productName: i.productName,
            sizeLabel: i.sizeLabel,
            quantity: i.quantity,
            lineTotal: i.lineTotal
          })),
          addressSummary: ord.shippingAddress
            ? `${ord.shippingAddress.fullName}, ${ord.shippingAddress.city} - ${ord.shippingAddress.pincode}`
            : savedPending?.addressSummary || '',
          prefill: savedPending?.prefill || {
            name: ord.shippingAddress?.fullName || '',
            email: ord.customerEmail || '',
            contact: ord.customerPhone || ''
          }
        });
      })
      .catch(() => {});
  }, [showToast]);

  const fillAddress = (addr: Address) => {
    skipNextPinLookupRef.current = true;
    setValue('fullName', addr.fullName);
    setValue('phone', addr.phone);
    setValue('line1', addr.line1);
    setValue('line2', addr.line2 || '');
    setValue('landmark', addr.landmark || '');
    setValue('city', addr.city);
    setValue('state', addr.state);
    setValue('pincode', addr.pincode);
  };

  useEffect(() => {
    const cleanPin = String(watchedPincode || '').trim();
    if (!isValidIndianPincode(cleanPin)) return;
    if (skipNextPinLookupRef.current) {
      skipNextPinLookupRef.current = false;
      return;
    }

    let cancelled = false;
    lookupIndianPincode(cleanPin).then((res) => {
      if (cancelled || !res) return;
      if (res.state) {
        setValue('state', res.state, { shouldValidate: true });
      }
      if (res.city) {
        setValue('city', res.city, { shouldValidate: true });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [watchedPincode, setValue]);

  useEffect(() => {
    if (!cart.items.length) return;
    const cleanPincode = String(watchedPincode || '').trim();
    if (cleanPincode && !isValidIndianPincode(cleanPincode)) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      apiFetch<{ data: any }>('/checkout/quote', {
        method: 'POST',
        body: JSON.stringify({
          items: cart.items.map((i) => ({ variantId: i.variant._id, quantity: i.quantity })),
          couponCode: cart.appliedCoupon?.code || '',
          state: watchedState,
          pincode: cleanPincode
        })
      })
        .then((res) => {
          if (!cancelled) setQuote(res.data);
        })
        .catch((err: any) => {
          if (cancelled) return;
          if (cart.appliedCoupon?.code && err?.code && (err.code.startsWith('COUPON_') || err.code === 'INVALID_COUPON')) {
            showToast(err.message || `Coupon ${cart.appliedCoupon.code} is no longer eligible`, 'info');
            removeCoupon().catch(() => {});
          }
        });
    }, 100);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cart.items, cart.appliedCoupon?.code, cart.discountAmount, cart.subtotal, watchedState, watchedPincode, removeCoupon, showToast]);

  const launchRazorpayCheckout = (
    order: { _id: string; orderNumber: string; totalAmount: number; placedAt?: string },
    razorpayOrder: { id: string; amount: number; currency: string; keyId: string; mode: string },
    prefill: { name: string; email: string; contact: string },
    snapshot?: {
      items?: Array<{ productName: string; sizeLabel: string; quantity: number; lineTotal: number }>;
      addressSummary?: string;
    }
  ) => {
    if (!window.Razorpay) {
      showToast('Payment window is still loading. Please try again in a moment.', 'error');
      setProcessing(false);
      return;
    }

    const checkoutKey = razorpayOrder.keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || '';
    if (!checkoutKey) {
      showToast('Payment gateway key is missing. Please contact support.', 'error');
      setProcessing(false);
      return;
    }

    const orderPlacedAt = order.placedAt || new Date().toISOString();
    latestFailureRef.current = null;

    const rzp = new window.Razorpay({
      key: checkoutKey,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      name: 'ASTAR PERFUME',
      description: `Order ${order.orderNumber}`,
      order_id: razorpayOrder.id,
      timeout: RAZORPAY_TIMEOUT_SECONDS,
      prefill,
      theme: { color: '#111111' },
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        try {
          latestFailureRef.current = null;
          setFailedOrder(null);
          await apiFetch('/checkout/verify-payment', {
            method: 'POST',
            body: JSON.stringify({
              orderId: order._id,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature
            })
          });
          setConfirmedOrder({
            orderNumber: order.orderNumber,
            totalAmount: order.totalAmount,
            paymentId: response.razorpay_payment_id,
            contact: prefill.email || prefill.contact
          });
          await refreshCart();
          showToast('Payment verified! Order confirmed.');
        } catch (err: any) {
          setFailedOrder((prev) => ({
            orderId: order._id,
            orderNumber: order.orderNumber,
            totalAmount: order.totalAmount,
            reason: err.message || 'Payment verification could not be completed.',
            paymentId: response.razorpay_payment_id,
            placedAt: prev?.placedAt || orderPlacedAt,
            items: snapshot?.items || prev?.items,
            addressSummary: snapshot?.addressSummary || prev?.addressSummary,
            prefill
          }));
        } finally {
          setProcessing(false);
        }
      },
      modal: {
        ondismiss: () => {
          setProcessing(false);
          if (latestFailureRef.current) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } else {
            const elapsed = Date.now() - new Date(orderPlacedAt).getTime();
            const timedOut = elapsed >= RETRY_WINDOW_MS;
            const dismissReason = timedOut
              ? 'Payment window (4 minutes) expired before completion.'
              : 'Payment window was closed before completing payment.';
            setFailedOrder({
              orderId: order._id,
              orderNumber: order.orderNumber,
              totalAmount: order.totalAmount,
              reason: dismissReason,
              placedAt: orderPlacedAt,
              items:
                snapshot?.items ||
                cart.items.map((i) => ({
                  productName: i.product.name,
                  sizeLabel: i.variant.sizeLabel,
                  quantity: i.quantity,
                  lineTotal: i.lineTotal
                })),
              addressSummary:
                snapshot?.addressSummary ||
                `${prefill.name}, ${watch('city') || ''} – ${watch('pincode') || ''}`.replace(/,\s*–/, ' –'),
              prefill
            });
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }
      }
    });

    rzp.on('payment.failed', async (resp: any) => {
      const failureReason = resp?.error?.description || resp?.error?.reason || 'Payment declined by bank';
      const failureCode = resp?.error?.code || '';
      const failedPayId = resp?.error?.metadata?.payment_id || '';
      const failedRzpOrderId = resp?.error?.metadata?.order_id || razorpayOrder.id;

      const failureInfo = {
        orderId: order._id,
        orderNumber: order.orderNumber,
        totalAmount: order.totalAmount,
        reason: failureReason,
        paymentId: failedPayId,
        placedAt: orderPlacedAt,
        items:
          snapshot?.items ||
          cart.items.map((i) => ({
            productName: i.product.name,
            sizeLabel: i.variant.sizeLabel,
            quantity: i.quantity,
            lineTotal: i.lineTotal
          })),
        addressSummary:
          snapshot?.addressSummary ||
          `${prefill.name}, ${watch('city') || ''} – ${watch('pincode') || ''}`.replace(/,\s*–/, ' –'),
        prefill
      };
      latestFailureRef.current = failureInfo;
      setFailedOrder(failureInfo);
      setProcessing(false);

      // Sync failed attempt silently in background without duplicating the error in a toast
      try {
        await apiFetch('/checkout/payment-failed', {
          method: 'POST',
          body: JSON.stringify({
            orderId: order._id,
            razorpayOrderId: failedRzpOrderId,
            razorpayPaymentId: failedPayId,
            reason: failureReason,
            code: failureCode
          })
        });
      } catch {
        // non-blocking status sync fallback
      }
    });

    rzp.open();
  };

  const handleRetryPayment = async () => {
    if (!failedOrder?.orderId) return;
    try {
      setProcessing(true);
      const rzpReady = await ensureRazorpayScript();
      if (!rzpReady) {
        setProcessing(false);
        showToast('Could not load Razorpay checkout. Please check your connection and try again.', 'error');
        return;
      }
      const res = await apiFetch<{
        data: {
          order: {
            _id: string;
            orderNumber: string;
            totalAmount: number;
            placedAt?: string;
            shippingAddress?: any;
            customerEmail?: string;
            customerPhone?: string;
          };
          razorpayOrder: { id: string; amount: number; currency: string; keyId: string; mode: string };
        };
      }>('/checkout/retry-order', {
        method: 'POST',
        body: JSON.stringify({ orderId: failedOrder.orderId })
      });

      const { order, razorpayOrder } = res.data;
      const prefill = failedOrder.prefill || {
        name: order.shippingAddress?.fullName || watch('fullName') || 'Customer',
        email: order.customerEmail || watch('email') || '',
        contact: order.customerPhone || watch('phone') || ''
      };
      launchRazorpayCheckout(order, razorpayOrder, prefill, {
        items: failedOrder.items,
        addressSummary: failedOrder.addressSummary
      });
    } catch (err: any) {
      setProcessing(false);
      if (err.code === 'RETRY_WINDOW_EXPIRED') {
        setFailedOrder((prev) =>
          prev
            ? {
                ...prev,
                placedAt: new Date(Date.now() - RETRY_WINDOW_MS - 1000).toISOString(),
                reason: err.message
              }
            : prev
        );
        return;
      }
      showToast(err.message || 'Could not start payment retry', 'error');
    }
  };

  const onSubmit = async (form: CheckoutForm) => {
    if (!cart.items.length) {
      showToast('Your bag is empty', 'error');
      return;
    }

    try {
      setProcessing(true);
      setFailedOrder(null);
      latestFailureRef.current = null;
      const rzpReady = await ensureRazorpayScript();
      if (!rzpReady) {
        setProcessing(false);
        showToast('Could not load Razorpay checkout. Please check your connection and try again.', 'error');
        return;
      }
      const idempotencyKey = `chk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      const orderRes = await apiFetch<{
        data: {
          order: { _id: string; orderNumber: string; totalAmount: number; placedAt?: string };
          razorpayOrder: { id: string; amount: number; currency: string; keyId: string; mode: string };
        };
      }>('/checkout/create-order', {
        method: 'POST',
        body: JSON.stringify({
          items: cart.items.map((i) => ({ variantId: i.variant._id, quantity: i.quantity })),
          shippingAddress: {
            fullName: form.fullName,
            phone: form.phone,
            email: form.email,
            line1: form.line1,
            line2: form.line2 || '',
            landmark: form.landmark || '',
            city: form.city,
            state: form.state,
            pincode: form.pincode,
            country: 'India'
          },
          couponCode: cart.appliedCoupon?.code || '',
          noReturnAcknowledged: true,
          idempotencyKey
        })
      });

      const { order, razorpayOrder } = orderRes.data;
      launchRazorpayCheckout(
        order,
        razorpayOrder,
        {
          name: form.fullName,
          email: form.email,
          contact: form.phone
        },
        {
          items: cart.items.map((i) => ({
            productName: i.product.name,
            sizeLabel: i.variant.sizeLabel,
            quantity: i.quantity,
            lineTotal: i.lineTotal
          })),
          addressSummary: `${form.fullName}, ${form.city} – ${form.pincode}`
        }
      );
    } catch (err: any) {
      setProcessing(false);
      if (typeof err?.code === 'string' && (err.code.startsWith('COUPON_') || err.code === 'INVALID_COUPON')) {
        await refreshCart();
      }
      showToast(
        err.code === 'RAZORPAY_NOT_CONFIGURED'
          ? 'Online payments are temporarily unavailable. Please try again shortly.'
          : err.message || 'Checkout could not be started',
        'error'
      );
    }
  };

  if (authLoading || !user) {
    return (
      <div className="min-h-[calc(100dvh-4rem)] sm:min-h-[calc(100dvh-5rem)] flex items-center justify-center px-4">
        <p className="font-label text-[11px] uppercase tracking-[0.2em] text-[#777777]">
          {authLoading ? 'Preparing secure checkout...' : 'Redirecting to sign in...'}
        </p>
      </div>
    );
  }

  if (confirmedOrder) {
    const trackHref = confirmedOrder.contact
      ? `/track-order?orderNumber=${encodeURIComponent(confirmedOrder.orderNumber)}&contact=${encodeURIComponent(confirmedOrder.contact)}`
      : `/track-order?orderNumber=${encodeURIComponent(confirmedOrder.orderNumber)}`;

    return (
      <div className="min-h-[calc(100dvh-4rem)] sm:min-h-[calc(100dvh-5rem)] flex items-center justify-center px-4 py-8 sm:py-12 text-center">
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.32, ease: 'easeOut' }}
          className="w-full max-w-xl bg-white border border-[#E8E3DA] rounded-[28px] p-6 sm:p-10 shadow-sm space-y-5"
        >
          <motion.div
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 360, damping: 22, delay: 0.08 }}
            className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto"
          >
            <CheckCircle2 className="w-8 h-8 text-emerald-600" />
          </motion.div>
          <div>
            <p className="font-label text-[10px] uppercase tracking-[0.24em] text-[#C6A46A] font-medium">
              Order Confirmed
            </p>
            <h1 className="font-display text-xl sm:text-4xl font-normal mt-1 text-[#111111]">
              Thank You for Your Order
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-[#555555] leading-relaxed">
            Order <strong className="text-[#111111]">{confirmedOrder.orderNumber}</strong> ({formatINR(confirmedOrder.totalAmount)}) is confirmed and preparing for dispatch. A confirmation email with your PDF invoice has been sent.
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 sm:gap-3 pt-2">
            <Link
              href={trackHref}
              className="px-5 py-2.5 sm:px-7 sm:py-3 rounded-full bg-[#111111] text-white font-label text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.16em] hover:bg-[#C6A46A] hover:text-[#111111] transition-colors"
            >
              Track Order
            </Link>
            <Link
              href="/shop"
              className="px-5 py-2.5 sm:px-7 sm:py-3 rounded-full border border-[#E8E3DA] font-label text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.16em] text-[#111111] hover:border-[#C6A46A] transition-colors"
            >
              Continue Shopping
            </Link>
          </div>
        </motion.div>
      </div>
    );
  }

  if (failedOrder) {
    const retryRemainingMs = failedOrder.placedAt
      ? Math.max(0, new Date(failedOrder.placedAt).getTime() + RETRY_WINDOW_MS - nowMs)
      : RETRY_WINDOW_MS;
    const completeRemainingMs = failedOrder.placedAt
      ? Math.max(0, new Date(failedOrder.placedAt).getTime() + COMPLETE_WINDOW_MS - nowMs)
      : COMPLETE_WINDOW_MS;
    const canRetry = retryRemainingMs > 0;
    const clearRetryState = () => {
      setFailedOrder(null);
      latestFailureRef.current = null;
      if (typeof window !== 'undefined') {
        try {
          sessionStorage.removeItem('astar_pending_checkout_order');
        } catch {
          // ignore
        }
        if (window.location.search.includes('retryOrderId')) {
          window.history.replaceState({}, '', '/checkout');
        }
      }
    };

    return (
      <div className="min-h-[calc(100dvh-4rem)] sm:min-h-[calc(100dvh-5rem)] flex items-center justify-center px-4 py-8 sm:py-12">
        <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" />

        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.26, ease: 'easeOut' }}
          className="w-full max-w-lg bg-white border border-[#E8E3DA] rounded-3xl p-6 sm:p-8 shadow-sm space-y-6"
        >
          {/* Status Header */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50 border border-red-200 font-label text-[10px] uppercase tracking-[0.16em] text-red-700 font-semibold">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {canRetry ? 'Payment Incomplete' : completeRemainingMs > 0 ? 'Payment Expiring' : 'Order Failed'}
              </span>
              <span className="text-xs font-medium text-[#777777] tabular-nums">
                {failedOrder.orderNumber}
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-normal text-[#111111]">
              {canRetry ? 'Complete Your Payment' : 'Payment Window Ended'}
            </h1>

            <p className="text-sm text-[#555555] leading-relaxed">
              {canRetry
                ? `${failedOrder.reason}. No amount was charged.`
                : 'Payment was not completed within 4 minutes 20 seconds, so this order has been marked as Failed. Your bag items remain saved.'}
            </p>

            {canRetry ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                <span className="font-medium leading-snug">
                  Complete payment within this timer, otherwise your order will fail automatically.
                </span>
                <span className="shrink-0 font-mono text-sm font-bold text-amber-950 bg-white border border-amber-300 px-3 py-1 rounded-lg tabular-nums">
                  {formatCountdown(retryRemainingMs)}
                </span>
              </div>
            ) : completeRemainingMs > 0 ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
                <span className="font-medium leading-snug">
                  4-minute payment window closed. Order will automatically fail in:
                </span>
                <span className="shrink-0 font-mono text-sm font-bold text-red-900 bg-white border border-red-300 px-3 py-1 rounded-lg tabular-nums">
                  {formatCountdown(completeRemainingMs)}
                </span>
              </div>
            ) : null}
          </div>

          {/* Order Summary Box */}
          <div className="rounded-2xl bg-[#F8F6F1] border border-[#E8E3DA] p-4 sm:p-5 space-y-3.5">
            <div className="flex items-baseline justify-between border-b border-[#E8E3DA] pb-3">
              <span className="text-xs font-medium uppercase tracking-[0.12em] text-[#777777]">
                Order Total
              </span>
              <span className="text-lg font-semibold text-[#111111] tabular-nums">
                {formatINR(failedOrder.totalAmount)}
              </span>
            </div>

            {failedOrder.items && failedOrder.items.length > 0 && (
              <div className="space-y-2.5 border-b border-[#E8E3DA] pb-3">
                {failedOrder.items.map((item, idx) => (
                  <div key={idx} className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-medium text-[#111111] leading-snug">
                        {item.productName}
                      </p>
                      <p className="text-[11px] text-[#777777] mt-0.5 tabular-nums">
                        {item.sizeLabel} • Qty {item.quantity}
                      </p>
                    </div>
                    <span className="text-xs sm:text-sm font-semibold text-[#111111] shrink-0 tabular-nums">
                      {formatINR(item.lineTotal)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {failedOrder.addressSummary && (
              <div className="flex items-start justify-between gap-4 text-xs">
                <span className="text-[#777777] shrink-0">Deliver to</span>
                <span className="text-right font-medium text-[#111111]">{failedOrder.addressSummary}</span>
              </div>
            )}

            <div className="flex items-center justify-between pt-0.5 text-xs">
              <span className="text-[#777777]">{canRetry ? 'Time remaining' : 'Status'}</span>
              {canRetry ? (
                <span className="font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full tabular-nums">
                  {formatCountdown(retryRemainingMs)}
                </span>
              ) : (
                <span className="font-semibold text-red-700 bg-red-50 border border-red-200 px-3 py-1 rounded-full">
                  Payment Failed
                </span>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="space-y-3">
            {canRetry ? (
              <>
                <button
                  type="button"
                  disabled={processing}
                  onClick={handleRetryPayment}
                  className="w-full h-[50px] inline-flex items-center justify-center gap-2.5 px-6 rounded-xl bg-[#111111] text-white hover:bg-[#C6A46A] hover:text-[#111111] transition-colors cursor-pointer disabled:opacity-70"
                >
                  {processing ? (
                    <ButtonSpinner />
                  ) : (
                    <>
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span className="font-label text-[11px] font-semibold uppercase tracking-[0.16em]">
                        Pay Now
                      </span>
                      <span className="h-3.5 w-px bg-current opacity-25" aria-hidden="true" />
                      <span className="font-sans text-sm font-semibold tabular-nums tracking-normal">
                        {formatINR(failedOrder.totalAmount)}
                      </span>
                    </>
                  )}
                </button>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <Link
                    href="/shop"
                    className="h-11 inline-flex items-center justify-center px-4 rounded-xl border border-[#E8E3DA] bg-white font-label text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.14em] text-[#111111] hover:border-[#C6A46A] transition-colors"
                  >
                    Add More Items
                  </Link>
                  <button
                    type="button"
                    onClick={clearRetryState}
                    className="h-11 inline-flex items-center justify-center px-4 rounded-xl border border-[#E8E3DA] bg-[#F8F6F1] font-label text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.14em] text-[#111111] hover:border-[#C6A46A] transition-colors cursor-pointer"
                  >
                    Place New Order
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={clearRetryState}
                  className="w-full h-[50px] inline-flex items-center justify-center px-6 rounded-xl bg-[#111111] text-white font-label text-[11px] font-semibold uppercase tracking-[0.18em] hover:bg-[#C6A46A] hover:text-[#111111] transition-colors cursor-pointer"
                >
                  Place New Order
                </button>
                <Link
                  href="/shop"
                  className="w-full h-11 inline-flex items-center justify-center px-4 rounded-xl border border-[#E8E3DA] bg-white font-label text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.14em] text-[#111111] hover:border-[#C6A46A] transition-colors"
                >
                  Add More Products
                </Link>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 border-b border-[#E8E3DA] pb-4 sm:pb-5 mb-6 sm:mb-8">
        <div>
          <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-[#C6A46A] font-medium">Checkout</p>
          <h1 className="font-display text-2xl sm:text-4xl font-normal mt-1">Delivery &amp; Payment</h1>
        </div>
        <div className="inline-flex items-center gap-2 text-xs px-3.5 py-2 rounded-full bg-white border border-[#E8E3DA] w-fit">
          <Lock className="w-3.5 h-3.5 text-[#C6A46A] shrink-0" />
          <span>Secure Checkout</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
        <form onSubmit={handleSubmit(onSubmit)} className="lg:col-span-2 space-y-6">
          {/* Saved Addresses */}
          {savedAddresses.length > 0 && (
            <div className="bg-white border border-[#E8E3DA] rounded-2xl p-5">
              <p className="font-label text-[10px] uppercase tracking-[0.2em] font-semibold text-[#C6A46A] mb-3">Saved Addresses</p>
              <div className="grid sm:grid-cols-2 gap-3">
                {savedAddresses.map((addr) => (
                  <button
                    key={addr._id}
                    type="button"
                    onClick={() => fillAddress(addr)}
                    className="p-3 rounded-xl border border-[#E8E3DA] text-left hover:border-[#C6A46A] text-xs"
                  >
                    <p className="font-semibold">{addr.label} — {addr.fullName}</p>
                    <p className="text-[#777777] mt-0.5">{addr.line1}, {addr.city} - {addr.pincode}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Delivery Details */}
          <div className="bg-white border border-[#E8E3DA] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-[#F0ECE4] pb-3">
              <MapPin className="w-4 h-4 text-[#C6A46A] shrink-0" />
              <h2 className="font-display text-xl sm:text-2xl font-normal">Delivery Details</h2>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Full Name *</label>
                <input {...register('fullName')} className="w-full px-3.5 py-2.5 border border-[#E8E3DA] rounded-xl text-sm focus:outline-none focus:border-[#C6A46A]" />
                {errors.fullName && <p className="text-xs text-red-600 mt-1">{errors.fullName.message}</p>}
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Email Address *</label>
                <input {...register('email')} type="email" className="w-full px-3.5 py-2.5 border border-[#E8E3DA] rounded-xl text-sm focus:outline-none focus:border-[#C6A46A]" />
                {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email.message}</p>}
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Mobile Number *</label>
                <input
                  {...register('phone', {
                    onChange: (e) => setValue('phone', sanitizeDigits(e.target.value, 10), { shouldValidate: true })
                  })}
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="10-digit mobile number"
                  className="w-full px-3.5 py-2.5 border border-[#E8E3DA] rounded-xl text-sm focus:outline-none focus:border-[#C6A46A]"
                />
                {errors.phone && <p className="text-xs text-red-600 mt-1">{errors.phone.message}</p>}
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Delivery Pincode *</label>
                <input
                  {...register('pincode', {
                    onChange: (e) => setValue('pincode', sanitizeDigits(e.target.value, 6), { shouldValidate: true })
                  })}
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="6-digit Indian pincode"
                  className="w-full px-3.5 py-2.5 border border-[#E8E3DA] rounded-xl text-sm focus:outline-none focus:border-[#C6A46A]"
                />
                {errors.pincode && <p className="text-xs text-red-600 mt-1">{errors.pincode.message}</p>}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Address Line 1 *</label>
              <input {...register('line1')} placeholder="House/Flat No, Building, Street" className="w-full px-3.5 py-2.5 border border-[#E8E3DA] rounded-xl text-sm focus:outline-none focus:border-[#C6A46A]" />
              {errors.line1 && <p className="text-xs text-red-600 mt-1">{errors.line1.message}</p>}
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Address Line 2</label>
                <input {...register('line2')} placeholder="Area / Colony" className="w-full px-3.5 py-2.5 border border-[#E8E3DA] rounded-xl text-sm focus:outline-none focus:border-[#C6A46A]" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Landmark</label>
                <input {...register('landmark')} className="w-full px-3.5 py-2.5 border border-[#E8E3DA] rounded-xl text-sm focus:outline-none focus:border-[#C6A46A]" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Indian State / UT *</label>
                <LuxurySelect
                  value={watchedState || ''}
                  onChange={(val) => {
                    const changed = val !== watchedState;
                    setValue('state', val, { shouldValidate: true });
                    if (changed) setValue('city', '', { shouldValidate: false });
                  }}
                  placeholder="Select State / UT"
                  className="w-full"
                  ariaLabel="Indian State or Union Territory"
                  options={INDIAN_STATE_OPTIONS}
                />
                {errors.state && <p className="text-xs text-red-600 mt-1">{errors.state.message}</p>}
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">City *</label>
                <IndianCityInput
                  stateName={watchedState || ''}
                  value={watchedCity || ''}
                  onChange={(val) => setValue('city', val, { shouldValidate: true })}
                  placeholder="Select or type Indian city"
                />
                {errors.city && <p className="text-xs text-red-600 mt-1">{errors.city.message}</p>}
              </div>
            </div>
          </div>

          {/* No-Return Policy */}
          <div className="bg-white border border-[#E8E3DA] rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-label text-[10px] uppercase tracking-[0.2em] text-[#9E7E49] font-semibold">
                  No-Return Policy
                </p>
                <p className="text-xs text-[#555555] mt-1 leading-relaxed">
                  To protect bottle seal integrity and hygiene, confirmed perfume orders are final sale and opened bottles cannot be returned. Damaged, wrong, or missing items remain covered under 48-hour delivery claims.
                </p>
              </div>
            </div>
            <label className="flex items-start gap-2.5 pt-2 border-t border-[#F1EDE5] cursor-pointer text-xs sm:text-sm text-[#111111]">
              <input
                type="checkbox"
                {...register('noReturnAcknowledged')}
                className="mt-1 w-4 h-4 accent-[#111111] shrink-0 cursor-pointer"
              />
              <span className="leading-relaxed">
                I understand and accept the{' '}
                <Link href="/no-return-policy" className="underline font-semibold hover:text-[#C6A46A]">
                  No-Return Policy
                </Link>
                .
              </span>
            </label>
            {errors.noReturnAcknowledged && (
              <p role="alert" className="text-xs text-red-700 font-semibold">{errors.noReturnAcknowledged.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <button
              type="submit"
              disabled={processing || cart.items.length === 0}
              className="w-full h-[52px] px-6 rounded-xl bg-[#111111] text-white hover:bg-[#C6A46A] hover:text-[#111111] transition-colors disabled:opacity-60 flex items-center justify-center gap-3 cursor-pointer"
            >
              {processing ? (
                <ButtonSpinner />
              ) : (
                <>
                  <span className="font-label text-[11px] font-semibold uppercase tracking-[0.16em]">
                    Proceed to Payment
                  </span>
                  <span className="h-4 w-px bg-current opacity-25" aria-hidden="true" />
                  <span className="font-sans text-sm font-semibold tabular-nums tracking-normal">
                    {formatINR(quote?.totalAmount ?? cart.totalAmount)}
                  </span>
                </>
              )}
            </button>
            <p className="text-center text-[11px] text-[#777777]">
              Pay securely via UPI, Cards, or Net Banking.
            </p>
          </div>
        </form>

        {/* Order Review */}
        <aside className="bg-white border border-[#E8E3DA] rounded-2xl p-5 sm:p-6 h-fit space-y-4 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto overscroll-contain luxury-scroll">
          <h2 className="font-display text-xl sm:text-2xl font-normal">Order Summary</h2>
          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {cart.items.map((item) => (
              <div key={item.variant._id} className="flex items-center justify-between gap-3 text-xs border-b border-[#F0ECE4] pb-2.5">
                <div className="min-w-0">
                  <p className="font-medium truncate">{item.product.name}</p>
                  <p className="text-[#777777] tabular-nums">{item.variant.sizeLabel} × {item.quantity}</p>
                </div>
                <span className="font-medium shrink-0 tabular-nums">{formatINR(item.lineTotal)}</span>
              </div>
            ))}
          </div>

          <dl className="space-y-2 text-sm border-t border-[#E8E3DA] pt-4">
            <div className="flex justify-between">
              <dt className="text-[#777777]">Subtotal</dt>
              <dd className="tabular-nums">{formatINR(quote?.subtotal ?? cart.subtotal)}</dd>
            </div>
            {(quote?.discountAmount ?? cart.discountAmount) > 0 && (
              <div className="flex justify-between text-emerald-700">
                <dt>Discount ({cart.couponCode})</dt>
                <dd className="tabular-nums">-{formatINR(quote?.discountAmount ?? cart.discountAmount)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-[#777777]">Shipping</dt>
              <dd className="tabular-nums">
                {(quote?.shippingCharge ?? cart.shippingCharge) === 0
                  ? 'FREE'
                  : formatINR(quote?.shippingCharge ?? cart.shippingCharge)}
              </dd>
            </div>
            {quote?.gstEnabled && (quote?.taxAmount ?? 0) > 0 && (
              <div className="flex justify-between text-xs text-[#777777]">
                <dt>
                  {quote.taxInclusive === false ? 'GST' : 'Included GST'} ({quote.taxRate || 18}%)
                </dt>
                <dd className="tabular-nums">{formatINR(quote.taxAmount)}</dd>
              </div>
            )}
            <div className="flex justify-between font-semibold text-base border-t border-[#E8E3DA] pt-3">
              <dt>Total Payable</dt>
              <dd className="tabular-nums">{formatINR(quote?.totalAmount ?? cart.totalAmount)}</dd>
            </div>
          </dl>

          <div className="p-3 rounded-xl bg-[#F8F6F1] border border-[#E8E3DA] text-[11px] text-[#777777]">
            Sealed original bottles • Insured Pan-India delivery
          </div>
        </aside>
      </div>
    </div>
  );
}
