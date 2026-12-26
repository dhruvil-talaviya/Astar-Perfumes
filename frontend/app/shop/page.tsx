import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';
import { fetchInitialCatalog } from '@/lib/serverCatalog';

export const revalidate = 30;

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfume.in';

export const metadata: Metadata = {
  title: 'Shop Long Lasting & Oud Perfumes Online India',
  description:
    'Browse all long lasting Eau de Parfum, Extrait, and Oud perfumes from DADA Perfumes, Maison Lumière, Al Haramain Oud & Vento Milano at ASTAR PERFUME.',
  keywords: ['ASTAR PERFUME', 'long lasting perfume', 'oud perfume', 'DADA Perfumes', 'Maison Lumière', 'Al Haramain Oud', 'Vento Milano', 'shop perfumes India'],
  alternates: { canonical: `${SITE_URL}/shop` }
};

export default async function ShopPage() {
  const initial = await fetchInitialCatalog({ limit: 12 });
  return (
    <CatalogExplorer
      title="All Fragrances"
      subtitle="Shop genuine perfumes across 30ml, 50ml, 100ml, and 200ml bottle sizes."
      initialProducts={initial.products}
      initialBrands={initial.brands}
      initialTotal={initial.total}
      initialTotalPages={initial.totalPages}
    />
  );
}
