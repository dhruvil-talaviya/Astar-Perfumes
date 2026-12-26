import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';
import { fetchInitialCatalog } from '@/lib/serverCatalog';

export const revalidate = 30;

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfume.in';

export const metadata: Metadata = {
  title: "Women's Long Lasting Floral & Amber Perfumes India",
  description:
    "Shop authentic long lasting women's perfumes featuring rose, iris, vanilla & oud-amber blends from Maison Lumière & DADA Perfumes at ASTAR PERFUME.",
  keywords: ['women long lasting perfume', 'floral Eau de Parfum India', 'ASTAR PERFUME', 'Maison Lumière', 'DADA Perfumes'],
  alternates: { canonical: `${SITE_URL}/women` }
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
