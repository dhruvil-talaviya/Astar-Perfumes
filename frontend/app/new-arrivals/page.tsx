import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';
import { fetchInitialCatalog } from '@/lib/serverCatalog';

export const dynamic = 'force-dynamic';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfume.in';

export const metadata: Metadata = {
  title: 'New Arrivals — Fresh Long Lasting & Oud Perfumes',
  description:
    'Explore latest authentic DADA Perfumes launches in 60ml and 100ml factory-sealed bottles at Astar Perfume.',
  keywords: ['new perfume arrivals India', 'Astar Perfume new launches', 'long lasting oud perfume'],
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
