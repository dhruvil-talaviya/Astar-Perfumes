import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Award, Layers, ShieldCheck } from 'lucide-react';
import { DEFAULT_WEBSITE_SETTINGS, normalizeWebsiteSettings } from '@/lib/websiteSettings';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'About Us',
  description: 'ASTAR PERFUME curates genuine factory-sealed fragrances from distinguished houses across multiple bottle sizes.'
};

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001/api/v1';

const PILLARS = [
  { icon: Award, title: 'Original Sealed Bottles', desc: 'Sourced directly from authorized perfume brands — never decanted or altered.' },
  { icon: Layers, title: 'Clear Size Options', desc: 'Available from 30ml travel sizes to 200ml bottles with live stock and pricing.' },
  { icon: ShieldCheck, title: 'Safe Pan-India Delivery', desc: 'Carefully packed in protective wrapping and shipped with live tracking across India.' }
];

async function getWebsiteInfo() {
  try {
    const res = await fetch(`${API_URL}/ops/settings/public/website`, { cache: 'no-store' });
    const json = res.ok ? await res.json() : null;
    return normalizeWebsiteSettings(json?.data);
  } catch {
    return DEFAULT_WEBSITE_SETTINGS;
  }
}

export default async function AboutPage() {
  const site = await getWebsiteInfo();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-14 space-y-6 sm:space-y-8">
      <div className="text-center border-b border-[#E8E3DA] pb-6 sm:pb-7">
        <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-[#C6A46A] font-medium">
          The Art of Fragrance
        </p>
        <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-normal text-[#111111] mt-1.5 mb-2">
          About <span className="font-brand text-xl sm:text-3xl lg:text-4xl">{site.storeName}</span>
        </h1>
        <p className="text-xs sm:text-sm text-[#777777] max-w-xl mx-auto">
          {site.tagline}
        </p>
      </div>

      <div className="bg-white border border-[#E8E3DA] rounded-2xl sm:rounded-3xl p-5 sm:p-8 space-y-3.5 text-xs sm:text-sm text-[#4A443B] leading-relaxed">
        <p>{site.aboutDescription1}</p>
        <p>{site.aboutDescription2}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        {PILLARS.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="bg-white border border-[#E8E3DA] rounded-2xl p-4 sm:p-5 space-y-1.5 sm:space-y-2">
              <Icon className="w-4 h-4 text-[#C6A46A]" />
              <h2 className="font-display text-lg sm:text-xl text-[#111111]">{item.title}</h2>
              <p className="text-xs text-[#666666] leading-relaxed">{item.desc}</p>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col sm:flex-row justify-center gap-2.5 sm:gap-3">
        <Link
          href="/shop"
          className="px-6 py-3 rounded-none bg-[#111111] text-white font-label text-[11px] font-semibold uppercase tracking-[0.18em] text-center hover:bg-[#C6A46A] hover:text-[#111111] transition-colors"
        >
          Explore The Collection
        </Link>
        <Link
          href="/brands"
          className="px-6 py-3 rounded-none bg-white border border-[#E8E3DA] text-[#111111] font-label text-[11px] font-semibold uppercase tracking-[0.18em] text-center hover:border-[#C6A46A] transition-colors"
        >
          View All Brands
        </Link>
      </div>
    </div>
  );
}
