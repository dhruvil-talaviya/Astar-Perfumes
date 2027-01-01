import React from 'react';
import type { Metadata } from 'next';
import { AboutShowcase } from '@/components/AboutShowcase';
import { DEFAULT_WEBSITE_SETTINGS, normalizeWebsiteSettings } from '@/lib/websiteSettings';
import type { Brand } from '@/types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Our Story — 44% Oil Extrait de Parfum in 60ml & 100ml Bottles',
  description:
    'Astar Perfume brings authentic 44% pure perfume oil Extrait de Parfum editions from DADA Perfumes—crafted for long lasting daily use and occasional oud & evening wear in sealed 60ml & 100ml bottles across India.',
  keywords: [
    'About Astar Perfume',
    '44% oil Extrait de Parfum',
    '60ml and 100ml perfume bottles',
    'long lasting daily & occasional perfume',
    'DADA Perfumes India'
  ]
};

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001/api/v1';

async function getAboutData() {
  try {
    const [websiteRes, brandsRes] = await Promise.all([
      fetch(`${API_URL}/ops/settings/public/website`, { cache: 'no-store', signal: AbortSignal.timeout(3500) }),
      fetch(`${API_URL}/brands?featured=true`, { cache: 'no-store', signal: AbortSignal.timeout(3500) })
    ]);
    const websiteJson = websiteRes.ok ? await websiteRes.json() : null;
    const brandsJson = brandsRes.ok ? await brandsRes.json() : { data: [] };
    return {
      site: normalizeWebsiteSettings(websiteJson?.data),
      brands: (brandsJson.data || []) as Brand[]
    };
  } catch {
    return {
      site: DEFAULT_WEBSITE_SETTINGS,
      brands: [] as Brand[]
    };
  }
}

export default async function AboutPage() {
  const { site, brands } = await getAboutData();
  return <AboutShowcase site={site} brands={brands} />;
}
