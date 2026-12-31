import { DEFAULT_HERO_SLIDES, normalizeHeroSlides, type HeroSlide } from '@/lib/heroSlides';

export interface SocialLinks {
  instagram?: string;
  facebook?: string;
  youtube?: string;
  pinterest?: string;
  whatsapp?: string;
}

export interface WebsiteSettings {
  storeName: string;
  tagline: string;
  logoDarkUrl: string;
  logoLightUrl: string;
  supportEmail: string;
  supportPhone: string;
  supportHours: string;
  whatsappNumber: string;
  whatsappDefaultMessage: string;
  storeSubtitle: string;
  storeAddress: string;
  footerDescription: string;
  footerNewsletterTitle: string;
  footerNewsletterDescription: string;
  copyrightText: string;
  brandStoryEyebrow: string;
  brandStoryTitle: string;
  brandStoryBody1: string;
  brandStoryBody2: string;
  brandStoryImageUrl: string;
  brandStoryVideoUrl?: string;
  newsletterEyebrow: string;
  newsletterTitle: string;
  newsletterDescription: string;
  aboutDescription1: string;
  aboutDescription2: string;
  socialLinks: SocialLinks;
  heroSlides: HeroSlide[];
  noticeEnabled: boolean;
  noticeLabel: string;
  noticeText: string;
}

export const DEFAULT_WEBSITE_SETTINGS: WebsiteSettings = {
  storeName: 'ASTAR PERFUME',
  tagline: 'Discover Your Signature Scent.',
  logoDarkUrl: '/brand/astar-logo.svg',
  logoLightUrl: '/brand/astar-logo-light.svg',
  supportEmail: 'astarperfumes01@gmail.com',
  supportPhone: '+91 8200198926',
  supportHours: 'Mon–Sat, 10 AM – 7 PM IST',
  whatsappNumber: '918200198926',
  whatsappDefaultMessage: 'Hello ASTAR PERFUME! I would like fragrance recommendations or order support.',
  storeSubtitle: 'Surat Fragrance Studio & Client Care',
  storeAddress: 'Surat, Gujarat 395006, India',
  footerDescription:
    'Authentic multi-brand perfumes chosen for lasting style and everyday confidence.',
  footerNewsletterTitle: 'Newsletter',
  footerNewsletterDescription: 'Get updates on new arrivals, back-in-stock favorites, and special offers.',
  copyrightText:
    'All rights reserved. Perfume orders follow our No-Return Policy to maintain hygiene and seal integrity.',
  brandStoryEyebrow: 'ASTAR PERFUME • Our Story',
  brandStoryTitle: 'A Scent That Defines You',
  brandStoryBody1:
    'Great perfume begins with genuine quality. At ASTAR PERFUME, we work directly with trusted fragrance brands and authorized distributors—never decanting, diluting, or opening any bottle.',
  brandStoryBody2:
    'Whether you choose a sleek 60ml everyday spray or a full 100ml signature bottle, every fragrance ships factory-sealed with tracked delivery across India.',
  brandStoryImageUrl: '/brand/brand-story-bottle.jpg',
  brandStoryVideoUrl: '',
  newsletterEyebrow: 'Stay Updated',
  newsletterTitle: 'Join Our Newsletter',
  newsletterDescription:
    'Receive updates on new perfume launches, DADA Perfumes restocks, and subscriber offers.',
  aboutDescription1:
    'ASTAR PERFUME brings together genuine fragrances from international and Indian perfume brands, delivered in sealed original packaging.',
  aboutDescription2:
    'Every bottle size ships with live order tracking and secure Razorpay checkout across India.',
  socialLinks: {
    instagram: 'https://instagram.com/astar.perfumes',
    facebook: '',
    youtube: '',
    pinterest: '',
    whatsapp: 'https://wa.me/918200198926'
  },
  heroSlides: DEFAULT_HERO_SLIDES,
  noticeEnabled: true,
  noticeLabel: '',
  noticeText: 'We are going to start selling real products from next week.'
};

