'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { getImageProps } from 'next/image';
import { AnimatePresence, motion } from 'motion/react';
import type { HeroSlide } from '@/lib/heroSlides';

const AUTO_ADVANCE_MS = 5500;

interface HeroCarouselProps {
  slides: HeroSlide[];
}

export function HeroCarousel({ slides }: HeroCarouselProps) {
  const safeSlides = slides.slice(0, 4);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const count = safeSlides.length;
  const currentIndex = count > 0 ? activeIndex % count : 0;
  const activeSlide = safeSlides[currentIndex];

  useEffect(() => {
    if (count <= 1 || paused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count);
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(timer);
  }, [count, paused]);

  const onTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
    setPaused(true);
  };

  const onTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    const startX = touchStartX.current;
    const endX = e.changedTouches[0]?.clientX ?? null;
    touchStartX.current = null;
    setPaused(false);
    if (startX === null || endX === null || count <= 1) return;
    const delta = startX - endX;
    if (Math.abs(delta) > 45) {
      setActiveIndex((prev) => (delta > 0 ? (prev + 1) % count : (prev - 1 + count) % count));
    }
  };

  if (!activeSlide) return null;

  const isContain = activeSlide.imageFit === 'contain';
  const textColor = activeSlide.textColor || '#FFFFFF';
  const accentColor = activeSlide.accentColor || '#C6A46A';
  const buttonBgColor = activeSlide.buttonBgColor || '#C6A46A';
  const buttonTextColor = activeSlide.buttonTextColor || '#111111';

  const desktopSrc = activeSlide.desktopImage;
  const mobileSrc = activeSlide.mobileImage || activeSlide.desktopImage;
  const desktopCanOptimize = desktopSrc.startsWith('/') || desktopSrc.startsWith('https://res.cloudinary.com') || desktopSrc.startsWith('https://images.unsplash.com');
  const mobileCanOptimize = mobileSrc.startsWith('/') || mobileSrc.startsWith('https://res.cloudinary.com') || mobileSrc.startsWith('https://images.unsplash.com');

  const {
    props: { srcSet: desktopSrcSet }
  } = getImageProps({
    src: desktopSrc,
    alt: activeSlide.title,
    width: 1600,
    height: 900,
    sizes: '100vw',
    quality: 82,
    unoptimized: !desktopCanOptimize
  });
  const { props: mobileImgProps } = getImageProps({
    src: mobileSrc,
    alt: activeSlide.title,
    width: 824,
    height: 1098,
    sizes: '100vw',
    quality: 80,
    unoptimized: !mobileCanOptimize
  });

  return (
    <section
      id="hero-banner"
      aria-label="Featured Fragrance Highlights"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      className={`relative w-full aspect-[3/4] min-h-[500px] max-h-[700px] sm:aspect-auto sm:h-[100svh] sm:min-h-[640px] sm:max-h-none flex items-end overflow-hidden ${
        isContain ? 'bg-gradient-to-br from-[#231F1A] via-[#171411] to-[#2C251D]' : 'bg-[#ECE5D8]'
      }`}
    >
      {/* Animated Photo Stage — Art-Directed Mobile Portrait & Desktop Picture */}
      <AnimatePresence mode="sync" initial={false}>
        <motion.div
          key={`photo-${activeSlide.id}-${currentIndex}`}
          initial={currentIndex === 0 ? false : { opacity: 0, scale: 1.03 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{
            opacity: { duration: 0.65, ease: 'easeOut' },
            scale: { duration: 4.5, ease: 'easeOut' }
          }}
          className="absolute inset-0"
        >
          <picture className="block w-full h-full">
            <source media="(min-width: 640px)" srcSet={desktopSrcSet || desktopSrc} />
            <img
              {...mobileImgProps}
              alt={activeSlide.title}
              loading="eager"
              decoding="async"
              fetchPriority={currentIndex === 0 ? 'high' : 'auto'}
              className={`w-full h-full ${
                isContain ? 'object-contain object-center' : 'object-cover object-center'
              }`}
            />
          </picture>
        </motion.div>
      </AnimatePresence>

      {/* Luminous Top Scrim so fixed transparent black logo & nav remain clear on all slides */}
      <div className="pointer-events-none absolute top-0 left-0 right-0 h-28 sm:h-40 bg-gradient-to-b from-[#F8F6F1]/80 via-[#F8F6F1]/35 to-transparent" />

      {/* Subtle Bottom-Left Luxury Scrim for readable typography without masking the perfume bottle */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-60 sm:h-72 bg-gradient-to-t from-[#111111]/65 via-[#111111]/25 to-transparent" />
      <div className="pointer-events-none hidden sm:block absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-[#111111]/35 via-[#111111]/10 to-transparent" />

      {/* Elegant Animated Copy + Compact Square Button Inside Banner */}
      <div className="relative z-10 w-full px-4 sm:px-8 lg:px-12 pb-12 sm:pb-14">
        <div className="max-w-xl">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`copy-${activeSlide.id}-${currentIndex}`}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
              className="space-y-2 sm:space-y-2.5"
            >
              <div className="inline-flex items-center gap-2.5">
                <span className="h-[1px] w-6 sm:w-8" style={{ backgroundColor: accentColor }} />
                <span
                  className="font-label text-[9px] sm:text-[11px] uppercase tracking-[0.26em] font-medium drop-shadow-sm"
                  style={{ color: textColor, opacity: 0.92 }}
                >
                  {activeSlide.eyebrow}
                </span>
              </div>

              <h1
                className="font-display text-3xl min-[400px]:text-4xl sm:text-5xl lg:text-6xl font-normal leading-[1.06] drop-shadow-[0_4px_22px_rgba(0,0,0,0.45)]"
                style={{ color: textColor }}
              >
                {activeSlide.title}
              </h1>

              <p
                className="text-xs sm:text-sm max-w-md leading-relaxed drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]"
                style={{ color: textColor, opacity: 0.9 }}
              >
                {activeSlide.subtitle}
              </p>

              <div className="pt-1.5 sm:pt-2">
                <Link
                  href={activeSlide.ctaHref}
                  style={{ backgroundColor: buttonBgColor, color: buttonTextColor }}
                  className="group relative overflow-hidden inline-flex w-fit items-center justify-center px-4 py-2 sm:px-5 sm:py-2.5 rounded-none font-label text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.18em] hover:brightness-110 transition-all duration-300 shadow-[0_12px_28px_-10px_rgba(0,0,0,0.5)]"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/45 to-transparent"
                  />
                  <span className="relative whitespace-nowrap">{activeSlide.ctaLabel}</span>
                </Link>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Bottom Slide Progress Lines (Down Side, Centered Inside Hero) */}
      {count > 1 && (
        <div className="absolute bottom-3.5 sm:bottom-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
          {safeSlides.map((slide, idx) => {
            const isActive = idx === currentIndex;
            return (
              <button
                key={slide.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Show slide ${idx + 1}: ${slide.title}`}
                className={`relative h-[3px] rounded-none overflow-hidden transition-all duration-300 cursor-pointer ${
                  isActive ? 'w-10 sm:w-12 bg-white/35' : 'w-4 sm:w-5 bg-white/45 hover:bg-white/80'
                }`}
              >
                {isActive && (
                  <motion.span
                    key={`progress-${currentIndex}`}
                    initial={{ width: '0%' }}
                    animate={{ width: '100%' }}
                    transition={{ duration: AUTO_ADVANCE_MS / 1000, ease: 'linear' }}
                    style={{ backgroundColor: accentColor }}
                    className="absolute inset-y-0 left-0 rounded-none"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
