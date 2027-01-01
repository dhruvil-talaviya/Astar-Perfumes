const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001/api/v1').replace(/\/+$/, '');

/**
 * Resolves storefront image URLs in crisp HD quality without unintended downscaling
 * or aggressive CDN re-compression.
 */
export function getHdImageUrl(src?: string | null, fallback = ''): string {
  const raw = typeof src === 'string' ? src.trim() : '';
  if (!raw) return fallback;

  // Normalize MongoDB-backed media asset URLs across localhost & production API origins
  const mediaMatch = raw.match(/^(?:https?:\/\/[^/]+)?\/api\/v1\/media\/([a-zA-Z0-9_-]+)(?:\?.*)?$/);
  if (mediaMatch) {
    return `${API_URL}/media/${mediaMatch[1]}`;
  }

  // Cloudinary delivery URLs: enforce q_auto:best, f_auto, dpr_auto
  if (raw.includes('res.cloudinary.com') && raw.includes('/image/upload/')) {
    const [prefix, rest] = raw.split('/image/upload/');
    if (prefix && rest) {
      const segments = rest.split('/');
      const firstSeg = segments[0] || '';
      const hasTransform = !/^v\d+$/.test(firstSeg) && (firstSeg.includes('_') || firstSeg.includes(','));

      if (!hasTransform) {
        return `${prefix}/image/upload/q_auto:best,f_auto,dpr_auto/${rest}`;
      }

      const upgraded = firstSeg
        .replace(/\bq_auto(?::(?:eco|low|good))?\b/g, 'q_auto:best')
        .replace(/\bq_\d{1,2}\b/g, 'q_auto:best');
      const finalTransform = upgraded.includes('q_') ? upgraded : `${upgraded},q_auto:best`;
      segments[0] = finalTransform;
      return `${prefix}/image/upload/${segments.join('/')}`;
    }
  }

  // Unsplash URLs: ensure high width & q=92
  if (raw.includes('images.unsplash.com/')) {
    try {
      const parsed = new URL(raw);
      const existingW = Number(parsed.searchParams.get('w') || '0');
      if (!existingW || existingW < 1600) {
        parsed.searchParams.set('w', '1920');
      }
      parsed.searchParams.set('q', '92');
      if (!parsed.searchParams.has('auto')) {
        parsed.searchParams.set('auto', 'format');
      }
      return parsed.toString();
    } catch {
      return raw;
    }
  }

  return raw;
}
