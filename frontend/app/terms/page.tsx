import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Terms & Conditions',
  description: 'Terms of purchase, INR pricing, coupon validation, and authenticity guarantees for ASTAR PERFUME.'
};

const CLAUSES = [
  {
    title: 'Orders & Accuracy',
    body: 'By placing an order, you confirm that delivery details are accurate and that you accept our Shipping Policy and No-Return Policy.'
  },
  {
    title: 'Pricing & Variants',
    body: 'All prices are listed in Indian Rupees (INR), with applicable GST (HSN 33030050) shown transparently. Each bottle size maintains independent bottle-size pricing and stock.'
  },
  {
    title: 'Coupons & Checkout',
    body: 'Promotional codes, minimum order thresholds, and usage limits are validated server-side prior to payment.'
  },
  {
    title: 'No-Refund & 40% Platform Maintenance Fee',
    body: 'All perfume orders are final sale and non-refundable under standard circumstances due to hygiene and bottle seal integrity. Where any discretionary cancellation or exception reversal is processed, 40% of the customer payment is deducted towards platform maintenance, gateway fees, and handling (plus any dispatched parcel shipping cost).'
  },
  {
    title: 'Trademarks & Consumer Rights',
    body: 'All brand names and formulations belong to their respective houses. Mandatory statutory consumer rights under the Consumer Protection Act, 2019 (India) apply.'
  }
];

export default function TermsPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-8">
      <div className="text-center border-b border-[#E8E3DA] pb-7">
        <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.26em] text-[#C6A46A] font-medium">
          Client Agreement
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-normal text-[#111111] mt-2 mb-2">
          Terms &amp; Conditions
        </h1>
        <p className="text-sm text-[#777777] max-w-xl mx-auto">
          Clear purchase terms for every fragrance order across India.
        </p>
      </div>

      <div className="bg-white border border-[#E8E3DA] rounded-3xl p-6 sm:p-8 divide-y divide-[#F1EDE5]">
        {CLAUSES.map((clause, idx) => (
          <section key={clause.title} className={idx === 0 ? 'pb-5' : 'py-5 last:pb-0'}>
            <h2 className="font-display text-xl sm:text-2xl font-normal text-[#111111] mb-1.5">{clause.title}</h2>
            <p className="text-sm text-[#555555] leading-relaxed">{clause.body}</p>
          </section>
        ))}
      </div>

      <div className="text-center text-xs text-[#777777]">
        Need order support?{' '}
        <Link href="/no-return-policy" className="text-[#111111] font-semibold underline hover:text-[#C6A46A]">
          Exception Claims
        </Link>
        {' • '}
        <Link href="/contact" className="text-[#111111] font-semibold underline hover:text-[#C6A46A]">
          Contact Concierge
        </Link>
      </div>
    </div>
  );
}
