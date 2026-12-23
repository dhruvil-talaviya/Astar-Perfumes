import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';

export const metadata: Metadata = { title: "Women's Perfumes" };

export default function WomenPage() {
  return (
    <CatalogExplorer
      title="Women's Perfumes"
      subtitle="Grasse rose, Florentine iris, cashmere vanilla, and luminous floral bouquets."
      presetGender="women"
    />
  );
}
