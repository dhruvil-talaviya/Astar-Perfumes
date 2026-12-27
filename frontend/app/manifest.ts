import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Astar Perfume',
    short_name: 'Astar Perfume',
    description:
      'Authentic long lasting perfumes, oud fragrances, Eau de Parfum, and Extraits delivered sealed across India.',
    start_url: '/',
    display: 'standalone',
    background_color: '#F8F6F1',
    theme_color: '#111111',
    icons: [
      {
        src: '/brand/favicon-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any'
      },
      {
        src: '/brand/favicon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any'
      }
    ]
  };
}
