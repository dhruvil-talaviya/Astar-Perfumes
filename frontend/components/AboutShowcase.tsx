'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { Award, ChevronRight, Layers, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import type { Brand } from '@/types';
import type { WebsiteSettings } from '@/lib/websiteSettings';
import { AmbientMistCanvas } from '@/components/ui/AmbientMistCanvas';
import Story3DBottleStage from '@/components/ui/Story3DBottleStage';
import { getHdImageUrl } from '@/lib/imageUrl';

interface AboutShowcaseProps {
  site: WebsiteSettings;
  brands: Brand[];
}

const PILLARS = [
  {
    number: '01',
    icon: Award,
    title: 'Original Sealed Bottles',
    desc: 'Every fragrance is sourced directly from authorized perfume houses and manufacturers—never decanted, diluted, or unsealed.'
  },
  {
    number: '02',
    icon: Layers,
    title: 'Pure 60ml & 100ml Sizes',
    desc: 'Choose between sleek 60ml everyday bottles and full 100ml signature editions, each clearly stocked with transparent pricing.'
  },
  {
    number: '03',
    icon: ShieldCheck,
    title: 'Safe Pan-India Delivery',
    desc: 'Each glass flacon is cushioned in multi-layer protective wrapping and dispatched with live courier tracking across India.'
  }
];

const BOTTLE_EDITIONS = [
  {
    sizeLabel: '60ml',
    title: 'Everyday Signature',
    subtitle: 'Compact Carry & Travel Edition',
    approxSprays: '650+ Fine Mists',
    desc: 'Balanced for office routines, evening outings, and effortless travel in factory-sealed glass.',
    scaleClass: 'w-14 h-20',
    href: '/shop?size=60ml'
  },
  {
    sizeLabel: '100ml',
    title: 'Collector Bottle',
    subtitle: 'Full Signature Wardrobe Edition',
    approxSprays: '1,100+ Fine Mists',
    desc: 'Crafted for loyal daily wear with deeper value per millilitre and lasting Extrait richness.',
    scaleClass: 'w-16 h-24',
    href: '/shop?size=100ml'
  }
];

