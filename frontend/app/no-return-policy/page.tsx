'use client';

import React, { useState } from 'react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import { LuxurySelect } from '@/components/ui/LuxurySelect';
import { ButtonSpinner } from '@/components/ui/ButtonSpinner';

const EXCEPTIONS = [
  { title: 'Damaged Delivery', desc: 'Leakage or broken bottle on arrival' },
  { title: 'Wrong Product', desc: 'Different scent or size delivered' },
  { title: 'Missing Item', desc: 'Short item in a sealed parcel' },
  { title: 'Sprayer Defect', desc: 'Faulty atomizer confirmed by QA' }
];

export default function NoReturnPolicyPage() {
  const { showToast } = useStore();
  const [form, setForm] = useState({
    orderNumber: '',
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    issueType: 'damaged_product',
    affectedItemSku: '',
    description: '',
    imageUrls: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [ticket, setTicket] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      const images = form.imageUrls
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await apiFetch<{ data: { ticketNumber: string } }>('/ops/complaints', {
        method: 'POST',
        body: JSON.stringify({ ...form, images })
      });
      setTicket(res.data.ticketNumber);
      showToast(`Claim ${res.data.ticketNumber} submitted`);
    } catch (err: any) {
      showToast(err.message || 'Could not submit claim', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-14 space-y-6 sm:space-y-8">
      <div className="text-center border-b border-[#E8E3DA] pb-6 sm:pb-7">
        <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-[#C6A46A] font-medium">
          Policy &amp; Protection
        </p>
        <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-normal text-[#111111] mt-1.5 mb-2">
          No-Return Policy
        </h1>
        <p className="text-xs sm:text-sm text-[#777777] max-w-xl mx-auto">
          Original sealed bottles with 48-hour support for damaged, wrong, or missing items.
        </p>
      </div>

      {/* Concise Policy Card */}
      <div className="bg-white border border-[#E8E3DA] rounded-2xl sm:rounded-3xl p-5 sm:p-8 space-y-5 sm:space-y-6">
        <div className="flex items-start gap-3 p-3.5 sm:p-4 rounded-2xl bg-[#F8F6F1] border border-[#E8E3DA]">
          <ShieldAlert className="w-4 h-4 text-[#C6A46A] shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-[#3A352E] leading-relaxed space-y-1.5">
            <p>
              <strong className="text-[#111111]">Hygiene &amp; Seal Integrity — Strict No-Refund Policy:</strong> Fragrances are final sale once ordered, unsealed, opened, or sprayed, and carry no refunds under standard circumstances.
            </p>
            <p>
              <strong className="text-[#111111]">40% Platform Maintenance Deduction:</strong> In any discretionary cancellation or non-defect payment reversal approved by our team, <strong>40% of the customer&apos;s payment is deducted</strong> for platform maintenance, gateway charges, and handling, excluding non-refundable parcel shipping charges.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
          {EXCEPTIONS.map((item) => (
            <div key={item.title} className="p-3 sm:p-3.5 rounded-2xl border border-[#E8E3DA] bg-[#F8F6F1]/50">
              <p className="font-display text-base sm:text-lg text-[#111111]">{item.title}</p>
              <p className="text-[11px] text-[#666666] mt-0.5 leading-snug">{item.desc}</p>
            </div>
          ))}
        </div>

        <p className="text-xs text-[#777777] leading-relaxed border-t border-[#F1EDE5] pt-4">
          Report exception claims within <strong className="text-[#111111]">48 hours</strong> of delivery with unboxing photos. Mandatory consumer rights under the Consumer Protection Act, 2019 (India) remain unaffected.
        </p>
      </div>

      {/* Exception Claim Form */}
      <div className="bg-white border border-[#E8E3DA] rounded-2xl sm:rounded-3xl p-5 sm:p-8">
        <div className="mb-5 pb-4 border-b border-[#F1EDE5]">
          <p className="font-label text-[10px] uppercase tracking-[0.2em] text-[#C6A46A] font-medium">
            48-Hour Resolution
          </p>
          <h2 className="font-display text-xl sm:text-3xl font-normal text-[#111111] mt-1">
            Submit an Exception Claim
          </h2>
        </div>

        {ticket ? (
          <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3 text-sm text-emerald-900">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Claim {ticket} Submitted</p>
              <p className="text-xs text-emerald-800 mt-1">
                Updates will be sent to <strong>{form.customerEmail}</strong> within 24 business hours.
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5">
                  Order Number *
                </label>
                <input
                  required
                  placeholder="AST-739204"
                  value={form.orderNumber}
                  onChange={(e) => setForm({ ...form, orderNumber: e.target.value })}
                  className="w-full px-4 py-2.5 border border-[#E8E3DA] rounded-xl text-sm bg-white focus:outline-none focus:border-[#C6A46A]"
                />
              </div>
              <div>
                <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5">
                  Issue Category *
                </label>
                <LuxurySelect
                  value={form.issueType}
                  onChange={(val) => setForm({ ...form, issueType: val })}
                  className="w-full"
                  ariaLabel="Issue type"
                  options={[
                    { value: 'damaged_product', label: 'Damaged Product / Leakage' },
                    { value: 'wrong_product', label: 'Wrong Product / Size Delivered' },
                    { value: 'missing_product', label: 'Missing Item in Package' },
                    { value: 'manufacturing_defect', label: 'Verified Manufacturing Defect' }
                  ]}
                />
              </div>
              <div>
                <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5">
                  Full Name *
                </label>
                <input
                  required
                  placeholder="Your full name"
                  value={form.customerName}
                  onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                  className="w-full px-4 py-2.5 border border-[#E8E3DA] rounded-xl text-sm bg-white focus:outline-none focus:border-[#C6A46A]"
                />
              </div>
              <div>
                <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5">
                  Order Email *
                </label>
                <input
                  required
                  type="email"
                  placeholder="you@example.com"
                  value={form.customerEmail}
                  onChange={(e) => setForm({ ...form, customerEmail: e.target.value })}
                  className="w-full px-4 py-2.5 border border-[#E8E3DA] rounded-xl text-sm bg-white focus:outline-none focus:border-[#C6A46A]"
                />
              </div>
              <div>
                <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5">
                  Phone Number *
                </label>
                <input
                  required
                  placeholder="10-digit mobile"
                  value={form.customerPhone}
                  onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
                  className="w-full px-4 py-2.5 border border-[#E8E3DA] rounded-xl text-sm bg-white focus:outline-none focus:border-[#C6A46A]"
                />
              </div>
              <div>
                <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5">
                  Affected Perfume / Size (Optional)
                </label>
                <input
                  placeholder="e.g. DADA Noir Reserve — 100ml"
                  value={form.affectedItemSku}
                  onChange={(e) => setForm({ ...form, affectedItemSku: e.target.value })}
                  className="w-full px-4 py-2.5 border border-[#E8E3DA] rounded-xl text-sm bg-white focus:outline-none focus:border-[#C6A46A]"
                />
              </div>
            </div>
            <div>
              <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5">
                Photo Image URLs
              </label>
              <input
                placeholder="Comma-separated image links"
                value={form.imageUrls}
                onChange={(e) => setForm({ ...form, imageUrls: e.target.value })}
                className="w-full px-4 py-2.5 border border-[#E8E3DA] rounded-xl text-sm bg-white focus:outline-none focus:border-[#C6A46A]"
              />
            </div>
            <div>
              <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5">
                Details *
              </label>
              <textarea
                required
                rows={3}
                placeholder="Briefly describe the issue..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full px-4 py-2.5 border border-[#E8E3DA] rounded-xl text-sm bg-white focus:outline-none focus:border-[#C6A46A]"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto min-w-[160px] h-[44px] px-8 rounded-full bg-[#111111] text-white font-label text-[11px] font-semibold uppercase tracking-[0.2em] hover:bg-[#C6A46A] hover:text-[#111111] transition-colors flex items-center justify-center cursor-pointer disabled:opacity-70"
            >
              {submitting ? <ButtonSpinner /> : 'Submit Claim'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
