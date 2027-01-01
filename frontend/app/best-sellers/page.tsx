import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';
import { fetchInitialCatalog } from '@/lib/serverCatalog';

export const dynamic = 'force-dynamic';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfume.in';

export const metadata: Metadata = {
  title: 'Best Sellers — 44% Oil Long Lasting Extrait de Parfum & Oud India',
  description:
    'Shop India’s most popular 44% perfume oil Extrait de Parfum fragrances: Dubai Night, Royal Purple Oud, Al Oud, Ad Special, Cool Mind & Arabic by DADA Perfumes in 60ml & 100ml.',
  keywords: [
    'best selling long lasting perfume India',
    '44% oil Extrait de Parfum',
    'Dubai Night perfume',
    'Royal Purple Oud',
    'Ad Special',
    'Astar Perfume best sellers'
  ],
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
