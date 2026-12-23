import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';

export const metadata: Metadata = {
  title: 'Best Sellers',
  description: 'Discover our most popular customer-favorite perfumes at ASTAR PERFUME.'
};

export default function BestSellersPage() {
  return (
    <CatalogExplorer
      title="Best Sellers"
      subtitle="Customer-favorite perfumes ordered most across India."
      presetBestSeller
    />
  );
}
