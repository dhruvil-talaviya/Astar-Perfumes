import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  compress: true,
  turbopack: {
    root: path.resolve('.')
  },
  experimental: {
    turbopackPluginRuntimeStrategy: 'workerThreads'
  },
  images: {
    dangerouslyAllowSVG: true,
    qualities: [75, 85, 92, 95, 100],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [64, 96, 128, 256, 384, 512, 640],
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 86400,
    remotePatterns: [
      { protocol: 'https', hostname: 'res.cloudinary.com' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'astarperfume.in' },
      { protocol: 'https', hostname: 'api.astarperfume.in' },
      { protocol: 'http', hostname: 'localhost' }
    ]
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }
        ]
      }
    ];
  }
};

export default nextConfig;
