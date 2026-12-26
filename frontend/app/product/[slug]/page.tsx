import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProductDetailClient } from '@/components/ProductDetailClient';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001/api/v1';
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfume.in';

async function fetchProduct(slug: string) {
  try {
    const res = await fetch(`${API_URL}/products/${slug}`, { next: { revalidate: 30 } });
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
  const brandName = p.brand?.name || 'ASTAR PERFUME';
  const isOud = /oud/i.test(`${p.name} ${p.fragranceFamily || ''} ${(p.baseNotes || []).join(' ')}`);
  const seoTitle = p.seoTitle || `${p.name} by ${brandName} — Long Lasting ${p.concentration || 'Perfume'}`;
  const seoDesc =
    p.seoDescription ||
    `Shop authentic ${p.name} by ${brandName} at ASTAR PERFUME. ${p.shortDescription || p.description?.slice(0, 120) || 'Factory-sealed long lasting fragrance delivered across India.'}`;

  return {
    title: seoTitle,
    description: seoDesc,
    keywords: [
      p.name,
      brandName,
      'ASTAR PERFUME',
      p.concentration || 'Eau de Parfum',
      p.fragranceFamily || 'Fine Fragrance',
      'long lasting perfume',
      ...(isOud ? ['oud perfume', 'authentic oud fragrance'] : [])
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
