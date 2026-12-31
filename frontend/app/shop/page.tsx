import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';
import { fetchInitialCatalog } from '@/lib/serverCatalog';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfume.in';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Shop Long Lasting & Oud Perfumes Online India',
  description:
    'Browse all long lasting Eau de Parfum, Extrait, and Oud perfumes from DADA Perfumes at Astar Perfume.',
  keywords: ['Astar Perfume', 'long lasting perfume', 'oud perfume', 'DADA Perfumes', 'shop perfumes India'],
  alternates: { canonical: `${SITE_URL}/shop` }
};

interface ShopSearchParams {
  fragranceFamily?: string;
  family?: string;
  brand?: string;
  gender?: string;
  size?: string;
  q?: string;
  search?: string;
  sort?: string;
  minPrice?: string;
  maxPrice?: string;
  inStock?: string;
  hasDiscount?: string;
  isNewArrival?: string;
}

export default async function ShopPage({
  searchParams
}: {
  searchParams: Promise<ShopSearchParams>;
}) {
  const params = await searchParams;
  const fragranceFamily = (params.fragranceFamily || params.family || '').trim();
  const brand = (params.brand || '').trim();
  const gender = (params.gender || '').trim();
  const size = (params.size || '').trim();
  const search = (params.q || params.search || '').trim();
  const sort = (params.sort || 'popular').trim();
  const minPrice = (params.minPrice || '').trim();
  const maxPrice = (params.maxPrice || '').trim();
  const inStock = params.inStock === 'true';
  const hasDiscount = params.hasDiscount === 'true';
  const isNewArrival = params.isNewArrival === 'true';

  const initial = await fetchInitialCatalog({
    fragranceFamily: fragranceFamily || undefined,
    brand: brand || undefined,
    gender: gender || undefined,
    size: size || undefined,
    search: search || undefined,
    sort,
    minPrice: minPrice || undefined,
    maxPrice: maxPrice || undefined,
    inStock,
    hasDiscount,
    isNewArrival,
    limit: 12
  });

  const pageTitle = fragranceFamily
    ? `${fragranceFamily} Fragrances`
    : search
      ? `Results for "${search}"`
      : 'All Fragrances';

  const pageSubtitle = fragranceFamily
    ? `Perfumes matching the ${fragranceFamily} scent family and fragrance notes.`
    : undefined;

  return (
    <CatalogExplorer
      title={pageTitle}
      subtitle={pageSubtitle}
      initialFragranceFamily={fragranceFamily}
      initialBrand={brand}
      initialGender={gender}
      initialSize={size}
      initialSearch={search}
      initialSort={sort}
      initialMinPrice={minPrice}
      initialMaxPrice={maxPrice}
      initialInStock={inStock}
      initialDiscountOnly={hasDiscount}
      initialNewArrivalsOnly={isNewArrival}
      syncUrl
      initialProducts={initial.products}
      initialBrands={initial.brands}
      initialTotal={initial.total}
      initialTotalPages={initial.totalPages}
    />
  );
}
