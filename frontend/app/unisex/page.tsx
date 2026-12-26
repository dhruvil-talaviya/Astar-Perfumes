import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';
import { fetchInitialCatalog } from '@/lib/serverCatalog';

export const revalidate = 30;

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfume.in';

export const metadata: Metadata = {
  title: 'Unisex Long Lasting Oud & Saffron Perfumes India',
  description:
    'Discover balanced long lasting unisex perfumes crafted with saffron, bergamot, amber, and aged oud from Al Haramain Oud, DADA Perfumes & Maison Lumière at ASTAR PERFUME.',
  keywords: ['unisex long lasting perfume', 'unisex oud perfume India', 'ASTAR PERFUME', 'Al Haramain Oud', 'saffron oud perfume'],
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
