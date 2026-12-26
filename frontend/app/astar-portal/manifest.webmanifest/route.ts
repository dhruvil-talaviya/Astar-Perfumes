import { NextResponse } from 'next/server';

export function GET() {
  const manifest = {
    id: '/astar-portal',
    name: 'ASTAR PERFUME Admin',
    short_name: 'ASTAR Admin',
    description: 'Private Store Admin Portal & Instant Order Alerts for ASTAR PERFUME.',
    start_url: '/astar-portal/orders',
    scope: '/astar-portal',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#171717',
    theme_color: '#171717',
    icons: [
      {
        src: '/brand/favicon-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any maskable'
      },
      {
        src: '/brand/favicon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any maskable'
      }
    ]
  };

  return NextResponse.json(manifest, {
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600'
    }
  });
}
