'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { ArrowUpRight, CheckCircle2, Sparkles, Star } from 'lucide-react';
import type { Brand, Product } from '@/types';
import { ProductCard } from '@/components/ProductCard';
import { HeroCarousel } from '@/components/HeroCarousel';
import { BrandStorySection } from '@/components/BrandStorySection';
import { DEFAULT_HERO_SLIDES, type HeroSlide } from '@/lib/heroSlides';
import { DEFAULT_WEBSITE_SETTINGS, type WebsiteSettings } from '@/lib/websiteSettings';
import { apiFetch } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import { ButtonSpinner } from '@/components/ui/ButtonSpinner';
import { getHdImageUrl } from '@/lib/imageUrl';

interface PublicReviewItem {
  _id: string;
  authorName: string;
  rating: number;
  title?: string;
  comment: string;
  isVerifiedPurchase?: boolean;
  product?: { name: string; slug: string };
}

interface HomeClientProps {
  brands: Brand[];
  bestSellers: Product[];
  newArrivals: Product[];
  heroSlides?: HeroSlide[];
  initialWebsite?: WebsiteSettings;
  initialReviews?: PublicReviewItem[];
}

const FRAGRANCE_DISCOVERY = [
  {
    code: '01',
    family: 'Woody',
    notes: ['Bergamot', 'Cedarwood', 'Vetiver'],
    mood: 'Warm, balanced & versatile',
    glow: 'from-[#8B6A3E]/15 via-transparent to-transparent'
  },
  {
    code: '02',
    family: 'Floral',
    notes: ['Rose', 'Iris', 'Peony'],
    mood: 'Soft, fresh & graceful',
    glow: 'from-[#D4939A]/20 via-transparent to-transparent'
  },
  {
    code: '03',
    family: 'Oriental',
    notes: ['Saffron', 'Amber', 'Sandalwood'],
    mood: 'Rich, warm & memorable',
    glow: 'from-[#C67B3C]/18 via-transparent to-transparent'
  },
  {
    code: '04',
    family: 'Oud',
    notes: ['Aged Oud', 'Resin', 'Amber'],
    mood: 'Deep, smoky & lasting',
    glow: 'from-[#C6A46A]/22 via-transparent to-transparent'
  },
  {
    code: '05',
    family: 'Citrus',
    notes: ['Bergamot', 'Blood Orange', 'Neroli'],
    mood: 'Crisp, bright & uplifting',
    glow: 'from-[#E2A93B]/20 via-transparent to-transparent'
  },
  {
    code: '06',
    family: 'Aquatic',
    notes: ['Sea Salt', 'White Tea', 'Driftwood'],
    mood: 'Clean, airy & modern',
    glow: 'from-[#5D8FA8]/18 via-transparent to-transparent'
  }
];

const TESTIMONIALS: Array<{
  name: string;
  city: string;
  quote: string;
  rating?: number;
  verified?: boolean;
  productName?: string;
  productSlug?: string;
}> = [
  {
    name: 'Rohan Malhotra',
    city: 'Mumbai',
    quote:
      'Ordered DADA Noir Reserve in both 100ml and 30ml travel size. Sealed packaging, timely delivery updates, and great lasting power.',
    rating: 5,
    verified: true
  },
  {
    name: 'Meera Krishnan',
    city: 'Bengaluru',
    quote:
      'ASTAR PERFUME makes it easy to pick the right scent—every fragrance note, strength, and bottle size is clearly listed.',
    rating: 5,
    verified: true
  },
  {
    name: 'Kabir Singhania',
    city: 'New Delhi',
    quote:
      'Maison Lumière Rose d’Or arrived sealed in two days. Neat packaging and smooth checkout.',
    rating: 5,
    verified: true
  },
  {
    name: 'Ananya Patel',
    city: 'Ahmedabad',
    quote:
      'Genuine Al Haramain Oud with batch code intact and careful protective wrapping. Very happy with my order.',
    rating: 5,
    verified: true
  },
  {
    name: 'Zaid Qureshi',
    city: 'Hyderabad',
    quote:
      'Bought Vento Milano & DADA Saffron Elixir for gifting. Helpful tracking updates right to doorstep delivery.',
    rating: 5,
    verified: true
  }
];

