import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';
import { fetchInitialCatalog } from '@/lib/serverCatalog';

export const revalidate = 30;

export const metadata: Metadata = {
  title: 'Unisex Perfumes',
  description: 'Shop balanced unisex perfumes with saffron, bergamot, amber, and oud at ASTAR PERFUME.'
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
