import React from 'react';
import type { Metadata } from 'next';
import { CatalogExplorer } from '@/components/CatalogExplorer';
import { fetchInitialCatalog } from '@/lib/serverCatalog';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfume.in';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Shop 44% Oil Extrait de Parfum — Long Lasting Daily & Occasional Perfumes',
  description:
    'Browse 44% pure perfume oil Extrait de Parfum editions by DADA Perfumes: daily use (Ad Special, Cool Mind, Arabic) and occasional oud evening wear (Dubai Night, Al Oud, Royal Purple Oud) in sealed 60ml & 100ml bottles.',
  keywords: [
    'Astar Perfume',
    '44% oil Extrait de Parfum',
    'long lasting daily use perfume',
    'occasional use perfume',
    'Dubai Night',
    'Al Oud',
    'Royal Purple Oud',
    'Ad Special',
    'Cool Mind',
    'Arabic',
    'DADA Perfumes'
  ],
  alternates: { canonical: `${SITE_URL}/shop` },
  openGraph: {
    images: [{ url: `${SITE_URL}/brand/hero-mobile-1-astar.jpg`, alt: 'Astar Perfume — 44% Oil Extrait de Parfum Collection' }]
  }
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
