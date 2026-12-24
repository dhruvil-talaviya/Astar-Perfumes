import React from 'react';
import { HomeClient } from '@/components/HomeClient';
import { DEFAULT_HERO_SLIDES, normalizeHeroSlides } from '@/lib/heroSlides';
import { DEFAULT_WEBSITE_SETTINGS, normalizeWebsiteSettings } from '@/lib/websiteSettings';
import type { Brand, Product } from '@/types';

export const revalidate = 30;

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001/api/v1';

async function getHomeData() {
  try {
    const [brandsRes, bestRes, newRes, websiteRes] = await Promise.all([
      fetch(`${API_URL}/brands?featured=true`, { next: { revalidate: 60 }, signal: AbortSignal.timeout(3500) }),
      fetch(`${API_URL}/products?isBestSeller=true&limit=4`, { next: { revalidate: 60 }, signal: AbortSignal.timeout(3500) }),
      fetch(`${API_URL}/products?isNewArrival=true&limit=4`, { next: { revalidate: 60 }, signal: AbortSignal.timeout(3500) }),
      fetch(`${API_URL}/ops/settings/public/website`, { next: { revalidate: 30 }, signal: AbortSignal.timeout(3500) })
    ]);

    const brandsJson = brandsRes.ok ? await brandsRes.json() : { data: [] };
    const bestJson = bestRes.ok ? await bestRes.json() : { data: { items: [] } };
    const newJson = newRes.ok ? await newRes.json() : { data: { items: [] } };
    const websiteJson = websiteRes.ok ? await websiteRes.json() : { data: null };
    const website = normalizeWebsiteSettings(websiteJson?.data);

    return {
      brands: (brandsJson.data || []) as Brand[],
      bestSellers: (bestJson.data?.items || []) as Product[],
      newArrivals: (newJson.data?.items || []) as Product[],
      heroSlides: normalizeHeroSlides(websiteJson?.data?.heroSlides),
      website
    };
  } catch {
    return {
      brands: [],
      bestSellers: [],
      newArrivals: [],
      heroSlides: DEFAULT_HERO_SLIDES,
      website: DEFAULT_WEBSITE_SETTINGS
    };
  }
}

export default async function HomePage() {
  const { brands, bestSellers, newArrivals, heroSlides, website } = await getHomeData();
  return (
    <HomeClient
      brands={brands}
      bestSellers={bestSellers}
      newArrivals={newArrivals}
      heroSlides={heroSlides}
      initialWebsite={website}
    />
  );
}
