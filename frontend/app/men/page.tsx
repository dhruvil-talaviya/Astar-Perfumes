import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';
import { fetchInitialCatalog } from '@/lib/serverCatalog';

export const dynamic = 'force-dynamic';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfume.in';

export const metadata: Metadata = {
  title: "Men's 44% Oil Extrait de Parfum — Long Lasting Daily & Oud Perfumes",
  description:
    "Shop long lasting men's 44% perfume oil Extrait de Parfum by DADA Perfumes—daily wear (Ad Special, Cool Mind) & occasional oud evening editions (Dubai Night, Al Oud, Royal Purple Oud) in 60ml & 100ml bottles.",
  keywords: [
    'men long lasting perfume',
    '44% oil Extrait de Parfum men',
    'daily use men perfume',
    'Dubai Night perfume',
    'Al Oud perfume',
    'Astar Perfume',
    'DADA Perfumes'
  ],
  alternates: { canonical: `${SITE_URL}/men` }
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
