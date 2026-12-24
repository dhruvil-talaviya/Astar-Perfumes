import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';
import { fetchInitialCatalog } from '@/lib/serverCatalog';

export const revalidate = 30;

export const metadata: Metadata = {
  title: 'Shop All Perfumes',
  description: 'Explore authentic multi-brand fragrances at Astar Perfumes across 30ml, 50ml, 100ml, and 200ml.'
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
