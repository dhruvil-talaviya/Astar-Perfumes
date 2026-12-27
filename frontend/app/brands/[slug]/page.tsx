import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { Brand, Product } from '@/types';
import { ProductCard } from '@/components/ProductCard';
import { getHdImageUrl } from '@/lib/imageUrl';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001/api/v1';
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfume.in';

async function fetchBrandDetail(slug: string): Promise<{ brand: Brand; products: Product[] } | null> {
  try {
    const res = await fetch(`${API_URL}/brands/${slug}`, { next: { revalidate: 60 } });
    if (!res.ok) return null;
    const json = await res.json();
    return json.data || null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await fetchBrandDetail(slug);
  if (!data?.brand) return { title: 'Perfume Brand Not Found' };

  const b = data.brand;
  const isOud = /oud/i.test(`${b.name} ${b.description || ''} ${b.tagline || ''}`);
  const title = `${b.name} Perfumes India — Official Partner Collection`;
  const description =
    b.description ||
    `Shop authentic long lasting ${b.name} perfumes (${b.countryOfOrigin || 'Original'}) at Astar Perfume. Factory-sealed Eau de Parfum & Extraits delivered across India.`;

  return {
    title,
    description,
    keywords: [
      b.name,
      `${b.name} perfume India`,
      `buy ${b.name} online`,
      'Astar Perfume',
      'long lasting perfume',
      ...(isOud ? ['oud perfume', 'Al Haramain Oud'] : [])
    ],
    alternates: { canonical: `${SITE_URL}/brands/${b.slug}` },
    openGraph: {
      title,
      description,
      url: `${SITE_URL}/brands/${b.slug}`,
      images: b.logoUrl ? [{ url: b.logoUrl, alt: `${b.name} at Astar Perfume` }] : []
    }
  };
}

export default async function BrandDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await fetchBrandDetail(slug);

  if (!data) notFound();

  const { brand, products } = data;
  const brandSchema = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: `${brand.name} Collection at Astar Perfume`,
    description: brand.description || brand.tagline,
    url: `${SITE_URL}/brands/${brand.slug}`,
    about: {
      '@type': 'Brand',
      name: brand.name,
      logo: brand.logoUrl
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(brandSchema) }}
      />
      <div className="bg-[#111111] text-white rounded-2xl sm:rounded-3xl p-6 sm:p-12 mb-8 sm:mb-12 flex flex-col md:flex-row items-center gap-5 sm:gap-8 border border-[#C6A46A]/35 text-center md:text-left">
        <img
          src={getHdImageUrl(brand.logoUrl, '/images/brands/dada.svg')}
          alt={brand.name}
          width={416}
          height={256}
          decoding="async"
          className="w-40 sm:w-52 h-24 sm:h-32 object-contain rounded-2xl border border-white/15 bg-white p-2"
        />
        <div>
          <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-[#C6A46A] font-medium">
            {brand.countryOfOrigin} {brand.foundedYear ? `• Founded ${brand.foundedYear}` : ''}
          </p>
          <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-normal mt-1 mb-2.5">{brand.name}</h1>
          <p className="text-xs sm:text-sm text-[#CFC9BF] max-w-2xl leading-relaxed">{brand.description || brand.tagline}</p>
        </div>
      </div>

      <h2 className="font-display text-xl sm:text-2xl font-semibold mb-4 sm:mb-6">
        Curated {brand.name} Collection ({products.length})
      </h2>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
        {products.map((p, idx) => (
          <ProductCard key={p._id} product={p} priority={idx < 4} />
        ))}
      </div>
    </div>
  );
}