function PerfumeBottleVector({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 80 110"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Cap */}
      <circle cx="40" cy="18" r="11" stroke="#8A6A34" strokeWidth="1.4" fill="#F8F6F1" />
      <circle cx="36.5" cy="14.5" r="2.5" fill="#C6A46A" fillOpacity="0.45" />
      {/* Neck & Collar */}
      <rect x="33" y="29" width="14" height="8" rx="1.5" stroke="#8A6A34" strokeWidth="1.3" />
      <path d="M27 37H53" stroke="#C6A46A" strokeWidth="1.4" strokeLinecap="round" />
      {/* Glass Flacon Body */}
      <rect
        x="16"
        y="40"
        width="48"
        height="58"
        rx="10"
        stroke="#111111"
        strokeWidth="1.5"
        fill="url(#bottleTint)"
      />
      {/* Atomizer Tube */}
      <path d="M40 37V90" stroke="#8A6A34" strokeWidth="0.9" strokeDasharray="2 2" />
      {/* Label Plaque */}
      <rect
        x="24"
        y="55"
        width="32"
        height="30"
        rx="3"
        fill="#FFFFFF"
        stroke="#C6A46A"
        strokeWidth="1"
      />
      <path d="M31 66H49 M34 73H46" stroke="#111111" strokeWidth="1.2" strokeLinecap="round" />
      <defs>
        <linearGradient id="bottleTint" x1="16" y1="40" x2="64" y2="98" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#EFE8DA" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function AboutShowcase({ site, brands }: AboutShowcaseProps) {
  const storyImage = getHdImageUrl(site.brandStoryImageUrl, '/brand/brand-story-bottle.jpg');
  const storyVideo = site.brandStoryVideoUrl?.trim() || '';

  const partnerGridClass =
    brands.length === 1
      ? 'grid grid-cols-1 max-w-md mx-auto gap-4 sm:gap-5'
      : brands.length === 2
      ? 'grid grid-cols-1 sm:grid-cols-2 max-w-3xl mx-auto gap-4 sm:gap-6'
      : brands.length === 3
      ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6'
      : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6';

  return (
    <div className="bg-[#F8F6F1] text-[#111111] overflow-x-clip">
      {/* 1. LUXURY DARK 3D EDITORIAL BANNER WITH ANIMATED MIST & VECTORS */}
      <section className="relative overflow-hidden bg-[#111111] text-white py-12 sm:py-20 lg:py-24">
        {storyVideo && (
          <video
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            poster={storyImage}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-35"
          >
            <source src={storyVideo} />
          </video>
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_75%_25%,rgba(198,164,106,0.18),transparent_55%),linear-gradient(125deg,rgba(17,17,17,0.92)_0%,rgba(26,22,17,0.8)_55%,rgba(17,17,17,0.96)_100%)]"
        />
        <AmbientMistCanvas particleCount={28} withAura={false} />

        {/* Subtle Architectural Background Vector */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 600"
          fill="none"
          className="pointer-events-none absolute inset-0 w-full h-full opacity-20"
          preserveAspectRatio="xMidYMid slice"
        >
          <circle cx="980" cy="300" r="240" stroke="#C6A46A" strokeWidth="0.6" strokeDasharray="6 8" />
          <circle cx="980" cy="300" r="320" stroke="#C6A46A" strokeWidth="0.4" />
        </svg>

        <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="lg:col-span-7 space-y-5 sm:space-y-6 text-center lg:text-left"
          >
            <div className="flex items-center justify-center lg:justify-start gap-3">
              <span aria-hidden="true" className="h-px w-6 bg-[#C6A46A]/65 hidden sm:inline-block" />
              <p className="font-label text-[10px] sm:text-xs uppercase tracking-[0.28em] text-[#C6A46A] font-semibold">
                {site.brandStoryEyebrow || 'The Art of Fragrance'}
              </p>
            </div>

            <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl font-normal leading-[1.12] tracking-wide text-white">
              About <span className="text-[#C6A46A]">{site.storeName}</span>
            </h1>

            <p className="text-xs sm:text-base text-[#E8E2D7] font-medium tracking-[0.02em] leading-relaxed max-w-xl mx-auto lg:mx-0">
              {site.tagline}
            </p>

            <div className="space-y-4 text-[13px] sm:text-[15px] text-[#D2CCC1] leading-[1.8] tracking-[0.012em] max-w-2xl mx-auto lg:mx-0 pt-1">
              <p>{site.aboutDescription1}</p>
              <p className="text-[#B3ACA0]">{site.aboutDescription2}</p>
            </div>

            {/* Key Metrics Row */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4 max-w-xl mx-auto lg:mx-0 pt-2">
              <div className="rounded-xl border border-[#C6A46A]/25 bg-white/[0.04] px-3 py-3 text-center lg:text-left">
                <p className="font-display text-lg sm:text-2xl text-[#C6A46A]">60 &amp; 100ml</p>
                <p className="mt-0.5 text-[10px] sm:text-[11px] uppercase tracking-[0.14em] text-[#B8B1A5]">
                  Sealed Sizes
                </p>
              </div>
              <div className="rounded-xl border border-[#C6A46A]/25 bg-white/[0.04] px-3 py-3 text-center lg:text-left">
                <p className="font-display text-lg sm:text-2xl text-[#C6A46A]">100%</p>
                <p className="mt-0.5 text-[10px] sm:text-[11px] uppercase tracking-[0.14em] text-[#B8B1A5]">
                  Authentic Juice
                </p>
              </div>
              <div className="rounded-xl border border-[#C6A46A]/25 bg-white/[0.04] px-3 py-3 text-center lg:text-left">
                <p className="font-display text-lg sm:text-2xl text-[#C6A46A]">Pan-India</p>
                <p className="mt-0.5 text-[10px] sm:text-[11px] uppercase tracking-[0.14em] text-[#B8B1A5]">
                  Tracked Dispatch
                </p>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6 }}
            className="lg:col-span-5 max-w-[300px] sm:max-w-sm lg:max-w-none w-full mx-auto"
          >
            <Story3DBottleStage
              imageUrl={storyImage}
              alt={`${site.storeName} Showcase`}
              theme="dark"
              sizePill="60 ML  •  100 ML"
              badgeEyebrow="Authorized Direct Source"
              badgeTitle="Crafted in 60ml & 100ml"
              priority
            />
          </motion.div>
        </div>
      </section>

      {/* 2. OUR CORE COMMITMENTS (3D LIFT CARDS + VECTOR ACCENTS) */}
      <section className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 py-14 sm:py-18 lg:py-20">
        <div className="text-center max-w-2xl mx-auto mb-9 sm:mb-12 space-y-2.5">
          <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.26em] text-[#8A6A34] font-semibold">
            Our Standard
          </p>
          <h2 className="font-display text-2xl sm:text-4xl font-normal text-[#111111] leading-snug">
            Authenticity From Bottle To Doorstep
          </h2>
          <p className="text-xs sm:text-sm text-[#5F584F] leading-relaxed tracking-[0.01em]">
            Direct partnerships, uncut extrait formulations, and clear bottle sizing without compromises.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-7">
          {PILLARS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45, delay: idx * 0.08 }}
                whileHover={{ y: -6 }}
                className="group relative overflow-hidden bg-white border border-[#E5DEC9] hover:border-[#C6A46A] rounded-2xl p-6 sm:p-7 space-y-4 transition-all duration-300 shadow-[0_14px_34px_-22px_rgba(17,17,17,0.16)] hover:shadow-[0_24px_48px_-20px_rgba(138,106,52,0.22)]"
              >
                {/* Decorative Vector Corner Flourish */}
                <svg
                  aria-hidden="true"
                  width="52"
                  height="52"
                  viewBox="0 0 52 52"
                  fill="none"
                  className="pointer-events-none absolute top-0 right-0 opacity-35 group-hover:opacity-75 transition-opacity"
                >
                  <path d="M12 0H52V40" stroke="#C6A46A" strokeWidth="1" />
                  <circle cx="42" cy="10" r="2" fill="#C6A46A" />
                </svg>

                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-[#F8F6F1] border border-[#E8E3DA] group-hover:border-[#C6A46A]/60 flex items-center justify-center transition-colors">
                    <Icon className="w-4 h-4 text-[#8A6A34]" />
                  </div>
                  <span className="font-label text-[11px] tracking-[0.22em] text-[#C6A46A] font-semibold">
                    {item.number}
                  </span>
                </div>

                <h3 className="font-display text-xl sm:text-2xl text-[#111111] leading-snug">
                  {item.title}
                </h3>

                <p className="text-[13px] sm:text-sm text-[#5F584F] leading-[1.75] tracking-[0.01em]">
                  {item.desc}
                </p>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* 3. SIGNATURE 60ML & 100ML SIZE ARCHITECTURE GRID */}
      <section className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 pb-14 sm:pb-18">
        <div className="rounded-3xl bg-white border border-[#E5DEC9] p-6 sm:p-10 shadow-[0_18px_45px_-28px_rgba(17,17,17,0.12)]">
          <div className="text-center max-w-xl mx-auto mb-8 sm:mb-10 space-y-2">
            <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-[#8A6A34] font-semibold">
              Precision Sizing
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-normal text-[#111111]">
              Two Pure Bottle Formats: 60ml &amp; 100ml
            </h2>
            <p className="text-xs sm:text-sm text-[#5F584F] leading-[1.75]">
              Every fragrance at {site.storeName} is bottled exclusively in sealed 60ml and 100ml glass flacons—no confusing mini tiers or repackaged decants.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-7">
            {BOTTLE_EDITIONS.map((edition, idx) => (
              <motion.div
                key={edition.sizeLabel}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45, delay: idx * 0.08 }}
                whileHover={{ y: -4 }}
                className="relative flex flex-col sm:flex-row items-center sm:items-start gap-5 rounded-2xl border border-[#EAE4D8] bg-[#FAF9F6] hover:border-[#C6A46A] p-5 sm:p-7 transition-all duration-300"
              >
                <div className="shrink-0 w-24 h-28 rounded-2xl bg-white border border-[#E8E3DA] flex items-center justify-center shadow-sm">
                  <PerfumeBottleVector className={edition.scaleClass} />
                </div>

                <div className="flex-1 space-y-2.5 text-center sm:text-left">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#111111] text-white font-label text-[10px] font-semibold tracking-[0.16em] uppercase">
                      {edition.sizeLabel}
                    </span>
                    <span className="font-label text-[10px] uppercase tracking-[0.16em] text-[#8A6A34] font-semibold">
                      {edition.approxSprays}
                    </span>
                  </div>

                  <h3 className="font-display text-xl sm:text-2xl text-[#111111]">
                    {edition.title}
                  </h3>
                  <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#7A7266]">
                    {edition.subtitle}
                  </p>
                  <p className="text-[13px] sm:text-sm text-[#5F584F] leading-[1.75] tracking-[0.01em]">
                    {edition.desc}
                  </p>

                  <div className="pt-1">
                    <Link
                      href={edition.href}
                      className="group inline-flex items-center gap-1 font-label text-[11px] uppercase tracking-[0.16em] text-[#111111] hover:text-[#8A6A34] font-semibold transition-colors"
                    >
                      Shop {edition.sizeLabel}
                      <ChevronRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </Link>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. AUTHORIZED PARTNER BRANDS STRIP */}
      {brands.length > 0 && (
        <section className="border-y border-[#E8E3DA] bg-white py-12 sm:py-16">
          <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
              <div className="space-y-1">
                <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-[#8A6A34] font-semibold">
                  Authorized Collections
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-normal text-[#111111]">
                  Signature Partner Houses
                </h2>
              </div>
              <Link
                href="/brands"
                className="group inline-flex items-center gap-1 font-label text-[11px] uppercase tracking-[0.16em] text-[#111111] hover:text-[#8A6A34] transition-colors"
              >
                View All Brands
                <ChevronRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            </div>

            <div className={partnerGridClass}>
              {brands.slice(0, 4).map((b) => (
                <Link
                  key={b._id}
                  href={`/brands/${b.slug}`}
                  className="group p-6 rounded-2xl bg-[#FAF9F6] border border-[#E8E3DA] hover:border-[#C6A46A] transition-all duration-300 hover:-translate-y-1 flex flex-col justify-between gap-3 shadow-sm hover:shadow-md"
                >
                  <div className="space-y-1.5">
                    <p className="font-display text-xl sm:text-2xl text-[#111111] group-hover:text-[#8A6A34] transition-colors">
                      {b.name}
                    </p>
                    {b.countryOfOrigin && (
                      <p className="font-label text-[10px] uppercase tracking-[0.16em] text-[#777777]">
                        {b.countryOfOrigin}
                      </p>
                    )}
                    {b.description && (
                      <p className="text-xs text-[#5F584F] leading-relaxed line-clamp-2 pt-1">
                        {b.description}
                      </p>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 font-label text-[10px] uppercase tracking-[0.16em] text-[#8A6A34] font-semibold pt-1">
                    Shop Brand
                    <ChevronRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 5. CLIENT CARE & STUDIO DETAILS */}
      <section className="max-w-5xl mx-auto px-5 sm:px-6 lg:px-8 py-14 sm:py-18">
        <div className="bg-white border border-[#E8E3DA] rounded-3xl p-6 sm:p-10 grid grid-cols-1 md:grid-cols-12 gap-7 sm:gap-10 items-center shadow-[0_14px_38px_-24px_rgba(17,17,17,0.14)]">
          <div className="md:col-span-7 space-y-3.5">
            <p className="font-label text-[10px] uppercase tracking-[0.22em] text-[#8A6A34] font-semibold">
              Client Concierge
            </p>
            <h2 className="font-display text-2xl sm:text-3xl text-[#111111]">
              {site.storeSubtitle || 'Fragrance Studio & Support'}
            </h2>
            <p className="text-[13px] sm:text-sm text-[#5F584F] leading-[1.75] tracking-[0.01em]">
              Need help choosing your next 60ml travel flacon or 100ml Extrait de Parfum, or checking an existing order? Reach out to our studio directly.
            </p>
            <div className="pt-2 space-y-2 text-xs sm:text-[13px] text-[#4A443B]">
              {site.storeAddress && (
                <p className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[#9E7E49] shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{site.storeAddress}</span>
                </p>
              )}
              {site.supportPhone && (
                <p className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-[#9E7E49] shrink-0" />
                  <span>{site.supportPhone}</span>
                </p>
              )}
              {site.supportEmail && (
                <p className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-[#9E7E49] shrink-0" />
                  <span>{site.supportEmail}</span>
                </p>
              )}
            </div>
          </div>

          <div className="md:col-span-5 flex flex-col gap-3">
            <Link
              href="/contact"
              className="w-full px-5 py-3.5 rounded-none bg-[#111111] text-white font-label text-[11px] font-semibold uppercase tracking-[0.18em] text-center hover:bg-[#C6A46A] hover:text-[#111111] transition-colors"
            >
              Contact Client Care
            </Link>
            <Link
              href="/track-order"
              className="w-full px-5 py-3.5 rounded-none bg-[#FAF9F6] border border-[#E8E3DA] text-[#111111] font-label text-[11px] font-semibold uppercase tracking-[0.18em] text-center hover:border-[#C6A46A] transition-colors"
            >
              Track Your Order
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
