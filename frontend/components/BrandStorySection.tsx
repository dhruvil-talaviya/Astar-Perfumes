'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import type { WebsiteSettings } from '@/lib/websiteSettings';
import { AmbientMistCanvas } from '@/components/ui/AmbientMistCanvas';
import { getHdImageUrl } from '@/lib/imageUrl';

interface BrandStorySectionProps {
  site: WebsiteSettings;
}

/**
 * Luxury dark Brand Story showcase with an optional looping MP4/WebM background video
 * and a live GPU-light golden fragrance-mist canvas animation as built-in motion backdrop.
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
      className="relative overflow-hidden bg-[#111111] text-white py-11 sm:py-22"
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

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-7 sm:gap-12 items-center">
        <div className="lg:col-span-5">
          <div className="relative aspect-[3/4] sm:aspect-[4/5] max-w-xs sm:max-w-none mx-auto rounded-2xl sm:rounded-3xl overflow-hidden bg-[#171411] border border-[#C6A46A]/35 shadow-[0_30px_70px_-20px_rgba(198,164,106,0.28)]">
            <motion.img
              src={storyImage}
              alt={`${site.storeName} Brand Story`}
              width={1080}
              height={1440}
              loading="lazy"
              decoding="async"
              initial={{ scale: 1.04 }}
              animate={{ scale: [1.04, 1.09, 1.04] }}
              transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
              className="w-full h-full object-cover"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#111111]/65 via-transparent to-[#111111]/20"
            />
          </div>
        </div>

        <div className="lg:col-span-7 space-y-3.5 sm:space-y-6 text-center lg:text-left">
          <p className="font-brand text-[10px] sm:text-xs uppercase tracking-[0.24em] sm:tracking-[0.3em] text-[#C6A46A]">
            {site.brandStoryEyebrow}
          </p>
          <h2 className="font-display text-2xl sm:text-5xl font-normal leading-tight">
            {site.brandStoryTitle}
          </h2>
          <p className="text-[#D8D2C8] text-xs sm:text-base leading-relaxed max-w-2xl mx-auto lg:mx-0">
            {site.brandStoryBody1}
          </p>
          <p className="text-[#B1AA9E] text-xs sm:text-sm leading-relaxed max-w-2xl mx-auto lg:mx-0">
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
  );
}
