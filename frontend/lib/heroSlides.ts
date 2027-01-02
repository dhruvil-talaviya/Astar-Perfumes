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

export const MAX_HERO_SLIDES = 5;

export const DEFAULT_HERO_SLIDES: HeroSlide[] = [
  {
    id: 'slide-1',
    eyebrow: 'Astar Perfume • Signature Collection',
    title: 'The Art of Fragrance',
    subtitle: 'Curated extraits, aged oud, and luminous scents crafted to last all day.',
    ctaLabel: 'Shop Perfumes',
    ctaHref: '/shop',
    desktopImage: '/brand/hero-desktop-1-astar.jpg',
    mobileImage: '/brand/hero-mobile-1-astar.jpg',
    imageFit: 'cover',
    textColor: '#16120E',
    accentColor: '#8A6A34',
    buttonBgColor: '#16120E',
    buttonTextColor: '#FFFFFF'
  },
  {
    id: 'slide-2',
    eyebrow: 'Dada Perfume • Evening Edit',
    title: 'Royal Purple Oud & Dubai Night',
    subtitle: 'Smoky royal oud, velvet iris, and deep amber resin in 100ml Extrait de Parfum.',
    ctaLabel: 'Shop Oud Perfumes',
    ctaHref: '/shop?fragranceFamily=Oud',
    desktopImage: '/brand/hero-desktop-2-dada-oud.jpg',
    mobileImage: '/brand/hero-mobile-2-dada-oud.jpg',
    imageFit: 'cover',
    textColor: '#F5EBFF',
    accentColor: '#D4B06A',
    buttonBgColor: '#D4B06A',
    buttonTextColor: '#111111'
  },
  {
    id: 'slide-3',
    eyebrow: 'Dada Perfume • Fresh Aquatic',
    title: 'Cool Mind Extrait',
    subtitle: 'Sicilian bergamot, crisp mint, and sea salt over clean driftwood for all-day freshness.',
    ctaLabel: 'Shop Cool Mind',
    ctaHref: '/product/cool-mind',
    desktopImage: '/brand/hero-desktop-3-dada-coolmind.jpg',
    mobileImage: '/brand/hero-mobile-3-dada-coolmind.jpg',
    imageFit: 'cover',
    textColor: '#072830',
    accentColor: '#0D7A7A',
    buttonBgColor: '#072830',
    buttonTextColor: '#F0FDFC'
  },
  {
    id: 'slide-4',
    eyebrow: 'Dada Perfume • Heritage House',
    title: 'Al Oud & Arabic Editions',
    subtitle: 'Cambodian oud, spiced cardamom, honeyed amber, and frankincense built for lasting sillage.',
    ctaLabel: 'Explore Oriental Scents',
    ctaHref: '/shop?fragranceFamily=Oriental',
    desktopImage: '/brand/hero-desktop-4-dada-arabic.jpg',
    mobileImage: '/brand/hero-mobile-4-dada-arabic.jpg',
    imageFit: 'cover',
    textColor: '#1C1208',
    accentColor: '#9A6B22',
    buttonBgColor: '#1C1208',
    buttonTextColor: '#FBF7EF'
  },
  {
    id: 'slide-5',
    eyebrow: 'Dada Perfume • House Collector Edit',
    title: 'Ad Special & Complete Collection',
    subtitle: 'Crafted in 60ml & 100ml extraits blending saffron, Turkish rose, and smooth sandalwood.',
    ctaLabel: 'Shop All Dada Perfumes',
    ctaHref: '/shop',
    desktopImage: '/brand/hero-desktop-5-dada-collection.jpg',
    mobileImage: '/brand/hero-mobile-5-dada-collection.jpg',
    imageFit: 'cover',
    textColor: '#FBF8F2',
    accentColor: '#D4B06A',
    buttonBgColor: '#FFFFFF',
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
