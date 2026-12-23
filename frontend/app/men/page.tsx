import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';

export const metadata: Metadata = {
  title: "Men's Perfumes",
  description: "Shop genuine men's perfumes including woody, oud, spiced leather, and fresh scents at ASTAR PERFUME."
};

export default function MenPage() {
  return (
    <CatalogExplorer
      title="Men's Perfumes"
      subtitle="Woody, oud, spiced leather, and fresh everyday perfumes for men."
      presetGender="men"
    />
  );
}
