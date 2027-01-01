import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';
import { fetchInitialCatalog } from '@/lib/serverCatalog';

export const dynamic = 'force-dynamic';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfume.in';

export const metadata: Metadata = {
  title: 'Unisex 44% Oil Extrait de Parfum — Long Lasting Oud, Dubai Night & Daily Wear',
  description:
    'Discover unisex 44% pure perfume oil Extrait de Parfum editions by DADA Perfumes: long lasting daily use (Ad Special, Cool Mind, Arabic) and occasional oud & evening wear (Dubai Night, Al Oud, Royal Purple Oud) in 60ml & 100ml.',
  keywords: [
    'unisex 44% oil Extrait de Parfum',
    'unisex long lasting perfume India',
    'unisex oud perfume',
    'Dubai Night',
    'Al Oud',
    'Royal Purple Oud',
    'Ad Special',
    'Astar Perfume',
    'DADA Perfumes'
  ],
  alternates: { canonical: `${SITE_URL}/unisex` }
};

export default async function UnisexPage() {
  const initial = await fetchInitialCatalog({ gender: 'unisex', limit: 12 });
  return (
    <CatalogExplorer
      title="Unisex Editions"
      subtitle="Warm saffron, fresh bergamot, and balanced amber scents for everyone."
      presetGender="unisex"
      initialProducts={initial.products}
      initialBrands={initial.brands}
      initialTotal={initial.total}
      initialTotalPages={initial.totalPages}
    />
  );
}
