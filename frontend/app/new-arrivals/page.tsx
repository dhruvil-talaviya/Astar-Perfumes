import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';
import { fetchInitialCatalog } from '@/lib/serverCatalog';

export const dynamic = 'force-dynamic';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfume.in';

export const metadata: Metadata = {
  title: 'New Arrivals — 44% Oil Long Lasting Extrait de Parfum & Oud',
  description:
    'Explore authentic 44% perfume oil Extrait de Parfum releases by DADA Perfumes: long lasting daily use (Ad Special, Cool Mind, Arabic) & occasional oud evening wear (Dubai Night, Al Oud, Royal Purple Oud) in 60ml & 100ml bottles.',
  keywords: [
    'new 44% oil Extrait de Parfum India',
    'long lasting daily use perfume',
    'Dubai Night perfume',
    'Al Oud perfume',
    'Astar Perfume new launches'
  ],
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
