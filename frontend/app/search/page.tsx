import React from 'react';
import { CatalogExplorer } from '@/components/CatalogExplorer';

export default async function SearchPage({
  searchParams
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const params = await searchParams;
  const q = params.q || '';
  return (
    <CatalogExplorer
      title={q ? `Search Results for "${q}"` : 'Search Fragrances'}
      subtitle="Search by perfume name, brand, or olfactory notes."
      initialSearch={q}
    />
  );
}
