import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';
import { fetchInitialCatalog } from '@/lib/serverCatalog';

export const revalidate = 30;

export const metadata: Metadata = {
  title: "Women's Perfumes",
  description: "Explore women's perfumes featuring rose, iris, vanilla, and fresh floral scents at ASTAR PERFUME."
};

export default async function WomenPage() {
  const initial = await fetchInitialCatalog({ gender: 'women', limit: 12 });
  return (
    <CatalogExplorer
      title="Women's Perfumes"
      subtitle="Fresh rose, soft iris, warm vanilla, and graceful floral perfumes."
      presetGender="women"
      initialProducts={initial.products}
      initialBrands={initial.brands}
      initialTotal={initial.total}
      initialTotalPages={initial.totalPages}
    />
  );
}
