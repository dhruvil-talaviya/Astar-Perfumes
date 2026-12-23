import type { MetadataRoute } from 'next';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://astarperfumes.com';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/astar-portal', '/account', '/checkout']
      }
    ],
    sitemap: `${SITE_URL}/sitemap.xml`
  };
}
