import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';
import { fetchInitialCatalog } from '@/lib/serverCatalog';

export const dynamic = 'force-dynamic';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfume.in';

export const metadata: Metadata = {
  title: "Women's 44% Oil Extrait de Parfum — Long Lasting Daily & Occasional Perfumes",
  description:
    "Shop women's 44% perfume oil Extrait de Parfum by DADA Perfumes—smooth daily wear & occasional evening oud blends (Royal Purple Oud, Dubai Night, Arabic, Ad Special) in 60ml & 100ml bottles.",
  keywords: [
    'women long lasting perfume',
    '44% oil Extrait de Parfum women',
    'daily use women perfume',
    'occasional perfume India',
    'Royal Purple Oud',
    'Astar Perfume',
    'DADA Perfumes'
  ],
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
