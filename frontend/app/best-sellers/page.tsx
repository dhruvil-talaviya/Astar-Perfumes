import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';

export const metadata: Metadata = { title: 'Best Sellers' };

export default function BestSellersPage() {
  return (
    <CatalogExplorer
      title="Best Sellers"
      subtitle="Our most reordered signature scents across India."
      presetBestSeller
    />
  );
}