export function HomeClient({
  brands,
  bestSellers,
  newArrivals,
  heroSlides,
  initialWebsite,
  initialReviews = []
}: HomeClientProps) {
  const { showToast, websiteSettings, websiteLoaded } = useStore();
  const site = websiteLoaded ? websiteSettings : initialWebsite || websiteSettings || DEFAULT_WEBSITE_SETTINGS;
  const activeSlides = heroSlides && heroSlides.length ? heroSlides : site.heroSlides || DEFAULT_HERO_SLIDES;
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [liveReviews, setLiveReviews] = useState<PublicReviewItem[]>(initialReviews);

  useEffect(() => {
    apiFetch<{ data?: PublicReviewItem[] }>('/reviews/public')
      .then((res) => {
        if (Array.isArray(res.data)) {
          setLiveReviews(res.data);
        }
      })
      .catch(() => {});
  }, []);

  const marqueeReviews = useMemo(() => {
    const formattedReal = liveReviews.map((r) => ({
      name: r.authorName,
      city: r.product?.name || 'Verified Customer',
      quote: r.title ? `${r.title} — ${r.comment}` : r.comment,
      rating: Math.max(1, Math.min(5, Number(r.rating || 5))),
      verified: Boolean(r.isVerifiedPurchase),
      productName: r.product?.name,
      productSlug: r.product?.slug
    }));

    return formattedReal.length >= 4
      ? formattedReal
      : [...formattedReal, ...TESTIMONIALS.slice(0, Math.max(0, 5 - formattedReal.length))];
  }, [liveReviews]);

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    try {
      setSubmitting(true);
      await apiFetch('/ops/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email: newsletterEmail.trim(), source: 'homepage' })
      });
      setNewsletterEmail('');
      showToast('Thank you for subscribing to ASTAR PERFUME.');
    } catch (err: any) {
      showToast(err.message || 'Could not subscribe', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#F8F6F1] text-[#111111]">
      {/* 3. FULL-SCREEN ANIMATED HERO CAROUSEL (MAX 4 REPEATING SLIDES • MOBILE & DESKTOP SIZED PHOTOS) */}
      <HeroCarousel slides={activeSlides} />

      {/* 3B. ANIMATED RED & WHITE STORE NOTICE BANNER (ADMIN CONFIGURABLE) */}
      {site.noticeEnabled !== false && Boolean(site.noticeText?.trim()) && (
        <section
          aria-label="Store announcement"
          className="bg-gradient-to-r from-[#991B1B] via-[#B91C1C] to-[#991B1B] text-white border-y border-white/25 overflow-hidden select-none shadow-[0_8px_24px_-12px_rgba(153,27,27,0.55)]"
        >
          <div className="relative flex items-center py-2.5 sm:py-3">
            <div className="animate-notice-marquee items-center">
              {[0, 1].map((dupIdx) => (
                <div
                  key={dupIdx}
                  aria-hidden={dupIdx > 0}
                  className="flex items-center shrink-0"
                >
                  {[0, 1, 2, 3].map((repeatIdx) => (
                    <div
                      key={repeatIdx}
                      className="flex items-center px-8 sm:px-14 shrink-0"
                    >
                      <span className="font-label text-[11px] sm:text-xs font-semibold tracking-[0.06em] text-white whitespace-nowrap">
                        {site.noticeText.trim()}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 4. FEATURED COLLECTIONS & HOUSES */}
      <motion.section
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={{ duration: 0.55 }}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-9 sm:py-20"
      >
        <div className="text-center max-w-2xl mx-auto mb-6 sm:mb-12">
          <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-[#8A6A34] font-semibold mb-1.5 sm:mb-2">
            Crafted For Every Occasion
          </p>
          <h2 className="font-display text-2xl sm:text-5xl font-normal">Featured Collections</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-6 mb-8 sm:mb-14">
          {[
            {
              title: "Men's Perfumes",
              sub: 'Cedarwood, leather & aged oud',
              href: '/men',
              img: '/images/perfumes/dada-noir.svg'
            },
            {
              title: "Women's Perfumes",
              sub: 'Fresh rose, soft iris & musk',
              href: '/women',
              img: '/images/perfumes/rose-dor.svg'
            },
            {
              title: 'Unisex Editions',
              sub: 'Saffron, amber & crisp bergamot',
              href: '/unisex',
              img: '/images/perfumes/dada-saffron.svg'
            }
          ].map((cat) => (
            <Link key={cat.href} href={cat.href} className="luxury-card rounded-2xl p-3.5 sm:p-5 flex items-center gap-4 sm:gap-5 group">
              <div className="w-16 h-20 sm:w-24 sm:h-28 rounded-xl bg-[#F8F6F1] p-1.5 sm:p-2 shrink-0 overflow-hidden">
                <img src={cat.img} alt={cat.title} width={96} height={112} decoding="async" className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-500" />
              </div>
              <div className="min-w-0">
                <h3 className="font-display text-lg sm:text-2xl font-medium text-[#111111] group-hover:text-[#9E7E49] transition-colors">
                  {cat.title}
                </h3>
                <p className="text-[11px] sm:text-xs text-[#5E5E5E] mt-0.5 sm:mt-1 line-clamp-2">{cat.sub}</p>
                <span className="inline-block font-label text-[9px] sm:text-[10px] uppercase tracking-[0.18em] font-medium text-[#111111] mt-2 sm:mt-4">
                  Shop Now
                </span>
              </div>
            </Link>
          ))}
        </div>

        {/* Partner Fragrance Brands */}
        <div className="flex items-end justify-between mb-4 sm:mb-6 gap-2">
          <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.18em] sm:tracking-[0.22em] text-[#666666] font-medium">
            Featured Perfume Brands
          </p>
          <Link href="/brands" className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.16em] text-[#111111] hover:text-[#8A6A34] underline shrink-0">
            View All Brands
          </Link>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5">
          {brands.map((b) => (
            <Link key={b._id} href={`/brands/${b.slug}`} className="luxury-card rounded-xl sm:rounded-2xl p-3 sm:p-5 text-center">
              <img
                src={getHdImageUrl(b.logoUrl, '/images/brands/dada.svg')}
                alt={b.name}
                width={400}
                height={160}
                loading="lazy"
                decoding="async"
                className="w-full h-12 sm:h-20 object-contain rounded-xl mb-2.5 sm:mb-4 bg-[#F8F6F1] p-2"
              />
              <h3 className="font-display text-sm sm:text-xl font-medium truncate">{b.name}</h3>
              <p className="text-[10px] sm:text-xs text-[#666666] mt-0.5 sm:mt-1 line-clamp-1">{b.tagline}</p>
              <p className="font-label text-[8px] sm:text-[10px] uppercase tracking-[0.12em] sm:tracking-[0.18em] text-[#8A6A34] font-semibold mt-2 sm:mt-3">
                {b.countryOfOrigin} • {b.productCount || 0} Scents
              </p>
            </Link>
          ))}
        </div>
      </motion.section>

      {/* 5. BEST-SELLING FRAGRANCES */}
      <motion.section
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={{ duration: 0.55 }}
        className="bg-white border-y border-[#E8E3DA] py-9 sm:py-20"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 sm:gap-4 mb-6 sm:mb-10">
            <div>
              <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-[#8A6A34] font-semibold mb-1">
                Customer Favorites
              </p>
              <h2 className="font-display text-2xl sm:text-4xl font-normal">Signature Scents</h2>
            </div>
            <Link
              href="/best-sellers"
              className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.18em] text-[#111111] hover:text-[#C6A46A] underline"
            >
              View All Best Sellers
            </Link>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-6">
            {bestSellers.map((p) => (
              <ProductCard key={p._id} product={p} />
            ))}
          </div>
        </div>
      </motion.section>

      {/* 8. ANIMATED BRAND STORY & OPTIONAL BACKGROUND VIDEO */}
      <BrandStorySection site={site} />

      {/* 6. NEW ARRIVALS */}
      <motion.section
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={{ duration: 0.55 }}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-9 sm:py-20"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 sm:gap-4 mb-6 sm:mb-10">
          <div>
            <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-[#8A6A34] font-semibold mb-1">
              Discover Luxury
            </p>
            <h2 className="font-display text-2xl sm:text-4xl font-normal">New Arrivals</h2>
          </div>
          <Link
            href="/new-arrivals"
            className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.18em] text-[#111111] hover:text-[#C6A46A] underline"
          >
            View All New Arrivals
          </Link>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-6">
          {newArrivals.map((p) => (
            <ProductCard key={p._id} product={p} />
          ))}
        </div>
      </motion.section>

      {/* 9. FRAGRANCE DISCOVERY SECTION */}
      <motion.section
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={{ duration: 0.55 }}
        className="bg-white border-y border-[#E8E3DA] py-10 sm:py-20"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-7 sm:mb-12">
            <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-[#8A6A34] font-semibold mb-1.5 sm:mb-2">
              Fragrance Notes
            </p>
            <h2 className="font-display text-2xl sm:text-5xl font-normal text-[#111111]">Find Your Fragrance</h2>
            <p className="text-xs sm:text-sm text-[#5E5E5E] mt-1.5 sm:mt-2">
              Browse fragrances by scent family to find what suits your personality and occasion.
            </p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5">
            {FRAGRANCE_DISCOVERY.map((item) => (
              <Link
                key={item.family}
                href={`/shop?fragranceFamily=${encodeURIComponent(item.family)}`}
                className="group relative overflow-hidden bg-gradient-to-br from-[#FCFBF8] via-[#F7F3EA] to-[#F1EAE0] hover:from-[#FFFFFF] hover:via-[#FAF5EA] hover:to-[#F3E8D4] border border-[#E5DDD0] hover:border-[#C6A46A] rounded-2xl p-4 sm:p-6 transition-all duration-300 ease-out hover:-translate-y-1 hover:shadow-[0_18px_38px_-20px_rgba(158,126,73,0.42)] flex flex-col justify-between min-h-[155px] sm:min-h-[195px]"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-0 right-0 h-[2.5px] bg-[#C6A46A] origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-300"
                />
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute -top-10 -right-10 w-32 h-32 rounded-full bg-gradient-to-br ${item.glow} blur-xl transition-transform duration-500 group-hover:scale-125`}
                />

                <div className="relative z-10 space-y-2.5 sm:space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-label text-[10px] sm:text-[11px] tracking-[0.22em] font-semibold text-[#9E7E49]">
                      <Sparkles className="w-3 h-3 text-[#C6A46A]" />
                      {item.code}
                    </span>
                    <span className="w-7 h-7 rounded-full border border-[#E2D8C7] group-hover:border-[#C6A46A] bg-white group-hover:bg-[#171717] flex items-center justify-center transition-colors">
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#111111] group-hover:text-[#C6A46A] transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
                  </div>

                  <h3 className="font-display text-xl sm:text-3xl font-normal text-[#111111] group-hover:text-[#8A6A34] transition-colors">
                    {item.family}
                  </h3>

                  <div className="flex flex-wrap gap-1.5">
                    {item.notes.map((note) => (
                      <span
                        key={note}
                        className="px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] bg-white/95 border border-[#E6DFD2] group-hover:border-[#C6A46A]/60 text-[#4A443B] transition-colors"
                      >
                        {note}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="relative z-10 pt-4 sm:pt-5 mt-3 sm:mt-4 border-t border-[#E6DFD2]/80 flex items-center justify-between gap-2">
                  <p className="font-label text-[9px] sm:text-[10px] uppercase tracking-[0.12em] sm:tracking-[0.16em] font-semibold text-[#8A6A34]">
                    {item.mood}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </motion.section>

      {/* 10. CUSTOMER TESTIMONIALS & REAL REVIEWS (CONTINUOUS NON-STOP MARQUEE) */}
      <motion.section
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        transition={{ duration: 0.6 }}
        className="py-9 sm:py-20 overflow-hidden"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center mb-6 sm:mb-12">
          <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-[#8A6A34] font-semibold mb-1.5 sm:mb-2">
            Customer Stories
          </p>
          <h2 className="font-display text-2xl sm:text-4xl font-normal">What Customers Say</h2>
        </div>

        <div className="relative w-full overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]">
          <div className="animate-luxury-marquee gap-4 sm:gap-6 px-4 py-2">
            {[...marqueeReviews, ...marqueeReviews].map((t, idx) => (
              <div
                key={`${t.name}-${idx}`}
                className="w-[265px] sm:w-[360px] shrink-0 bg-white border border-[#E8E3DA] hover:border-[#C6A46A] rounded-2xl p-4 sm:p-7 flex flex-col justify-between transition-colors shadow-[0_12px_28px_-20px_rgba(17,17,17,0.16)]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5 sm:mb-4">
                    <div className="inline-flex items-center gap-1.5 font-label text-[9px] sm:text-[10px] uppercase tracking-[0.16em] text-[#8A6A34] font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {t.verified !== false ? 'Verified Buyer' : 'Customer Review'}
                    </div>
                    <div className="flex items-center gap-0.5 text-[#C6A46A]" aria-label={`${t.rating || 5} out of 5 stars`}>
                      {Array.from({ length: t.rating || 5 }).map((_, sIdx) => (
                        <Star key={sIdx} className="w-3 h-3 fill-[#C6A46A] text-[#C6A46A]" />
                      ))}
                    </div>
                  </div>
                  <p className="font-display italic text-base sm:text-xl text-[#111111] leading-relaxed mb-3.5 sm:mb-6 line-clamp-4">
                    &ldquo;{t.quote}&rdquo;
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 font-label text-[10px] sm:text-[11px] uppercase tracking-[0.14em] text-[#5E5E5E]">
                  <span className="truncate">
                    <span className="text-[#111111] font-medium">{t.name}</span> — {t.city}
                  </span>
                  {t.productSlug && t.productName && (
                    <Link
                      href={`/product/${t.productSlug}`}
                      className="text-[9px] text-[#8A6A34] hover:underline shrink-0"
                    >
                      View
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </motion.section>

      {/* 11. NEWSLETTER SUBSCRIPTION */}
      <section className="bg-white border-t border-[#E8E3DA] py-9 sm:py-16">
        <div className="max-w-2xl mx-auto px-4 text-center">
          <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-[#8A6A34] font-semibold mb-1.5 sm:mb-2">
            {site.newsletterEyebrow}
          </p>
          <h2 className="font-display text-2xl sm:text-4xl font-normal mb-2 sm:mb-3">{site.newsletterTitle}</h2>
          <p className="text-xs sm:text-sm text-[#5E5E5E] mb-6 sm:mb-7">
            {site.newsletterDescription}
          </p>
          <form onSubmit={handleNewsletter} className="flex flex-col sm:flex-row gap-2.5 sm:gap-3 max-w-md mx-auto">
            <input
              type="email"
              required
              value={newsletterEmail}
              onChange={(e) => setNewsletterEmail(e.target.value)}
              placeholder="Enter your email address"
              className="flex-1 px-5 py-3 sm:py-3.5 rounded-full bg-[#F8F6F1] border border-[#E8E3DA] text-sm focus:outline-none focus:border-[#C6A46A]"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-fit min-w-[116px] h-[40px] mx-auto sm:mx-0 px-5 rounded-none bg-[#111111] text-white font-label text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.18em] hover:bg-[#C6A46A] hover:text-[#111111] transition-colors flex items-center justify-center cursor-pointer whitespace-nowrap disabled:opacity-70"
            >
              {submitting ? <ButtonSpinner className="w-3.5 h-3.5" /> : 'Subscribe'}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
