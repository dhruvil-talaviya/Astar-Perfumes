'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { adminFetch } from '@/lib/adminApi';
import { useStore } from '@/context/StoreContext';

export default function AdminSettingsKeyPage() {
  const params = useParams<{ key: string }>();
  const key = params?.key || 'website';
  const { showToast } = useStore();
  const [jsonText, setJsonText] = useState('{}');
  const [health, setHealth] = useState<any>(null);

  useEffect(() => {
    adminFetch<{ data: any }>(`/ops/settings/${key}`)
      .then((r) => setJsonText(JSON.stringify(r.data || {}, null, 2)))
      .catch(() => {});
    if (key === 'payment' || key === 'shipping') {
      adminFetch<{ integrations: any }>('/health').then((r) => setHealth(r.integrations)).catch(() => {});
    }
  }, [key]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const parsed = JSON.parse(jsonText);
      await adminFetch(`/ops/settings/${key}`, { method: 'PUT', body: JSON.stringify(parsed) });
      showToast(`${key} settings saved`);
    } catch (err: any) {
      showToast(err.message || 'Invalid JSON or save failed', 'error');
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="font-display text-3xl font-semibold capitalize">{key} Settings</h1>

      {health && (
        <div className="bg-white border border-[#E9DFD0] rounded-2xl p-5 text-xs space-y-1.5">
          <p className="font-semibold uppercase tracking-wider text-[#9E7E49]">Live Environment Integration Status</p>
          <p>Razorpay Mode: <strong>{health.razorpayMode}</strong> ({health.razorpayConfigured ? 'Configured' : 'Missing RAZORPAY_KEY_ID / SECRET in backend/.env'})</p>
          <p>
            Shipping Partner ({String(health.shippingProvider || 'shipmozo').toUpperCase()}):{' '}
            <strong>{health.shipmozoConfigured ? 'Shipmozo Configured' : health.shiprocketConfigured ? 'Shiprocket Configured' : 'Missing Shipping API keys in backend/.env'}</strong>
          </p>
          <p>WhatsApp Cloud API: <strong>{health.whatsappConfigured ? 'Configured' : 'Missing WHATSAPP_* in backend/.env'}</strong></p>
        </div>
      )}

      <form onSubmit={save} className="bg-white border border-[#E9DFD0] rounded-2xl p-6 space-y-4 text-xs">
        <label className="block font-semibold">Configuration JSON ({key})</label>
        <textarea
          rows={10}
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
          className="w-full px-3.5 py-2.5 border border-[#E9DFD0] rounded-xl font-mono text-xs"
        />
        <button type="submit" className="px-6 py-2.5 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold">
          Save {key} Settings
        </button>
      </form>
    </div>
  );
}
