import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';

export const metadata: Metadata = {
  title: 'Unisex Perfumes',
  description: 'Shop balanced unisex perfumes with saffron, bergamot, amber, and oud at ASTAR PERFUME.'
};

export default function UnisexPage() {
  return (
    <CatalogExplorer
      title="Unisex Editions"
      subtitle="Warm saffron, fresh bergamot, and balanced amber scents for everyone."
      presetGender="unisex"
    />
  );
}
