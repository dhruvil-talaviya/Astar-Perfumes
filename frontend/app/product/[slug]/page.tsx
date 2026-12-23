import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProductDetailClient } from '@/components/ProductDetailClient';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001/api/v1';
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfumes.com';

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
  return {
    title: p.seoTitle || `${p.name} by ${p.brand?.name || 'Astar Perfumes'}`,
    description: p.seoDescription || p.shortDescription || p.description?.slice(0, 155),
    alternates: { canonical: `${SITE_URL}/product/${p.slug}` },
    openGraph: {
      title: p.name,
      description: p.shortDescription,
      images: p.images?.[0]?.url ? [{ url: p.images[0].url }] : []
    }
  };
}

export default async function ProductDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await fetchProduct(slug);
  if (!data?.product) notFound();

  const { product, variants, reviews, relatedProducts, frequentlyBoughtTogether } = data;
  const productSchema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    brand: { '@type': 'Brand', name: product.brand?.name },
    description: product.shortDescription || product.description,
    offers: {
      '@type': 'AggregateOffer',
      priceCurrency: 'INR',
      lowPrice: product.minPrice,
      highPrice: product.maxPrice,
      offerCount: variants.length
    }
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
