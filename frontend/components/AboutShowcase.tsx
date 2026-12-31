'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { ArrowRight, Award, ChevronRight, Layers, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import type { Brand } from '@/types';
import type { WebsiteSettings } from '@/lib/websiteSettings';
import { AmbientMistCanvas } from '@/components/ui/AmbientMistCanvas';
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
    desc: 'Every fragrance is sourced directly from authorized perfume brands and distributors—never decanted, diluted, or unsealed.'
  },
  {
    number: '02',
    icon: Layers,
    title: 'Clear Size Options',
    desc: 'Select from 30ml travel sprays up to full 100ml and 200ml collector bottles with transparent pricing and live inventory.'
  },
  {
    number: '03',
    icon: ShieldCheck,
    title: 'Safe Pan-India Delivery',
    desc: 'Each glass flacon is cushioned in multi-layer protective wrapping and dispatched with live courier tracking across India.'
  }
];

export function AboutShowcase({ site, brands }: AboutShowcaseProps) {
  const storyImage = getHdImageUrl(site.brandStoryImageUrl, '/brand/brand-story-bottle.jpg');
  const storyVideo = site.brandStoryVideoUrl?.trim() || '';

  return (
    <div className="bg-[#F8F6F1] text-[#111111]">
      {/* 1. LUXURY DARK EDITORIAL BANNER WITH ANIMATED MIST & OPTIONAL BACKGROUND VIDEO */}
      <section className="relative overflow-hidden bg-[#111111] text-white py-12 sm:py-20">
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

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="lg:col-span-7 space-y-4 sm:space-y-6 text-center lg:text-left"
          >
            <p className="font-label text-[10px] sm:text-xs uppercase tracking-[0.28em] text-[#C6A46A] font-semibold">
              {site.brandStoryEyebrow || 'The Art of Fragrance'}
            </p>
            <h1 className="font-display text-2xl sm:text-5xl lg:text-6xl font-normal leading-[1.08] text-white">
              About <span className="text-[#C6A46A]">{site.storeName}</span>
            </h1>
            <p className="text-xs sm:text-base text-[#E8E2D7] font-medium max-w-xl mx-auto lg:mx-0">
              {site.tagline}
            </p>

            <div className="space-y-3 text-xs sm:text-sm text-[#CFC9BF] leading-relaxed max-w-2xl mx-auto lg:mx-0 pt-1">
              <p>{site.aboutDescription1}</p>
              <p className="text-[#AFA89D]">{site.aboutDescription2}</p>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6 }}
            className="lg:col-span-5"
          >
            <div className="relative aspect-[3/4] sm:aspect-[4/5] max-w-xs sm:max-w-md mx-auto rounded-2xl sm:rounded-3xl overflow-hidden bg-[#171411] border border-[#C6A46A]/35 shadow-[0_30px_70px_-20px_rgba(198,164,106,0.28)]">
              <motion.img
                src={storyImage}
                alt={`${site.storeName} Showcase`}
                width={1080}
                height={1440}
                fetchPriority="high"
                decoding="async"
                animate={{ scale: [1.03, 1.08, 1.03] }}
                transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
                className="w-full h-full object-cover"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#111111]/60 via-transparent to-[#111111]/15"
              />
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. OUR CORE COMMITMENTS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-12">
          <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-[#8A6A34] font-semibold">
            Our Standard
          </p>
          <h2 className="font-display text-2xl sm:text-4xl font-normal mt-1.5 text-[#111111]">
            Authenticity From Bottle To Doorstep
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
          {PILLARS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45, delay: idx * 0.08 }}
                className="bg-white border border-[#E8E3DA] hover:border-[#C6A46A] rounded-2xl p-6 sm:p-7 space-y-3 transition-colors shadow-[0_12px_30px_-20px_rgba(17,17,17,0.12)]"
              >
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-[#F8F6F1] border border-[#E8E3DA] flex items-center justify-center">
                    <Icon className="w-4 h-4 text-[#9E7E49]" />
                  </div>
                  <span className="font-label text-[11px] tracking-[0.2em] text-[#C6A46A] font-semibold">
                    {item.number}
                  </span>
                </div>
                <h3 className="font-display text-xl sm:text-2xl text-[#111111]">{item.title}</h3>
                <p className="text-xs sm:text-sm text-[#5F584F] leading-relaxed">{item.desc}</p>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* 3. AUTHORIZED PARTNER BRANDS STRIP */}
      {brands.length > 0 && (
        <section className="border-y border-[#E8E3DA] bg-white py-10 sm:py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
              <div>
                <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-[#8A6A34] font-semibold">
                  Authorized Collections
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-normal mt-1">
                  Signature Partner Houses
                </h2>
              </div>
              <Link
                href="/brands"
                className="group inline-flex items-center gap-1 font-label text-[11px] uppercase tracking-[0.16em] text-[#111111] hover:text-[#8A6A34] transition-colors"
              >
                Explore All Houses
                <ChevronRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
              {brands.slice(0, 4).map((b) => (
                <Link
                  key={b._id}
                  href={`/brands/${b.slug}`}
                  className="group p-4 sm:p-5 rounded-2xl bg-[#FAF9F6] border border-[#E8E3DA] hover:border-[#C6A46A] transition-colors flex flex-col justify-between gap-2"
                >
                  <div>
                    <p className="font-display text-lg sm:text-xl text-[#111111] group-hover:text-[#9E7E49] transition-colors">
                      {b.name}
                    </p>
                    {b.countryOfOrigin && (
                      <p className="font-label text-[10px] uppercase tracking-[0.16em] text-[#777777] mt-1">
                        {b.countryOfOrigin}
                      </p>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 font-label text-[10px] uppercase tracking-[0.16em] text-[#8A6A34] font-semibold pt-1">
                    Shop Brand <ArrowRight className="w-3 h-3" />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 4. CLIENT CARE & STUDIO DETAILS */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="bg-white border border-[#E8E3DA] rounded-3xl p-6 sm:p-10 grid md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-7 space-y-2.5">
            <p className="font-label text-[10px] uppercase tracking-[0.22em] text-[#8A6A34] font-semibold">
              Client Concierge
            </p>
            <h2 className="font-display text-2xl sm:text-3xl text-[#111111]">
              {site.storeSubtitle || 'Fragrance Studio & Support'}
            </h2>
            <p className="text-xs sm:text-sm text-[#5F584F] leading-relaxed">
              Need help choosing your next Eau de Parfum, Oud, or gift set, or checking an existing order? Reach out to our team directly.
            </p>
            <div className="pt-2 space-y-1.5 text-xs text-[#4A443B]">
              {site.storeAddress && (
                <p className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 text-[#9E7E49] shrink-0 mt-0.5" />
                  <span>{site.storeAddress}</span>
                </p>
              )}
              {site.supportPhone && (
                <p className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-[#9E7E49] shrink-0" />
                  <span>{site.supportPhone}</span>
                </p>
              )}
              {site.supportEmail && (
                <p className="flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-[#9E7E49] shrink-0" />
                  <span>{site.supportEmail}</span>
                </p>
              )}
            </div>
          </div>

          <div className="md:col-span-5 flex flex-col gap-2.5">
            <Link
              href="/contact"
              className="w-full px-5 py-3 rounded-none bg-[#111111] text-white font-label text-[11px] font-semibold uppercase tracking-[0.18em] text-center hover:bg-[#C6A46A] hover:text-[#111111] transition-colors"
            >
              Contact Client Care
            </Link>
            <Link
              href="/track-order"
              className="w-full px-5 py-3 rounded-none bg-[#FAF9F6] border border-[#E8E3DA] text-[#111111] font-label text-[11px] font-semibold uppercase tracking-[0.18em] text-center hover:border-[#C6A46A] transition-colors"
            >
              Track Your Order
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
