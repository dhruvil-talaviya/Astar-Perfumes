import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';

export const metadata: Metadata = {
  title: "Women's Perfumes",
  description: "Explore women's perfumes featuring rose, iris, vanilla, and fresh floral scents at ASTAR PERFUME."
};

export default function WomenPage() {
  return (
    <CatalogExplorer
      title="Women's Perfumes"
      subtitle="Fresh rose, soft iris, warm vanilla, and graceful floral perfumes."
      presetGender="women"
    />
  );
}
