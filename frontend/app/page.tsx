import React from 'react';
import type { Metadata } from 'next';
import { HomeClient } from '@/components/HomeClient';
import { DEFAULT_HERO_SLIDES, normalizeHeroSlides } from '@/lib/heroSlides';
import { DEFAULT_WEBSITE_SETTINGS, normalizeWebsiteSettings } from '@/lib/websiteSettings';
import type { Brand, Product } from '@/types';

export const revalidate = 30;

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001/api/v1';
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfume.in';

export async function generateMetadata(): Promise<Metadata> {
  try {
    const res = await fetch(`${API_URL}/brands?featured=true`, {
      next: { revalidate: 120 },
      signal: AbortSignal.timeout(2500)
    });
    const json = res.ok ? await res.json() : { data: [] };
    const partnerNames = (json.data || []).map((b: Brand) => b.name).filter(Boolean);
    const partnerText = partnerNames.length
      ? partnerNames.join(', ')
      : 'DADA Perfumes, Maison Lumière, Al Haramain Oud, Vento Milano';

    return {
      title: { absolute: 'Astar Perfume' },
      description: `Buy original long lasting perfumes, oud fragrances, Eau de Parfum & Extraits from ${partnerText} at Astar Perfume. Factory-sealed bottles delivered across India.`,
      keywords: [
        'Astar Perfume',
        ...partnerNames,
        'long lasting perfume',
        'oud perfume',
        'Eau de Parfum',
        'unisex perfume India'
      ],
      alternates: { canonical: SITE_URL }
    };
  } catch {
    return {
      title: { absolute: 'Astar Perfume' },
      alternates: { canonical: SITE_URL }
    };
  }
}

async function getHomeData() {
  try {
    const [brandsRes, bestRes, newRes, websiteRes, reviewsRes] = await Promise.all([
      fetch(`${API_URL}/brands?featured=true`, { next: { revalidate: 60 }, signal: AbortSignal.timeout(8000) }),
      fetch(`${API_URL}/products?isBestSeller=true&limit=4`, { next: { revalidate: 60 }, signal: AbortSignal.timeout(8000) }),
      fetch(`${API_URL}/products?isNewArrival=true&limit=4`, { next: { revalidate: 60 }, signal: AbortSignal.timeout(8000) }),
      fetch(`${API_URL}/ops/settings/public/website`, { next: { revalidate: 30 }, signal: AbortSignal.timeout(8000) }),
      fetch(`${API_URL}/reviews/public`, { next: { revalidate: 30 }, signal: AbortSignal.timeout(8000) })
    ]);

    const brandsJson = brandsRes.ok ? await brandsRes.json() : { data: [] };
    const bestJson = bestRes.ok ? await bestRes.json() : { data: { items: [] } };
    const newJson = newRes.ok ? await newRes.json() : { data: { items: [] } };
    const websiteJson = websiteRes.ok ? await websiteRes.json() : { data: null };
    const reviewsJson = reviewsRes.ok ? await reviewsRes.json() : { data: [] };
    const website = normalizeWebsiteSettings(websiteJson?.data);

    let bestSellers = (bestJson.data?.items || []) as Product[];
    let newArrivals = (newJson.data?.items || []) as Product[];

    if (!bestSellers.length || !newArrivals.length) {
      const allRes = await fetch(`${API_URL}/products?limit=4`, {
        next: { revalidate: 60 },
        signal: AbortSignal.timeout(6000)
      }).catch(() => null);
      if (allRes?.ok) {
        const allJson = await allRes.json().catch(() => ({ data: { items: [] } }));
        const fallbackItems = (allJson?.data?.items || []) as Product[];
        if (!bestSellers.length) bestSellers = fallbackItems;
        if (!newArrivals.length) newArrivals = fallbackItems;
      }
    }

    return {
      brands: (brandsJson.data || []) as Brand[],
      bestSellers,
      newArrivals,
      heroSlides: normalizeHeroSlides(websiteJson?.data?.heroSlides),
      website,
      reviews: (reviewsJson.data || []) as any[]
    };
  } catch {
    return {
      brands: [],
      bestSellers: [],
      newArrivals: [],
      heroSlides: DEFAULT_HERO_SLIDES,
      website: DEFAULT_WEBSITE_SETTINGS,
      reviews: []
    };
  }
}

export default async function HomePage() {
  const { brands, bestSellers, newArrivals, heroSlides, website, reviews } = await getHomeData();
  return (
    <HomeClient
      brands={brands}
      bestSellers={bestSellers}
      newArrivals={newArrivals}
      heroSlides={heroSlides}
      initialWebsite={website}
      initialReviews={reviews}
    />
  );
}
