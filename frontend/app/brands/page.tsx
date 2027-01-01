import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import type { Brand } from '@/types';
import { getHdImageUrl } from '@/lib/imageUrl';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001/api/v1';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfume.in';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Partner Perfume Brands — DADA Perfumes 44% Oil Extrait de Parfum',
  description:
    'Explore DADA Perfumes at Astar Perfume: 44% perfume oil Extrait de Parfum formulations crafted for long lasting daily wear (Ad Special, Cool Mind, Arabic) and occasional oud evening wear (Dubai Night, Al Oud, Royal Purple Oud) in sealed 60ml & 100ml bottles.',
  keywords: [
    'Astar Perfume partner brands',
    'DADA Perfumes India',
    '44% oil Extrait de Parfum',
    'long lasting daily use perfume',
    'occasional oud perfume'
  ],
  alternates: { canonical: `${SITE_URL}/brands` }
};

export default async function BrandsPage() {
  let brands: Brand[] = [];
  try {
    const res = await fetch(`${API_URL}/brands`, { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      brands = json.data || [];
    }
  } catch {
    brands = [];
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-12">
        <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-[#C6A46A] font-medium">Partner Brands</p>
        <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-normal mt-1.5 mb-2 text-[#111111]">Our Perfume Brands</h1>
        <p className="text-xs sm:text-sm text-[#777777]">
          ASTAR PERFUME sources directly from authorized brands and verified distributors so every bottle arrives sealed and authentic.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-8">
        {brands.map((b) => (
          <Link key={b._id} href={`/brands/${b.slug}`} className="luxury-card rounded-2xl sm:rounded-3xl p-5 sm:p-7 flex flex-col sm:flex-row gap-4 sm:gap-6 items-center text-center sm:text-left">
            <img
              src={getHdImageUrl(b.logoUrl, '/images/brands/dada-perfumes-logo.jpg')}
              alt={b.name}
              width={352}
              height={224}
              loading="lazy"
              decoding="async"
              className="w-36 sm:w-44 h-24 sm:h-28 object-contain rounded-2xl shrink-0 bg-white border border-[#F0ECE4] p-2"
            />
            <div>
              <p className="text-[10px] sm:text-[11px] uppercase tracking-widest text-[#9E7E49] font-semibold">
                {b.countryOfOrigin} {b.foundedYear ? `• Est. ${b.foundedYear}` : ''}
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-semibold mt-1">{b.name}</h2>
              <p className="text-xs text-[#6F675C] mt-1.5 line-clamp-2">{b.description || b.tagline}</p>
              <span className="inline-block mt-3 sm:mt-4 text-xs font-semibold uppercase tracking-widest underline">
                Explore {b.productCount || 0} Fragrances →
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
