import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';

export const metadata: Metadata = { title: 'Unisex Perfumes' };

export default function UnisexPage() {
  return (
    <CatalogExplorer
      title="Unisex Editions"
      subtitle="Genderless saffron extraits, coastal bergamot, and mineral amber creations."
      presetGender="unisex"
    />
  );
}
