import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Clock, MapPin, ShieldAlert, ShieldCheck, Truck } from 'lucide-react';
import { formatINR } from '@/lib/format';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Shipping & Refund Policy',
  description:
    'Pan-India insured parcel delivery charges, 24-hour dispatch timelines, live tracking, and strict no-refund / 40% platform maintenance terms.'
};

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001/api/v1';

interface PublicShippingRules {
  standardCharge: number;
  freeShippingThreshold: number;
  weightSurchargePer500g: number;
  remoteZoneSurcharge: number;
  dispatchWindowHours: number;
}

async function getLiveShippingRules(): Promise<PublicShippingRules> {
  try {
    const res = await fetch(`${API_URL}/ops/settings/public/shipping`, { cache: 'no-store' });
    const json = res.ok ? await res.json() : null;
    const data = json?.data || {};
    return {
      standardCharge: Number(data.standardCharge ?? 100),
      freeShippingThreshold: Number(data.freeShippingThreshold ?? 0),
      weightSurchargePer500g: Number(data.weightSurchargePer500g ?? 0),
      remoteZoneSurcharge: Number(data.remoteZoneSurcharge ?? 0),
      dispatchWindowHours: Number(data.dispatchWindowHours ?? 24)
    };
  } catch {
    return {
      standardCharge: 100,
      freeShippingThreshold: 0,
      weightSurchargePer500g: 0,
      remoteZoneSurcharge: 0,
      dispatchWindowHours: 24
    };
  }
}

