import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';

export const metadata: Metadata = { title: "Men's Perfumes" };

export default function MenPage() {
  return (
    <CatalogExplorer
      title="Men's Perfumes"
      subtitle="Smoky woods, aged oud, spiced leather, and crisp aromatic compositions."
      presetGender="men"
    />
  );
}
