import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';
import { fetchInitialCatalog } from '@/lib/serverCatalog';

export const revalidate = 30;

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfume.in';

export const metadata: Metadata = {
  title: 'New Arrivals — Fresh Long Lasting & Oud Perfumes',
  description:
    'Explore latest perfume launches across DADA Perfumes, Maison Lumière, Al Haramain Oud, and Vento Milano in 30ml, 50ml, 100ml, and 200ml bottles at ASTAR PERFUME.',
  keywords: ['new perfume arrivals India', 'ASTAR PERFUME new launches', 'long lasting oud perfume'],
  alternates: { canonical: `${SITE_URL}/new-arrivals` }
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
