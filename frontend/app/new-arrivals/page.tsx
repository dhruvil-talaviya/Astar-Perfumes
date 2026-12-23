import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';

export const metadata: Metadata = {
  title: 'New Arrivals',
  description: 'Browse newly added perfumes across all brands and bottle sizes at ASTAR PERFUME.'
};

export default function NewArrivalsPage() {
  return (
    <CatalogExplorer
      title="New Arrivals"
      subtitle="Latest perfume additions across all brands and bottle sizes."
      presetNewArrival
    />
  );
}
