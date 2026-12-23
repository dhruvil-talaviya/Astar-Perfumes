import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'How ASTAR PERFUME secures customer account, delivery, and Razorpay checkout data.'
};

const SECTIONS = [
  {
    title: 'Data Collection',
    body: 'We collect only the details needed to fulfill orders and support your account: name, email, phone number, shipping addresses, and order history.'
  },
  {
    title: 'Order Fulfillment',
    body: 'Contact and address information is shared strictly with verified payment and express logistics partners solely to deliver your parcel and send status notifications.'
  },
  {
    title: 'Payment Security',
    body: 'ASTAR PERFUME never stores card numbers, CVVs, or UPI PINs. All payments run on PCI-DSS compliant Razorpay servers.'
  },
  {
    title: 'Session & Consent',
    body: 'Authentication uses HTTP-only secure cookies, and analytics tags activate only with your consent.'
  }
];

export default function PrivacyPolicyPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-14 space-y-6 sm:space-y-8">
      <div className="text-center border-b border-[#E8E3DA] pb-6 sm:pb-7">
        <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-[#C6A46A] font-medium">
          Legal &amp; Privacy
        </p>
        <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-normal text-[#111111] mt-1.5 mb-2">
          Privacy Policy
        </h1>
        <p className="text-xs sm:text-sm text-[#777777] max-w-xl mx-auto">
          How we protect and handle your personal and payment information.
        </p>
      </div>

      <div className="bg-white border border-[#E8E3DA] rounded-2xl sm:rounded-3xl p-5 sm:p-8 divide-y divide-[#F1EDE5]">
        {SECTIONS.map((sec, idx) => (
          <section key={sec.title} className={idx === 0 ? 'pb-4 sm:pb-5' : 'py-4 sm:py-5 last:pb-0'}>
            <h2 className="font-display text-lg sm:text-2xl font-normal text-[#111111] mb-1">{sec.title}</h2>
            <p className="text-xs sm:text-sm text-[#555555] leading-relaxed">{sec.body}</p>
          </section>
        ))}
      </div>

      <div className="text-center text-xs text-[#777777]">
        Questions?{' '}
        <Link href="/contact" className="text-[#111111] font-semibold underline hover:text-[#C6A46A]">
          Contact Us
        </Link>
      </div>
    </div>
  );
}
