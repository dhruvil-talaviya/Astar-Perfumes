'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Script from 'next/script';
import { CheckCircle2, Copy, CreditCard, RefreshCw, ShieldCheck, Zap } from 'lucide-react';
import { API_URL, apiFetch } from '@/lib/api';
import { adminFetch } from '@/lib/adminApi';
import { formatINR, formatISTDate } from '@/lib/format';
import { ensureRazorpayScript } from '@/lib/razorpayClient';
import { useStore } from '@/context/StoreContext';

export default function AdminRazorpaySettingsPage() {
  const { showToast } = useStore();
  const [health, setHealth] = useState<any>(null);
  const [payments, setPayments] = useState<any[]>([]);
  const [config, setConfig] = useState({
    gateway: 'razorpay',
    acceptedMethods: { upi: true, cards: true, netbanking: true, wallets: true },
    autoCapture: true,
    estimatedFeePercent: 2.36,
    currency: 'INR'
  });
  const [saving, setSaving] = useState(false);
  const [testRunning, setTestRunning] = useState(false);
  const [testEmail, setTestEmail] = useState('astarperfumes01@gmail.com');
  const [testPhone, setTestPhone] = useState('8200198926');
  const [testSuccess, setTestSuccess] = useState<{
    orderNumber: string;
    paymentId: string;
    amount: number;
  } | null>(null);
  const [testError, setTestError] = useState('');

  const load = async () => {
    const [h, s, p] = await Promise.all([
      adminFetch<{ integrations: any }>('/health'),
      adminFetch<{ data: any }>('/ops/settings/payment'),
      adminFetch<{ data: any[] }>('/checkout/payments')
    ]);
    setHealth(h.integrations);
    if (s.data && Object.keys(s.data).length) setConfig((prev) => ({ ...prev, ...s.data }));
    setPayments(p.data || []);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const saveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await adminFetch('/ops/settings/payment', { method: 'PUT', body: JSON.stringify(config) });
      showToast('Razorpay configuration saved');
    } catch (err: any) {
      showToast(err.message || 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const reconcile = async (paymentId: string) => {
    try {
      await adminFetch(`/checkout/reconcile/${paymentId}`, { method: 'POST' });
      showToast('Payment reconciled with Razorpay');
      load();
    } catch (err: any) {
      showToast(err.message || 'Reconciliation failed', 'error');
    }
  };

  const webhookUrl = `${API_URL.replace(/\/$/, '')}/webhooks/razorpay`;

  const copyWebhook = async () => {
    await navigator.clipboard.writeText(webhookUrl);
    showToast('Razorpay webhook endpoint copied', 'info');
  };

  const runLiveTenRupeeTest = async () => {
    try {
      setTestRunning(true);
      setTestError('');
      setTestSuccess(null);

      const ready = await ensureRazorpayScript();
      if (!ready || !(window as any).Razorpay) {
        setTestError('Could not load Razorpay checkout script. Check internet connection.');
        setTestRunning(false);
        return;
      }

      const res = await adminFetch<{
        data: {
          order: { _id: string; orderNumber: string; totalAmount: number };
          razorpayOrder: { id: string; amount: number; currency: string; keyId: string; mode: string };
        };
      }>('/checkout/live-test-order', {
        method: 'POST',
        body: JSON.stringify({ email: testEmail, phone: testPhone })
      });

      const { order, razorpayOrder } = res.data;
      const key = razorpayOrder.keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
      if (!key) {
        setTestError('Razorpay keyId is missing on backend.');
        setTestRunning(false);
        return;
      }

      const rzp = new (window as any).Razorpay({
        key,
        amount: razorpayOrder.amount,
        currency: razorpayOrder.currency,
        name: 'ASTAR PERFUME',
        description: `Live Rs.10 Verification (${order.orderNumber})`,
        order_id: razorpayOrder.id,
        prefill: {
          name: 'Astar Test',
          email: testEmail,
          contact: testPhone
        },
        theme: { color: '#111111' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await apiFetch('/checkout/verify-payment', {
              method: 'POST',
              body: JSON.stringify({
                orderId: order._id,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature
              })
            });
            setTestSuccess({
              orderNumber: order.orderNumber,
              paymentId: response.razorpay_payment_id,
              amount: order.totalAmount
            });
            showToast(`Order ${order.orderNumber} confirmed! ₹10 Razorpay test passed.`);
            await load();
          } catch (err: any) {
            setTestError(err.message || 'Verification failed after Razorpay payment.');
          } finally {
            setTestRunning(false);
          }
        },
        modal: {
          ondismiss: () => setTestRunning(false)
        }
      });

      rzp.on('payment.failed', (resp: any) => {
        setTestError(resp?.error?.description || resp?.error?.reason || 'Razorpay test payment failed');
        setTestRunning(false);
      });

      rzp.open();
    } catch (err: any) {
      setTestError(err.message || 'Could not initiate ₹10 Razorpay test');
      setTestRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-[#9E7E49] font-semibold">Payments</p>
          <h1 className="font-display text-3xl font-semibold">Razorpay Settings &amp; Transactions</h1>
        </div>
        {health && (
          <span
            className={`px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 ${
              health.razorpayConfigured ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {health.razorpayConfigured
              ? `Connected (${health.razorpayMode?.toUpperCase()} Mode)`
              : 'Keys Missing in backend/.env'}
          </span>
        )}
      </div>

      {/* Temporary ₹10 Live Razorpay Test Card */}
      <div className="bg-white border-2 border-[#C5A46D] rounded-2xl p-4 sm:p-6 space-y-4 text-xs shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-[0.22em] text-[#9E7E49] font-semibold flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5" /> Temporary Live Gateway Check
            </p>
            <h2 className="font-display text-2xl font-semibold mt-0.5">₹10 Live Razorpay Test Order</h2>
            <p className="text-[#6F675C] mt-1">
              Creates a real ₹10 Razorpay order, completes checkout &amp; signature verification, marks the order Confirmed, and verifies capture without affecting perfume stock.
            </p>
          </div>
          <Link
            href="/checkout?adminTest=1"
            className="px-3.5 py-2 rounded-full border border-[#E9DFD0] text-[11px] font-semibold hover:border-[#C5A46D] whitespace-nowrap"
          >
            Or Test on /checkout Page &rarr;
          </Link>
        </div>

        <div className="grid sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block font-semibold mb-1">Receipt Email</label>
            <input
              type="email"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Contact Mobile</label>
            <input
              type="tel"
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value)}
              className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg"
            />
          </div>
          <button
            type="button"
            disabled={testRunning}
            onClick={runLiveTenRupeeTest}
            className="h-10 px-5 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold hover:bg-[#C5A46D] hover:text-[#111111] transition-colors cursor-pointer disabled:opacity-60"
          >
            {testRunning ? 'Opening Razorpay...' : 'Pay ₹10 (Live Test)'}
          </button>
        </div>

        {testSuccess && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1">
            <p className="font-semibold flex items-center gap-1.5 text-sm">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Order Confirmed Successfully!
            </p>
            <p>
              Order Number: <span className="font-mono font-bold">{testSuccess.orderNumber}</span> • Paid:{' '}
              <span className="font-bold">{formatINR(testSuccess.amount)}</span> • Payment ID:{' '}
              <span className="font-mono">{testSuccess.paymentId}</span>
            </p>
          </div>
        )}

        {testError && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 font-medium">
            {testError}
          </div>
        )}
      </div>

      {/* Connection Checklist & Webhook Endpoint */}
      <div className="grid lg:grid-cols-2 gap-4 sm:gap-6">
        <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4 sm:p-6 space-y-4 text-xs">
          <h2 className="font-display text-2xl font-semibold flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#C5A46D]" /> Gateway Controls
          </h2>
          <form onSubmit={saveConfig} className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5">
              {(['upi', 'cards', 'netbanking', 'wallets'] as const).map((m) => (
                <label key={m} className="flex items-center gap-2 p-3 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0] cursor-pointer capitalize font-semibold">
                  <input
                    type="checkbox"
                    checked={Boolean(config.acceptedMethods?.[m])}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        acceptedMethods: { ...config.acceptedMethods, [m]: e.target.checked }
                      })
                    }
                    className="accent-[#171717]"
                  />
                  {m === 'upi' ? 'UPI / QR' : m}
                </label>
              ))}
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Estimated Gateway Fee (%)</label>
                <input
                  type="number"
                  step="0.01"
                  value={config.estimatedFeePercent}
                  onChange={(e) => setConfig({ ...config, estimatedFeePercent: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg"
                />
              </div>
              <label className="flex items-center gap-2 pt-5 font-semibold">
                <input
                  type="checkbox"
                  checked={config.autoCapture}
                  onChange={(e) => setConfig({ ...config, autoCapture: e.target.checked })}
                  className="accent-[#171717]"
                />
                Auto-Capture Authorized Payments
              </label>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto px-6 py-2.5 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Payment Settings'}
            </button>
          </form>
        </div>

        <div className="bg-[#171717] text-[#FAF9F6] rounded-2xl p-4 sm:p-6 space-y-4 text-xs border border-[#C5A46D]/40">
          <h2 className="font-display text-2xl font-semibold text-[#C5A46D]">Webhook & Security Setup</h2>
          <p className="text-[#CEC7BC] leading-relaxed">
            Configure this endpoint in your Razorpay Dashboard (<code className="text-[#C5A46D]">payment.captured</code>, <code className="text-[#C5A46D]">payment.failed</code>, <code className="text-[#C5A46D]">refund.processed</code>):
          </p>
          <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#111111] border border-[#332E27]">
            <code className="text-[11px] text-[#E9DFD0] truncate">{webhookUrl}</code>
            <button type="button" onClick={copyWebhook} className="inline-flex items-center gap-1 px-3 py-1 rounded bg-[#C5A46D] text-[#171717] font-semibold shrink-0">
              <Copy className="w-3 h-3" /> Copy URL
            </button>
          </div>
          <ul className="space-y-1.5 text-[#D6CFC4]">
            <li className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-[#C5A46D]" /> Raw JSON HMAC-SHA256 signature verification</li>
            <li className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-[#C5A46D]" /> Event ID deduplication & atomic inventory lock</li>
            <li className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-[#C5A46D]" /> Secret keys stay private on the server</li>
          </ul>
        </div>
      </div>

      {/* Payments & Reconciliation Table */}
      <div className="bg-white border border-[#E9DFD0] rounded-2xl overflow-x-auto">
        <div className="p-5 border-b border-[#F2ECE1]">
          <h2 className="font-display text-2xl font-semibold">Recent Razorpay Transactions</h2>
        </div>
        {payments.length === 0 ? (
          <div className="p-8 text-xs text-[#6F675C]">No Razorpay transactions recorded yet.</div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9F6] border-b border-[#E9DFD0] uppercase text-[11px] text-[#6F675C]">
              <tr>
                <th className="p-3.5">Date</th>
                <th className="p-3.5">Order #</th>
                <th className="p-3.5">Razorpay IDs</th>
                <th className="p-3.5">Method</th>
                <th className="p-3.5">Amount</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Action</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p._id} className="border-b border-[#F2ECE1]">
                  <td className="p-3.5">{formatISTDate(p.createdAt)}</td>
                  <td className="p-3.5 font-semibold">{p.orderNumber}</td>
                  <td className="p-3.5 font-mono text-[11px]">
                    <div>{p.razorpayOrderId}</div>
                    <div className="text-[#6F675C]">{p.razorpayPaymentId || '—'}</div>
                  </td>
                  <td className="p-3.5 uppercase">{p.method || '—'}</td>
                  <td className="p-3.5 font-bold">{formatINR(p.amount)}</td>
                  <td className="p-3.5">
                    <span className="px-2.5 py-1 rounded-full bg-[#E9DFD0] font-semibold capitalize">{p.status}</span>
                  </td>
                  <td className="p-3.5">
                    {p.razorpayPaymentId && (
                      <button
                        type="button"
                        onClick={() => reconcile(p._id)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-[#E9DFD0] hover:bg-[#FAF9F6]"
                      >
                        <RefreshCw className="w-3 h-3" /> Reconcile
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
