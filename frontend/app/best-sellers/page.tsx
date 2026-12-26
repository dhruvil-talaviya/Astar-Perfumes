import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';
import { fetchInitialCatalog } from '@/lib/serverCatalog';

export const revalidate = 30;

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfume.in';

export const metadata: Metadata = {
  title: 'Best Sellers — Most Popular Long Lasting & Oud Perfumes India',
  description:
    'Shop India’s favorite long lasting perfumes and signature oud extraits from DADA Perfumes, Maison Lumière, Al Haramain Oud, and Vento Milano at ASTAR PERFUME.',
  keywords: ['best selling perfumes India', 'long lasting perfume', 'oud perfume', 'ASTAR PERFUME best sellers'],
  alternates: { canonical: `${SITE_URL}/best-sellers` }
};

export default async function BestSellersPage() {
  const initial = await fetchInitialCatalog({ isBestSeller: true, limit: 12 });
  return (
    <CatalogExplorer
      title="Best Sellers"
      subtitle="Customer-favorite perfumes ordered most across India."
      presetBestSeller
      initialProducts={initial.products}
      initialBrands={initial.brands}
      initialTotal={initial.total}
      initialTotalPages={initial.totalPages}
    />
  );
}