export function normalizeWebsiteSettings(raw?: Partial<WebsiteSettings> | null): WebsiteSettings {
  if (!raw || typeof raw !== 'object') return DEFAULT_WEBSITE_SETTINGS;
  const str = (val: unknown, fallback: string) => {
    const s = typeof val === 'string' ? val.trim() : '';
    return s || fallback;
  };
  const socialRaw = raw.socialLinks && typeof raw.socialLinks === 'object' ? raw.socialLinks : {};
  const whatsappNumber = str(raw.whatsappNumber, DEFAULT_WEBSITE_SETTINGS.whatsappNumber);
  const whatsappDigits = whatsappNumber.replace(/\D/g, '');
  const rawWaSocial = typeof socialRaw.whatsapp === 'string' ? socialRaw.whatsapp.trim() : '';
  const syncedWaSocial =
    whatsappDigits && whatsappDigits !== '919999999999' && (!rawWaSocial || rawWaSocial.includes('919999999999'))
      ? `https://wa.me/${whatsappDigits}`
      : rawWaSocial || (whatsappDigits ? `https://wa.me/${whatsappDigits}` : DEFAULT_WEBSITE_SETTINGS.socialLinks.whatsapp);

  const mergedSocials: SocialLinks = {
    instagram:
      typeof socialRaw.instagram === 'string' ? socialRaw.instagram.trim() : DEFAULT_WEBSITE_SETTINGS.socialLinks.instagram,
    facebook: typeof socialRaw.facebook === 'string' ? socialRaw.facebook.trim() : '',
    youtube: typeof socialRaw.youtube === 'string' ? socialRaw.youtube.trim() : '',
    pinterest: typeof socialRaw.pinterest === 'string' ? socialRaw.pinterest.trim() : '',
    whatsapp: syncedWaSocial
  };

  return {
    storeName: str(raw.storeName, DEFAULT_WEBSITE_SETTINGS.storeName),
    tagline: str(raw.tagline, DEFAULT_WEBSITE_SETTINGS.tagline),
    logoDarkUrl: str(raw.logoDarkUrl, DEFAULT_WEBSITE_SETTINGS.logoDarkUrl),
    logoLightUrl: str(raw.logoLightUrl, DEFAULT_WEBSITE_SETTINGS.logoLightUrl),
    supportEmail: str(raw.supportEmail, DEFAULT_WEBSITE_SETTINGS.supportEmail),
    supportPhone: str(raw.supportPhone, DEFAULT_WEBSITE_SETTINGS.supportPhone),
    supportHours: str(raw.supportHours, DEFAULT_WEBSITE_SETTINGS.supportHours),
    whatsappNumber,
    whatsappDefaultMessage: str(raw.whatsappDefaultMessage, DEFAULT_WEBSITE_SETTINGS.whatsappDefaultMessage),
    storeSubtitle: str(raw.storeSubtitle, DEFAULT_WEBSITE_SETTINGS.storeSubtitle),
    storeAddress: str(raw.storeAddress, DEFAULT_WEBSITE_SETTINGS.storeAddress),
    footerDescription: str(raw.footerDescription, DEFAULT_WEBSITE_SETTINGS.footerDescription),
    footerNewsletterTitle: str(raw.footerNewsletterTitle, DEFAULT_WEBSITE_SETTINGS.footerNewsletterTitle),
    footerNewsletterDescription: str(
      raw.footerNewsletterDescription,
      DEFAULT_WEBSITE_SETTINGS.footerNewsletterDescription
    ),
    copyrightText: str(raw.copyrightText, DEFAULT_WEBSITE_SETTINGS.copyrightText),
    brandStoryEyebrow: str(raw.brandStoryEyebrow, DEFAULT_WEBSITE_SETTINGS.brandStoryEyebrow),
    brandStoryTitle: str(raw.brandStoryTitle, DEFAULT_WEBSITE_SETTINGS.brandStoryTitle),
    brandStoryBody1: str(raw.brandStoryBody1, DEFAULT_WEBSITE_SETTINGS.brandStoryBody1),
    brandStoryBody2: str(raw.brandStoryBody2, DEFAULT_WEBSITE_SETTINGS.brandStoryBody2),
    brandStoryImageUrl:
      raw.brandStoryImageUrl === '/images/perfumes/dada-saffron.svg'
        ? DEFAULT_WEBSITE_SETTINGS.brandStoryImageUrl
        : str(raw.brandStoryImageUrl, DEFAULT_WEBSITE_SETTINGS.brandStoryImageUrl),
    brandStoryVideoUrl: typeof raw.brandStoryVideoUrl === 'string' ? raw.brandStoryVideoUrl.trim() : '',
    newsletterEyebrow: str(raw.newsletterEyebrow, DEFAULT_WEBSITE_SETTINGS.newsletterEyebrow),
    newsletterTitle: str(raw.newsletterTitle, DEFAULT_WEBSITE_SETTINGS.newsletterTitle),
    newsletterDescription: str(raw.newsletterDescription, DEFAULT_WEBSITE_SETTINGS.newsletterDescription),
    aboutDescription1: str(raw.aboutDescription1, DEFAULT_WEBSITE_SETTINGS.aboutDescription1),
    aboutDescription2: str(raw.aboutDescription2, DEFAULT_WEBSITE_SETTINGS.aboutDescription2),
    socialLinks: mergedSocials,
    heroSlides: normalizeHeroSlides(raw.heroSlides),
    noticeEnabled:
      typeof raw.noticeEnabled === 'boolean'
        ? raw.noticeEnabled
        : DEFAULT_WEBSITE_SETTINGS.noticeEnabled,
    noticeLabel:
      typeof raw.noticeLabel === 'string'
        ? raw.noticeLabel.trim()
        : DEFAULT_WEBSITE_SETTINGS.noticeLabel,
    noticeText:
      typeof raw.noticeText === 'string'
        ? raw.noticeText.trim()
        : DEFAULT_WEBSITE_SETTINGS.noticeText
  };
}
