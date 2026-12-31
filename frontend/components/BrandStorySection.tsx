'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { ChevronRight } from 'lucide-react';
import type { WebsiteSettings } from '@/lib/websiteSettings';
import { AmbientMistCanvas } from '@/components/ui/AmbientMistCanvas';
import Story3DBottleStage from '@/components/ui/Story3DBottleStage';
import { getHdImageUrl } from '@/lib/imageUrl';

interface BrandStorySectionProps {
  site: WebsiteSettings;
}

/**
 * Luxury dark Brand Story showcase featuring an interactive 3D perfume stage,
 * custom gold vector framing, optional looping video backdrop, and ambient fragrance mist.
 */
export function BrandStorySection({ site }: BrandStorySectionProps) {
  const storyImage = getHdImageUrl(site.brandStoryImageUrl, '/brand/brand-story-bottle.jpg');
  const storyVideo = site.brandStoryVideoUrl?.trim() || '';

  return (
    <motion.section
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.55 }}
      className="relative overflow-hidden bg-[#111111] text-white py-14 sm:py-22 lg:py-24"
    >
      {/* Optional Looping Background Video Template (MP4 / WebM URL configured in Admin Settings) */}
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

      {/* Animated Golden Fragrance Mist & Shimmer Background Layer */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_75%_25%,rgba(198,164,106,0.16),transparent_52%),linear-gradient(125deg,rgba(17,17,17,0.92)_0%,rgba(26,22,17,0.78)_55%,rgba(17,17,17,0.95)_100%)]"
      />
      <AmbientMistCanvas particleCount={34} withAura />

      <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
        <div className="lg:col-span-5 max-w-[300px] sm:max-w-sm lg:max-w-none w-full mx-auto">
          <Story3DBottleStage
            imageUrl={storyImage}
            alt={`${site.storeName} Brand Story`}
            theme="dark"
            sizePill="60 ML  •  100 ML"
            badgeEyebrow="100% Sealed Authentic"
            badgeTitle="Only 60ml & 100ml Editions"
          />
        </div>

        <div className="lg:col-span-7 space-y-5 sm:space-y-6 text-center lg:text-left">
          <div className="flex items-center justify-center lg:justify-start gap-3">
            <span aria-hidden="true" className="h-px w-6 bg-[#C6A46A]/65 hidden sm:inline-block" />
            <p className="font-brand text-[10px] sm:text-xs uppercase tracking-[0.26em] sm:tracking-[0.32em] text-[#C6A46A]">
              {site.brandStoryEyebrow}
            </p>
          </div>

          <h2 className="font-display text-2xl sm:text-4xl lg:text-5xl font-normal leading-[1.18] tracking-wide text-white">
            {site.brandStoryTitle}
          </h2>

          {/* Subtle Vector Hairline Divider */}
          <div aria-hidden="true" className="flex items-center justify-center lg:justify-start gap-2.5 py-0.5">
            <span className="h-px w-10 bg-gradient-to-r from-[#C6A46A] to-transparent" />
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
              <path d="M5 0L10 5L5 10L0 5L5 0Z" fill="#C6A46A" fillOpacity="0.85" />
            </svg>
            <span className="h-px w-10 bg-gradient-to-l from-[#C6A46A] to-transparent lg:hidden" />
          </div>

          <div className="space-y-4 max-w-2xl mx-auto lg:mx-0">
            <p className="text-[#E0DAD0] text-[13px] sm:text-base leading-[1.78] tracking-[0.012em]">
              {site.brandStoryBody1}
            </p>
            <p className="text-[#B8B1A5] text-xs sm:text-[15px] leading-[1.78] tracking-[0.012em]">
              {site.brandStoryBody2}
            </p>
          </div>

          {/* 60ml & 100ml Authenticity Spec Strip */}
          <div className="grid grid-cols-2 gap-3 max-w-md mx-auto lg:mx-0 pt-1">
            <div className="rounded-xl border border-[#C6A46A]/25 bg-white/[0.03] px-3.5 py-3 text-left">
              <p className="font-label text-[10px] uppercase tracking-[0.18em] text-[#C6A46A] font-semibold">
                60 ml Flacon
              </p>
              <p className="mt-1 text-[11px] sm:text-xs text-[#CEC8BE] leading-snug">
                Sleek everyday carry &amp; travel ready
              </p>
            </div>
            <div className="rounded-xl border border-[#C6A46A]/25 bg-white/[0.03] px-3.5 py-3 text-left">
              <p className="font-label text-[10px] uppercase tracking-[0.18em] text-[#C6A46A] font-semibold">
                100 ml Edition
              </p>
              <p className="mt-1 text-[11px] sm:text-xs text-[#CEC8BE] leading-snug">
                Full collector size for daily wear
              </p>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-center lg:justify-start gap-5">
            <Link
              href="/about"
              className="inline-flex w-fit items-center justify-center gap-2 px-6 py-3 rounded-none bg-white text-[#111111] font-label text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.2em] hover:bg-[#C6A46A] transition-colors whitespace-nowrap"
            >
              Our Story
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/shop"
              className="group inline-flex items-center gap-1 font-label text-[11px] uppercase tracking-[0.18em] text-[#D8D2C8] hover:text-[#C6A46A] transition-colors whitespace-nowrap"
            >
              View Collection
              <ChevronRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>
      </div>
    </motion.section>
  );
}
