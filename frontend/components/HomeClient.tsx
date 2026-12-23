'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { CheckCircle2, Sparkles } from 'lucide-react';
import type { Brand, Product } from '@/types';
import { ProductCard } from '@/components/ProductCard';
import { HeroCarousel } from '@/components/HeroCarousel';
import { DEFAULT_HERO_SLIDES, type HeroSlide } from '@/lib/heroSlides';
import { DEFAULT_WEBSITE_SETTINGS, type WebsiteSettings } from '@/lib/websiteSettings';
import { apiFetch } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

interface HomeClientProps {
  brands: Brand[];
  bestSellers: Product[];
  newArrivals: Product[];
  heroSlides?: HeroSlide[];
  initialWebsite?: WebsiteSettings;
}

const FRAGRANCE_DISCOVERY = [
  {
    family: 'Woody',
    notes: 'Calabrian Bergamot • Smoked Cedar • Vetiver',
    mood: 'Grounded, crisp & architectural',
    tone: 'bg-[#111111] text-white'
  },
  {
    family: 'Floral',
    notes: 'Centifolia Rose • Florentine Iris • Peony',
    mood: 'Luminous, romantic & effortless',
    tone: 'bg-white text-[#111111]'
  },
  {
    family: 'Oriental',
    notes: 'Kashmiri Saffron • Amber • Mysore Sandalwood',
    mood: 'Opulent, warm & captivating',
    tone: 'bg-white text-[#111111]'
  },
  {
    family: 'Oud',
    notes: 'Aged Agarwood • Labdanum • Ambergris',
    mood: 'Regal, smoky & enduring',
    tone: 'bg-[#111111] text-[#C6A46A]'
  },
  {
    family: 'Citrus',
    notes: 'Amalfi Bergamot • Blood Orange • Neroli',
    mood: 'Sunlit, vibrant & refreshing',
    tone: 'bg-white text-[#111111]'
  },
  {
    family: 'Aquatic',
    notes: 'Sea Salt • White Tea • Driftwood',
    mood: 'Clean, mineral & contemporary',
    tone: 'bg-white text-[#111111]'
  }
];

const TESTIMONIALS = [
  {
    name: 'Rohan Malhotra',
    city: 'Mumbai',
    quote:
      'Ordered DADA Noir Reserve in both 100ml and 30ml travel size. Sealed packaging, prompt delivery updates, and unmistakable longevity.'
  },
  {
    name: 'Meera Krishnan',
    city: 'Bengaluru',
    quote:
      'ASTAR PERFUME makes choosing a signature scent effortless—every fragrance note, concentration, and bottle size is presented with clarity.'
  },
  {
    name: 'Kabir Singhania',
    city: 'New Delhi',
    quote:
      'Maison Lumière Rose d’Or arrived factory-sealed within two days. Refined presentation from checkout to unboxing.'
  },
  {
    name: 'Ananya Patel',
    city: 'Ahmedabad',
    quote:
      'Genuine Al Haramain Oud with batch code intact and luxurious double-cushioned wrapping. Easily my trusted scent destination.'
  },
  {
    name: 'Zaid Qureshi',
    city: 'Hyderabad',
    quote:
      'Purchased Vento Milano & DADA Saffron Elixir for gifting. Crisp tracking alerts from Mumbai dispatch right to doorstep delivery.'
  }
];

