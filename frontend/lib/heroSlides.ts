export interface HeroSlide {
  id: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaHref: string;
  desktopImage: string;
  mobileImage: string;
  imageFit: 'contain' | 'cover';
  textColor?: string;
  accentColor?: string;
  buttonBgColor?: string;
  buttonTextColor?: string;
}

export const MAX_HERO_SLIDES = 4;

export const DEFAULT_HERO_SLIDES: HeroSlide[] = [
  {
    id: 'slide-1',
    eyebrow: 'Signature Collection',
    title: 'The Art of Fragrance',
    subtitle: 'Bright citrus, warm amber, and timeless scents for every day.',
    ctaLabel: 'Shop Perfumes',
    ctaHref: '/shop',
    desktopImage: '/brand/hero-desktop-1-astar.jpg',
    mobileImage: '/brand/hero-mobile-1-astar.jpg',
    imageFit: 'cover',
    textColor: '#FFFFFF',
    accentColor: '#C6A46A',
    buttonBgColor: '#C6A46A',
    buttonTextColor: '#111111'
  },
  {
    id: 'slide-2',
    eyebrow: 'Oud & Wood',
    title: 'Woods & Aged Oud',
    subtitle: 'Rich oud, warm spice, and smooth woods made for evening wear.',
    ctaLabel: 'Shop Men’s & Oud',
    ctaHref: '/men',
    desktopImage: '/brand/hero-desktop-2.jpg',
    mobileImage: '/brand/hero-mobile-2.jpg',
    imageFit: 'cover',
    textColor: '#FFFFFF',
    accentColor: '#C6A46A',
    buttonBgColor: '#C6A46A',
    buttonTextColor: '#111111'
  },
  {
    id: 'slide-3',
    eyebrow: 'Floral Collection',
    title: 'Discover Your Signature Scent',
    subtitle: 'Soft rose, warm amber, and timeless floral elegance for day and evening.',
    ctaLabel: "Shop Women's",
    ctaHref: '/women',
    desktopImage: '/brand/hero-desktop-3-v2.jpg',
    mobileImage: '/brand/hero-mobile-3-v2.jpg',
    imageFit: 'cover',
    textColor: '#FFFFFF',
    accentColor: '#C6A46A',
    buttonBgColor: '#C6A46A',
    buttonTextColor: '#111111'
  },
  {
    id: 'slide-4',
    eyebrow: 'Original Perfumes',
    title: 'A Scent That Defines You',
    subtitle: 'Sealed bottles from international and Indian houses in 30ml to 200ml sizes.',
    ctaLabel: 'Explore New Arrivals',
    ctaHref: '/new-arrivals',
    desktopImage: '/brand/hero-desktop-4.jpg',
    mobileImage: '/brand/hero-mobile-4.jpg',
    imageFit: 'cover',
    textColor: '#FFFFFF',
    accentColor: '#C6A46A',
    buttonBgColor: '#C6A46A',
    buttonTextColor: '#111111'
  }
];

function sanitizeHexColor(val: unknown, fallback: string) {
  const s = String(val || '').trim();
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s) ? s : fallback;
}

export function normalizeHeroSlides(raw?: Partial<HeroSlide>[] | null): HeroSlide[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_HERO_SLIDES;
  }

  const cleaned = raw
    .slice(0, MAX_HERO_SLIDES)
    .map((item, idx) => {
      const fallback = DEFAULT_HERO_SLIDES[idx % DEFAULT_HERO_SLIDES.length];
      const desktopImage = String(item?.desktopImage || '').trim() || fallback.desktopImage;
      const mobileImage = String(item?.mobileImage || '').trim() || desktopImage || fallback.mobileImage;
      return {
        id: String(item?.id || `slide-${idx + 1}`),
        eyebrow: String(item?.eyebrow || '').trim() || fallback.eyebrow,
        title: String(item?.title || '').trim() || fallback.title,
        subtitle: String(item?.subtitle || '').trim() || fallback.subtitle,
        ctaLabel: String(item?.ctaLabel || '').trim() || fallback.ctaLabel,
        ctaHref: String(item?.ctaHref || '').trim() || fallback.ctaHref,
        desktopImage,
        mobileImage,
        imageFit: item?.imageFit === 'contain' ? 'contain' : 'cover',
        textColor: sanitizeHexColor(item?.textColor, fallback.textColor || '#FFFFFF'),
        accentColor: sanitizeHexColor(item?.accentColor, fallback.accentColor || '#C6A46A'),
        buttonBgColor: sanitizeHexColor(item?.buttonBgColor, fallback.buttonBgColor || '#C6A46A'),
        buttonTextColor: sanitizeHexColor(item?.buttonTextColor, fallback.buttonTextColor || '#111111')
      } satisfies HeroSlide;
    })
    .filter((slide) => Boolean(slide.desktopImage || slide.mobileImage));

  return cleaned.length > 0 ? cleaned.slice(0, MAX_HERO_SLIDES) : DEFAULT_HERO_SLIDES;
}
