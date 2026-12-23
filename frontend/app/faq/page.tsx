import React from 'react';
import type { Metadata } from 'next';
import { FaqAccordion, type FaqItem } from '@/components/FaqAccordion';

export const metadata: Metadata = {
  title: 'Frequently Asked Questions',
  description: 'Answers about perfume authenticity, bottle sizes, delivery timelines, Razorpay checkout, and our No-Return Policy.'
};

const FAQS: FaqItem[] = [
  {
    category: 'Authenticity & Sizing',
    q: 'Are all perfumes on ASTAR PERFUME 100% genuine?',
    a: 'Yes. We procure exclusively from authorized brand houses and verified Indian and international distributors (including DADA Perfumes, Maison Lumiere, Al Haramain Oud, and Vento Milano). Every bottle ships factory-sealed.'
  },
  {
    category: 'Authenticity & Sizing',
    q: 'Why does each size (30ml, 50ml, 100ml, 200ml) have its own price and stock?',
    a: 'Each bottle size is stocked and priced separately from original sealed units, so you always see the exact MRP, price, and availability for the size you choose.'
  },
  {
    category: 'Orders & Shipping',
    q: 'How long does delivery take across India?',
    a: 'Confirmed orders are packed carefully in protective wrap and dispatched within 24 business hours. Metro deliveries usually arrive in 2–4 business days, while tier 2/3 and remote areas arrive in 4–7 business days.'
  },
  {
    category: 'Orders & Shipping',
    q: 'What are your parcel shipping charges and tracking options?',
    a: 'Standard insured parcel shipping is ₹100 (configurable in Shipping Settings and waived only when an active free-shipping threshold or promo code applies). Live AWB tracking links and updates are shared via email and WhatsApp as soon as your parcel dispatches.'
  },
  {
    category: 'Payments & Claims',
    q: 'What is your no-refund, maintenance fee, and exception claim policy?',
    a: 'Fragrance orders carry a strict no-return and no-refund policy due to hygiene and seal integrity, and any discretionary pre-dispatch payment adjustment carries a 40% platform maintenance deduction. Verified damaged, wrong, missing, or defective deliveries remain covered under our 48-hour Exception Claim Policy.'
  },
  {
    category: 'Payments & Claims',
    q: 'Which payment methods are accepted at checkout?',
    a: 'We support UPI (Google Pay, PhonePe, Paytm), Visa/Mastercard/RuPay Credit and Debit Cards, Net Banking, and major wallets via encrypted Razorpay checkout.'
  }
];

export default function FaqPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-14 space-y-7 sm:space-y-10">
      <div className="text-center border-b border-[#E8E3DA] pb-6 sm:pb-8">
        <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-[#C6A46A] font-medium">
          Help Center
        </p>
        <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-normal text-[#111111] mt-1.5 mb-2">
          Frequently Asked Questions
        </h1>
        <p className="text-xs sm:text-sm text-[#777777] max-w-2xl mx-auto leading-relaxed">
          Clear answers about perfume authenticity, bottle sizes, delivery across India, and returns.
        </p>
      </div>

      <FaqAccordion items={FAQS} />
    </div>
  );
}
