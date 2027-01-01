import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProductDetailClient } from '@/components/ProductDetailClient';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001/api/v1';
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfume.in';

async function fetchProduct(slug: string) {
  try {
    const res = await fetch(`${API_URL}/products/${slug}`, { cache: 'no-store', signal: AbortSignal.timeout(3500) });
    if (!res.ok) return null;
    const json = await res.json();
    return json.data;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await fetchProduct(slug);
  if (!data?.product) return { title: 'Perfume Not Found' };
  const p = data.product;
  const brandName = p.brand?.name || 'DADA Perfumes';
  const concentration = p.concentration || 'Extrait de Parfum';
  const isOud = /oud|dubai/i.test(`${p.name} ${p.fragranceFamily || ''} ${(p.baseNotes || []).join(' ')}`);
  const isDaily = /ad special|cool mind|arabic/i.test(p.name || '');
  const occasions = Array.isArray(p.occasion) ? p.occasion.filter(Boolean) : [];
  const wearLabel = occasions.length ? occasions.join(', ') : isDaily ? 'Daily Use' : 'Occasional & Evening Use';

  const seoTitle =
    p.seoTitle ||
    `${p.name} ${concentration} (44% Oil) — Long Lasting ${isDaily ? 'Daily Use' : 'Occasional'} Perfume | ${brandName}`;
  const seoDesc =
    p.seoDescription ||
    `Shop authentic ${p.name} by ${brandName} — ${concentration} with 44% pure perfume oil for ${wearLabel.toLowerCase()}. ${p.shortDescription || p.description?.slice(0, 120) || 'Factory-sealed 60ml & 100ml bottles delivered across India.'}`;

  return {
    title: seoTitle,
    description: seoDesc,
    keywords: [
      p.name,
      `${p.name} perfume`,
      `${p.name} ${concentration}`,
      brandName,
      'Astar Perfume',
      'Extrait de Parfum',
      '44% perfume oil',
      'long lasting perfume',
      isDaily ? 'daily use perfume' : 'occasional use perfume',
      ...occasions,
      p.fragranceFamily || 'Fine Fragrance',
      '60ml perfume',
      '100ml perfume',
      ...(isOud ? ['oud perfume', 'Dubai Night perfume', 'authentic oud fragrance'] : [])
    ],
    alternates: { canonical: `${SITE_URL}/product/${p.slug}` },
    openGraph: {
      title: seoTitle,
      description: seoDesc,
      url: `${SITE_URL}/product/${p.slug}`,
      type: 'website',
      images: p.images?.[0]?.url ? [{ url: p.images[0].url, alt: `${p.name} by ${brandName}` }] : []
    },
    twitter: {
      card: 'summary_large_image',
      title: seoTitle,
      description: seoDesc,
      images: p.images?.[0]?.url ? [p.images[0].url] : []
    }
  };
}

export default async function ProductDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await fetchProduct(slug);
  if (!data?.product) notFound();

  const { product, variants, reviews, relatedProducts, frequentlyBoughtTogether } = data;
  const anyInStock = (variants || []).some((v: any) => Number(v.stockQuantity || 0) > 0);
  const productSchema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    url: `${SITE_URL}/product/${product.slug}`,
    image: (product.images || []).map((img: any) => img?.url).filter(Boolean),
    category: product.fragranceFamily || 'Perfume',
    brand: { '@type': 'Brand', name: product.brand?.name || 'ASTAR PERFUME' },
    description: product.shortDescription || product.description,
    offers: {
      '@type': 'AggregateOffer',
      priceCurrency: 'INR',
      lowPrice: product.minPrice,
      highPrice: product.maxPrice,
      offerCount: variants.length,
      availability: anyInStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock'
    },
    ...(product.reviewCount > 0 && product.averageRating > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: product.averageRating,
            reviewCount: product.reviewCount
          }
        }
      : {})
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }}
      />
      <ProductDetailClient
        product={product}
        variants={variants}
        reviews={reviews}
        relatedProducts={relatedProducts}
        frequentlyBoughtTogether={frequentlyBoughtTogether}
      />
    </>
  );
}
