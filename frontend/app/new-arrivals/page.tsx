import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';

export const metadata: Metadata = { title: 'New Arrivals' };

export default function NewArrivalsPage() {
  return (
    <CatalogExplorer
      title="New Arrivals"
      subtitle="Recently curated editions from DADA Perfumes, Maison Lumière, and Vento Milano."
      presetNewArrival
    />
  );
}