export default async function ShippingPolicyPage() {
  const rules = await getLiveShippingRules();
  const hasFreeThreshold = rules.freeShippingThreshold > 0;
  const parcelLabel = hasFreeThreshold
    ? `${formatINR(rules.standardCharge)} (Free ₹${rules.freeShippingThreshold}+)`
    : `${formatINR(rules.standardCharge)} Flat`;

  const highlights = [
    { icon: Clock, label: 'Dispatch', value: `${rules.dispatchWindowHours} Hours` },
    { icon: Truck, label: 'Parcel Shipping', value: parcelLabel },
    { icon: MapPin, label: 'Metro ETA', value: '2–4 Days' },
    { icon: ShieldCheck, label: 'Packaging', value: 'Insured Wrap' }
  ];

  const surchargeNotes: string[] = [];
  if (rules.weightSurchargePer500g > 0) {
    surchargeNotes.push(`+${formatINR(rules.weightSurchargePer500g)} per extra 500g above 500g`);
  }
  if (rules.remoteZoneSurcharge > 0) {
    surchargeNotes.push(`+${formatINR(rules.remoteZoneSurcharge)} remote-zone handling surcharge`);
  }

  const terms = [
    {
      title: 'Parcel Shipping Charge',
      body: hasFreeThreshold
        ? `Every parcel order below ${formatINR(rules.freeShippingThreshold)} carries a standard insured parcel shipping charge of ${formatINR(rules.standardCharge)}. Orders of ${formatINR(rules.freeShippingThreshold)} and above qualify for complimentary standard shipping.${surchargeNotes.length ? ` Additional weight/zone rules apply: ${surchargeNotes.join('; ')}.` : ''} Valid free-shipping promo codes applied at checkout also waive parcel charges.`
        : `All parcel orders carry a standard insured parcel shipping charge of ${formatINR(rules.standardCharge)}, calculated transparently at checkout.${surchargeNotes.length ? ` Additional rules apply where applicable: ${surchargeNotes.join('; ')}.` : ''} Parcel shipping charges may be updated anytime via store settings and are waived when a valid free-shipping promo code is applied.`
    },
    {
      title: 'Dispatch & Processing',
      body: `Verified orders placed before 2:00 PM IST dispatch within ${rules.dispatchWindowHours} business hours. Sunday and public holiday orders ship on the next business day.`
    },
    {
      title: 'Couriers & Live Tracking',
      body: 'We ship across India via verified courier partners including Delhivery, BlueDart, Xpressbees, and Ecom Express. Live AWB tracking links and milestone alerts are sent by email and WhatsApp upon dispatch.'
    },
    {
      title: 'Delivery Timelines',
      body: 'Metro cities typically receive parcels within 2–4 business days; tier 2/3 towns and remote pincodes arrive within 4–7 business days depending on courier routing.'
    }
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-14 space-y-6 sm:space-y-8">
      <div className="text-center border-b border-[#E8E3DA] pb-6 sm:pb-7">
        <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-[#C6A46A] font-medium">
          Delivery &amp; Platform Policy
        </p>
        <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-normal text-[#111111] mt-1.5 mb-2">
          Shipping &amp; Policy
        </h1>
        <p className="text-xs sm:text-sm text-[#777777] max-w-xl mx-auto">
          Insured Pan-India delivery packed carefully to protect glass perfume bottles.
        </p>
      </div>

      {/* Live Key Highlights */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
        {highlights.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="bg-white border border-[#E8E3DA] rounded-2xl p-3.5 sm:p-5 text-center space-y-1 sm:space-y-1.5">
              <Icon className="w-4 h-4 text-[#C6A46A] mx-auto" />
              <p className="font-label text-[9px] uppercase tracking-[0.16em] text-[#777777]">{item.label}</p>
              <p className="font-display text-base sm:text-2xl text-[#111111]">{item.value}</p>
            </div>
          );
        })}
      </div>

      {/* Shipping Clauses */}
      <div className="bg-white border border-[#E8E3DA] rounded-2xl sm:rounded-3xl p-5 sm:p-8 divide-y divide-[#F1EDE5]">
        {terms.map((item, idx) => (
          <div key={item.title} className={idx === 0 ? 'pb-4 sm:pb-5' : 'py-4 sm:py-5 last:pb-0'}>
            <h2 className="font-display text-lg sm:text-2xl font-normal text-[#111111] mb-1">{item.title}</h2>
            <p className="text-xs sm:text-sm text-[#555555] leading-relaxed">{item.body}</p>
          </div>
        ))}
      </div>

      {/* Strict No-Refund & 40% Platform Maintenance Policy */}
      <div className="bg-white border border-[#E8E3DA] rounded-2xl sm:rounded-3xl p-5 sm:p-8 space-y-4">
        <div className="flex items-start gap-3 p-4 rounded-2xl bg-[#F8F6F1] border border-[#E8E3DA]">
          <ShieldAlert className="w-4 h-4 text-[#C6A46A] shrink-0 mt-0.5" />
          <div className="space-y-2 text-xs sm:text-sm text-[#3A352E] leading-relaxed">
            <p className="font-semibold text-[#111111]">
              Strict No-Refund Standard &amp; 40% Platform Maintenance Deduction
            </p>
            <p>
              Due to fragrance hygiene, bottle seal integrity, and cold-chain handling, <strong className="text-[#111111]">all confirmed orders are strictly non-refundable under normal circumstances</strong>.
            </p>
            <p>
              In any discretionary or exceptional situation where a customer payment adjustment or pre-dispatch cancellation reversal is approved, <strong className="text-[#111111]">40% of the customer&apos;s payment will be deducted towards platform maintenance, gateway charges, packaging, and operational upkeep</strong> (and parcel shipping fees remain non-refundable once dispatched). Mandatory statutory consumer protections under the Consumer Protection Act, 2019 (India) for verified damaged, wrong, or defective deliveries remain respected.
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-3 pt-1">
        <Link
          href="/track-order"
          className="px-6 py-3 rounded-none bg-[#111111] text-white font-label text-[11px] font-semibold uppercase tracking-[0.18em] hover:bg-[#C6A46A] hover:text-[#111111] transition-colors"
        >
          Track Your Order
        </Link>
        <Link
          href="/no-return-policy"
          className="px-6 py-3 rounded-none bg-white border border-[#E8E3DA] text-[#111111] font-label text-[11px] font-semibold uppercase tracking-[0.18em] hover:border-[#C6A46A] transition-colors"
        >
          Exception Claims
        </Link>
      </div>
    </div>
  );
}
