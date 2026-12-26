import type { MetadataRoute } from 'next';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfume.in';
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001/api/v1';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes = [
    '',
    '/shop',
    '/men',
    '/women',
    '/unisex',
    '/new-arrivals',
    '/best-sellers',
    '/brands',
    '/about',
    '/contact',
    '/faq',
    '/shipping-policy',
    '/no-return-policy',
    '/privacy-policy',
    '/terms'
  ].map((route) => ({
    url: `${SITE_URL}${route}`,
    lastModified: new Date(),
    changeFrequency: 'daily' as const,
    priority: route === '' ? 1.0 : 0.8
  }));

  try {
    const [prodRes, brandRes] = await Promise.all([
      fetch(`${API_URL}/products?limit=200`, {
        next: { revalidate: 300 },
        signal: AbortSignal.timeout(4500)
      }),
      fetch(`${API_URL}/brands`, {
        next: { revalidate: 300 },
        signal: AbortSignal.timeout(4500)
      })
    ]);
    const prodJson = prodRes.ok ? await prodRes.json() : { data: { items: [] } };
    const brandJson = brandRes.ok ? await brandRes.json() : { data: [] };

    const productRoutes = (prodJson.data?.items || []).map((p: any) => ({
      url: `${SITE_URL}/product/${p.slug}`,
      lastModified: new Date(p.updatedAt || Date.now()),
      changeFrequency: 'weekly' as const,
      priority: 0.9
    }));

    const brandRoutes = (brandJson.data || []).map((b: any) => ({
      url: `${SITE_URL}/brands/${b.slug}`,
      lastModified: new Date(b.updatedAt || Date.now()),
      changeFrequency: 'weekly' as const,
      priority: 0.8
    }));

    return [...staticRoutes, ...brandRoutes, ...productRoutes];
  } catch {
    return staticRoutes;
  }
}
