import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';

export const metadata: Metadata = {
  title: 'Shop All Perfumes',
  description: 'Explore authentic multi-brand fragrances at Astar Perfumes across 30ml, 50ml, 100ml, and 200ml.'
};

export default function ShopPage() {
  return (
    <CatalogExplorer
      title="All Fragrances"
      subtitle="Shop genuine perfumes across 30ml, 50ml, 100ml, and 200ml bottle sizes."
    />
  );
}
