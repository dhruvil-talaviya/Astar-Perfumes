import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';
import { fetchInitialCatalog } from '@/lib/serverCatalog';

export const revalidate = 30;

export const metadata: Metadata = {
  title: "Men's Perfumes",
  description: "Shop genuine men's perfumes including woody, oud, spiced leather, and fresh scents at ASTAR PERFUME."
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
