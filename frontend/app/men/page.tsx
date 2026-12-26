import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';
import { fetchInitialCatalog } from '@/lib/serverCatalog';

export const revalidate = 30;

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfume.in';

export const metadata: Metadata = {
  title: "Men's Long Lasting & Oud Perfumes India",
  description:
    "Shop long lasting men's perfumes including woody, aged oud, spiced leather & fresh Eau de Parfum from DADA Perfumes, Al Haramain Oud & Vento Milano at ASTAR PERFUME.",
  keywords: ['men long lasting perfume', 'oud perfume for men', 'ASTAR PERFUME', 'DADA Perfumes', 'Al Haramain Oud', 'Vento Milano'],
  alternates: { canonical: `${SITE_URL}/men` }
};

export default async function MenPage() {
  const initial = await fetchInitialCatalog({ gender: 'men', limit: 12 });
  return (
    <CatalogExplorer
      title="Men's Perfumes"
      subtitle="Woody, oud, spiced leather, and fresh everyday perfumes for men."
      presetGender="men"
      initialProducts={initial.products}
      initialBrands={initial.brands}
      initialTotal={initial.total}
      initialTotalPages={initial.totalPages}
    />
  );
}
