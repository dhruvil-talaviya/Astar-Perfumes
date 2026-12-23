import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import type { Brand } from '@/types';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001/api/v1';

export const metadata: Metadata = {
  title: 'Partner Perfume Brands',
  description: 'Explore authorized perfume brands including DADA Perfumes, Maison Lumière, Al Haramain Oud, and Vento Milano.'
};

export default async function BrandsPage() {
  let brands: Brand[] = [];
  try {
    const res = await fetch(`${API_URL}/brands`, { next: { revalidate: 60 } });
    if (res.ok) {
      const json = await res.json();
      brands = json.data || [];
    }
  } catch {
    brands = [];
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="text-center max-w-2xl mx-auto mb-12">
        <p className="font-label text-[11px] uppercase tracking-[0.25em] text-[#C6A46A] font-medium">Authorized Houses</p>
        <h1 className="font-display text-4xl sm:text-5xl font-normal mt-2 mb-3 text-[#111111]">Our Fragrance Houses</h1>
        <p className="text-sm text-[#777777]">
          ASTAR PERFUME procures directly from brand houses and verified distributors so every bottle arrives sealed and authentic.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {brands.map((b) => (
          <Link key={b._id} href={`/brands/${b.slug}`} className="luxury-card rounded-3xl p-7 flex flex-col sm:flex-row gap-6 items-center">
            <img
              src={b.logoUrl || '/images/brands/dada.svg'}
              alt={b.name}
              className="w-44 h-28 object-contain rounded-2xl shrink-0 bg-[#FAF9F6]"
            />
            <div>
              <p className="text-[11px] uppercase tracking-widest text-[#9E7E49] font-semibold">
                {b.countryOfOrigin} {b.foundedYear ? `• Est. ${b.foundedYear}` : ''}
              </p>
              <h2 className="font-display text-2xl font-semibold mt-1">{b.name}</h2>
              <p className="text-xs text-[#6F675C] mt-1.5 line-clamp-2">{b.description || b.tagline}</p>
              <span className="inline-block mt-4 text-xs font-semibold uppercase tracking-widest underline">
                Explore {b.productCount || 0} Fragrances →
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
