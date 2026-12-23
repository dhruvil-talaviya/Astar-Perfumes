'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import { ButtonSpinner } from '@/components/ui/ButtonSpinner';

export default function ContactPage() {
  const { showToast, websiteSettings } = useStore();
  const [form, setForm] = useState({ name: '', email: '', phone: '', subject: '', message: '' });
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSending(true);
      await apiFetch('/ops/contact', { method: 'POST', body: JSON.stringify(form) });
      setForm({ name: '', email: '', phone: '', subject: '', message: '' });
      showToast('Message sent. Our support team will reply soon.');
    } catch (err: any) {
      showToast(err.message || 'Could not send message', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-14 space-y-7 sm:space-y-10">
      <div className="text-center border-b border-[#E8E3DA] pb-6 sm:pb-8">
        <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-[#C6A46A] font-medium">
          Customer Support
        </p>
        <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-normal text-[#111111] mt-1.5 mb-2">
          Contact Us
        </h1>
        <p className="text-xs sm:text-sm text-[#777777] max-w-2xl mx-auto leading-relaxed">
          Reach out for help choosing a perfume, bulk or corporate gifting, or assistance with your order.
        </p>
      </div>

      <div className="grid md:grid-cols-5 gap-5 sm:gap-8 items-start">
        <div className="md:col-span-2 bg-[#111111] text-white rounded-2xl sm:rounded-3xl p-5 sm:p-8 space-y-5 sm:space-y-6">
          <div>
            <p className="font-brand text-lg tracking-[0.2em] text-[#C6A46A]">{websiteSettings.storeName}</p>
            <p className="text-xs text-[#A6A096] mt-1">{websiteSettings.storeSubtitle}</p>
          </div>
          <div className="space-y-4 text-xs text-[#D6CFC4]">
            <p className="flex items-start gap-3">
              <MapPin className="w-4 h-4 text-[#C6A46A] shrink-0 mt-0.5" />
              <span>{websiteSettings.storeAddress}</span>
            </p>
            <p className="flex items-center gap-3">
              <Mail className="w-4 h-4 text-[#C6A46A] shrink-0" />
              <span>{websiteSettings.supportEmail}</span>
            </p>
            <p className="flex items-center gap-3">
              <Phone className="w-4 h-4 text-[#C6A46A] shrink-0" />
              <span>
                {websiteSettings.supportPhone} ({websiteSettings.supportHours})
              </span>
            </p>
            <p className="flex items-center gap-3">
              <MessageCircle className="w-4 h-4 text-[#C6A46A] shrink-0" />
              <span>WhatsApp Business Support (+{websiteSettings.whatsappNumber})</span>
            </p>
          </div>
          <div className="pt-5 border-t border-white/15 flex flex-wrap gap-3 text-[11px] font-label uppercase tracking-[0.16em]">
            <Link href="/track-order" className="text-[#C6A46A] hover:underline">
              Track Order
            </Link>
            <span className="text-white/25">•</span>
            <Link href="/faq" className="text-[#C6A46A] hover:underline">
              FAQ
            </Link>
            <span className="text-white/25">•</span>
            <Link href="/no-return-policy" className="text-[#C6A46A] hover:underline">
              Claims
            </Link>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="md:col-span-3 bg-white border border-[#E8E3DA] rounded-2xl sm:rounded-3xl p-5 sm:p-8 space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5">
                Your Name
              </label>
              <input
                required
                placeholder="Full name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-4 py-2.5 border border-[#E8E3DA] rounded-xl text-sm bg-white focus:outline-none focus:border-[#C6A46A]"
              />
            </div>
            <div>
              <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5">
                Email Address
              </label>
              <input
                required
                type="email"
                placeholder="you@example.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-4 py-2.5 border border-[#E8E3DA] rounded-xl text-sm bg-white focus:outline-none focus:border-[#C6A46A]"
              />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5">
                Phone / WhatsApp
              </label>
              <input
                placeholder="10-digit mobile"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-4 py-2.5 border border-[#E8E3DA] rounded-xl text-sm bg-white focus:outline-none focus:border-[#C6A46A]"
              />
            </div>
            <div>
              <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5">
                Subject
              </label>
              <input
                placeholder="Order help, gifting, consultation..."
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                className="w-full px-4 py-2.5 border border-[#E8E3DA] rounded-xl text-sm bg-white focus:outline-none focus:border-[#C6A46A]"
              />
            </div>
          </div>
          <div>
            <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5">
              Message
            </label>
            <textarea
              required
              rows={4}
              placeholder="How can we assist you?"
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              className="w-full px-4 py-2.5 border border-[#E8E3DA] rounded-xl text-sm bg-white focus:outline-none focus:border-[#C6A46A]"
            />
          </div>
          <button
            type="submit"
            disabled={sending}
            className="w-full sm:w-auto min-w-[168px] h-[44px] px-8 rounded-full bg-[#111111] text-white font-label text-[11px] font-semibold uppercase tracking-[0.2em] hover:bg-[#C6A46A] hover:text-[#111111] transition-colors flex items-center justify-center cursor-pointer disabled:opacity-70"
          >
            {sending ? <ButtonSpinner /> : 'Send Message'}
          </button>
        </form>
      </div>
    </div>
  );
}