export function HomeClient({ brands, bestSellers, newArrivals, heroSlides, initialWebsite }: HomeClientProps) {
  const { showToast, websiteSettings } = useStore();
  const site = initialWebsite || websiteSettings || DEFAULT_WEBSITE_SETTINGS;
  const activeSlides = heroSlides && heroSlides.length ? heroSlides : site.heroSlides || DEFAULT_HERO_SLIDES;
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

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
      showToast('Welcome to The Olfactory Letter.');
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

      {/* 4. FEATURED COLLECTIONS & HOUSES */}
      <motion.section
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={{ duration: 0.55 }}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-20"
      >
        <div className="text-center max-w-2xl mx-auto mb-7 sm:mb-12">
          <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-[#C6A46A] font-medium mb-1.5 sm:mb-2">
            Crafted For Every Occasion
          </p>
          <h2 className="font-display text-3xl sm:text-5xl font-normal">Featured Collections</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-6 mb-10 sm:mb-14">
          {[
            {
              title: "Men's Perfumes",
              sub: 'Smoked cedar, leather & aged oud',
              href: '/men',
              img: '/images/perfumes/dada-noir.svg'
            },
            {
              title: "Women's Perfumes",
              sub: 'Centifolia rose, iris & cashmere',
              href: '/women',
              img: '/images/perfumes/rose-dor.svg'
            },
            {
              title: 'Unisex Editions',
              sub: 'Kashmiri saffron, sea salt & bergamot',
              href: '/unisex',
              img: '/images/perfumes/dada-saffron.svg'
            }
          ].map((cat) => (
            <Link key={cat.href} href={cat.href} className="luxury-card rounded-2xl p-3.5 sm:p-5 flex items-center gap-4 sm:gap-5 group">
              <div className="w-16 h-20 sm:w-24 sm:h-28 rounded-xl bg-[#F8F6F1] p-1.5 sm:p-2 shrink-0 overflow-hidden">
                <img src={cat.img} alt={cat.title} className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-500" />
              </div>
              <div className="min-w-0">
                <h3 className="font-display text-xl sm:text-2xl font-medium text-[#111111] group-hover:text-[#9E7E49] transition-colors">
                  {cat.title}
                </h3>
                <p className="text-[11px] sm:text-xs text-[#777777] mt-0.5 sm:mt-1 line-clamp-2">{cat.sub}</p>
                <span className="inline-block font-label text-[9px] sm:text-[10px] uppercase tracking-[0.18em] font-medium text-[#111111] mt-2 sm:mt-4">
                  Explore
                </span>
              </div>
            </Link>
          ))}
        </div>

        {/* Partner Fragrance Houses */}
        <div className="flex items-end justify-between mb-4 sm:mb-6 gap-2">
          <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.18em] sm:tracking-[0.22em] text-[#777777]">
            Authorized Fragrance Houses
          </p>
          <Link href="/brands" className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.16em] text-[#111111] hover:text-[#C6A46A] underline shrink-0">
            All Houses
          </Link>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5">
          {brands.map((b) => (
            <Link key={b._id} href={`/brands/${b.slug}`} className="luxury-card rounded-xl sm:rounded-2xl p-3 sm:p-5 text-center">
              <img
                src={b.logoUrl || '/images/brands/dada.svg'}
                alt={b.name}
                className="w-full h-12 sm:h-20 object-contain rounded-xl mb-2.5 sm:mb-4 bg-[#F8F6F1] p-2"
              />
              <h3 className="font-display text-sm sm:text-xl font-medium truncate">{b.name}</h3>
              <p className="text-[10px] sm:text-xs text-[#777777] mt-0.5 sm:mt-1 line-clamp-1">{b.tagline}</p>
              <p className="font-label text-[8px] sm:text-[10px] uppercase tracking-[0.12em] sm:tracking-[0.18em] text-[#C6A46A] mt-2 sm:mt-3">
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
        className="bg-white border-y border-[#E8E3DA] py-12 sm:py-20"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 sm:gap-4 mb-7 sm:mb-10">
            <div>
              <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-[#C6A46A] font-medium mb-1">
                Most Coveted
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-normal">Signature Scents</h2>
            </div>
            <Link
              href="/best-sellers"
              className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.18em] text-[#111111] hover:text-[#C6A46A] underline"
            >
              View Signature Scents
            </Link>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-6">
            {bestSellers.map((p) => (
              <ProductCard key={p._id} product={p} />
            ))}
          </div>
        </div>
      </motion.section>

      {/* 8. BRAND STORY */}
      <motion.section
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={{ duration: 0.55 }}
        className="bg-[#111111] text-white py-12 sm:py-20"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-7 sm:gap-12 items-center">
          <div className="lg:col-span-5">
            <div className="aspect-[4/3] sm:aspect-[4/5] max-w-xs sm:max-w-none mx-auto rounded-2xl sm:rounded-3xl bg-[#F8F6F1] p-4 sm:p-6 border border-[#C6A46A]/30 flex items-center justify-center">
              <img
                src={site.brandStoryImageUrl || '/images/perfumes/dada-saffron.svg'}
                alt={`${site.storeName} Brand Story`}
                className="w-full h-full object-contain"
              />
            </div>
          </div>
          <div className="lg:col-span-7 space-y-4 sm:space-y-6 text-center lg:text-left">
            <p className="font-brand text-[11px] sm:text-xs uppercase tracking-[0.26em] sm:tracking-[0.3em] text-[#C6A46A]">
              {site.brandStoryEyebrow}
            </p>
            <h2 className="font-display text-3xl sm:text-5xl font-normal leading-tight">
              {site.brandStoryTitle}
            </h2>
            <p className="text-[#CFC9BF] text-sm sm:text-base leading-relaxed max-w-2xl mx-auto lg:mx-0">
              {site.brandStoryBody1}
            </p>
            <p className="text-[#A8A196] text-xs sm:text-sm leading-relaxed max-w-2xl mx-auto lg:mx-0">
              {site.brandStoryBody2}
            </p>
            <div className="pt-2 flex justify-center lg:justify-start">
              <Link
                href="/about"
                className="inline-flex w-fit items-center justify-center px-5 py-2.5 rounded-none bg-white text-[#111111] font-label text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.18em] hover:bg-[#C6A46A] transition-colors whitespace-nowrap"
              >
                Our Story
              </Link>
            </div>
          </div>
        </div>
      </motion.section>

      {/* 6. NEW ARRIVALS */}
      <motion.section
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={{ duration: 0.55 }}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-20"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 sm:gap-4 mb-7 sm:mb-10">
          <div>
            <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-[#C6A46A] font-medium mb-1">
              Discover Luxury
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-normal">New Arrivals</h2>
          </div>
          <Link
            href="/new-arrivals"
            className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.18em] text-[#111111] hover:text-[#C6A46A] underline"
          >
            Explore New Releases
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
        className="bg-white border-y border-[#E8E3DA] py-12 sm:py-20"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-12">
            <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-[#C6A46A] font-medium mb-1.5 sm:mb-2 flex items-center justify-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Fragrance Notes
            </p>
            <h2 className="font-display text-3xl sm:text-5xl font-normal">Find Your Fragrance</h2>
            <p className="text-xs sm:text-sm text-[#777777] mt-1.5 sm:mt-2">
              Navigate by olfactory family to uncover compositions crafted for your mood and occasion.
            </p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-5">
            {FRAGRANCE_DISCOVERY.map((item) => (
              <Link
                key={item.family}
                href={`/shop?fragranceFamily=${encodeURIComponent(item.family)}`}
                className={`${item.tone} border border-[#E8E3DA] rounded-xl sm:rounded-2xl p-3.5 sm:p-6 hover:border-[#C6A46A] transition-all group flex flex-col justify-between`}
              >
                <div>
                  <h3 className="font-display text-lg sm:text-2xl font-medium">{item.family}</h3>
                  <p className="text-[11px] sm:text-xs opacity-75 mt-1 sm:mt-2 line-clamp-2">{item.notes}</p>
                </div>
                <p className="font-label text-[8px] sm:text-[10px] uppercase tracking-[0.12em] sm:tracking-[0.16em] text-[#C6A46A] mt-3 sm:mt-4">
                  {item.mood}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </motion.section>

      {/* 10. CUSTOMER TESTIMONIALS (ANIMATED CONTINUOUS GLIDE) */}
      <motion.section
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        transition={{ duration: 0.6 }}
        className="py-12 sm:py-20 overflow-hidden"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center mb-8 sm:mb-12">
          <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-[#C6A46A] font-medium mb-1.5 sm:mb-2">
            Verified Collectors
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-normal">Client Impressions</h2>
        </div>

        <div className="relative w-full overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]">
          <div className="animate-luxury-marquee gap-4 sm:gap-6 px-4 py-2">
            {[...TESTIMONIALS, ...TESTIMONIALS].map((t, idx) => (
              <div
                key={`${t.name}-${idx}`}
                className="w-[280px] sm:w-[360px] shrink-0 bg-white border border-[#E8E3DA] hover:border-[#C6A46A] rounded-2xl p-5 sm:p-7 flex flex-col justify-between transition-colors shadow-[0_12px_28px_-20px_rgba(17,17,17,0.16)]"
              >
                <div>
                  <div className="inline-flex items-center gap-1.5 font-label text-[9px] sm:text-[10px] uppercase tracking-[0.16em] text-[#C6A46A] mb-3 sm:mb-4">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Verified Collector
                  </div>
                  <p className="font-display italic text-lg sm:text-xl text-[#111111] leading-relaxed mb-4 sm:mb-6">
                    &ldquo;{t.quote}&rdquo;
                  </p>
                </div>
                <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.16em] text-[#777777]">
                  <span className="text-[#111111] font-medium">{t.name}</span> — {t.city}
                </p>
              </div>
            ))}
          </div>
        </div>
      </motion.section>

      {/* 11. NEWSLETTER SUBSCRIPTION */}
      <section className="bg-white border-t border-[#E8E3DA] py-12 sm:py-16">
        <div className="max-w-2xl mx-auto px-4 text-center">
          <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-[#C6A46A] font-medium mb-1.5 sm:mb-2">
            {site.newsletterEyebrow}
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-normal mb-2.5 sm:mb-3">{site.newsletterTitle}</h2>
          <p className="text-xs sm:text-sm text-[#777777] mb-6 sm:mb-7">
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
              className="w-fit mx-auto sm:mx-0 px-5 py-2.5 sm:py-3 rounded-none bg-[#111111] text-white font-label text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.18em] hover:bg-[#C6A46A] hover:text-[#111111] transition-colors cursor-pointer whitespace-nowrap"
            >
              {submitting ? 'Joining...' : 'Subscribe'}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
