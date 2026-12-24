import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';
import { fetchInitialCatalog } from '@/lib/serverCatalog';

export const revalidate = 30;

export const metadata: Metadata = {
  title: 'Best Sellers',
  description: 'Discover our most popular customer-favorite perfumes at ASTAR PERFUME.'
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
