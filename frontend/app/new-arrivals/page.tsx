import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';
import { fetchInitialCatalog } from '@/lib/serverCatalog';

export const revalidate = 30;

export const metadata: Metadata = {
  title: 'New Arrivals',
  description: 'Browse newly added perfumes across all brands and bottle sizes at ASTAR PERFUME.'
};

export default async function NewArrivalsPage() {
  const initial = await fetchInitialCatalog({ isNewArrival: true, limit: 12 });
  return (
    <CatalogExplorer
      title="New Arrivals"
      subtitle="Latest perfume additions across all brands and bottle sizes."
      presetNewArrival
      initialProducts={initial.products}
      initialBrands={initial.brands}
      initialTotal={initial.total}
      initialTotalPages={initial.totalPages}
    />
  );
}
