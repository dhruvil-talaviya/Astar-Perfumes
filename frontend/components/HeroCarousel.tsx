'use client';

import React, { useEffect, useRef, useState } from 'react';
import { preload } from 'react-dom';
import Link from 'next/link';
import { getImageProps } from 'next/image';
import { getHdImageUrl } from '@/lib/imageUrl';
import { AnimatePresence, motion } from 'motion/react';
import type { HeroSlide } from '@/lib/heroSlides';

const AUTO_ADVANCE_MS = 5500;
const HERO_INDEX_STORAGE_KEY = 'astar_hero_active_idx';
const LUXURY_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

function isDarkTextColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (full.length !== 6) return false;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum < 0.52;
}

interface HeroCarouselProps {
  slides: HeroSlide[];
}

export function HeroCarousel({ slides }: HeroCarouselProps) {
  const safeSlides = slides.slice(0, 5);
  const [activeIndex, setActiveIndex] = useState(0);
  const [hydrated, setHydrated] = useState(false);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const count = safeSlides.length;
  const currentIndex = count > 0 ? activeIndex % count : 0;
  const activeSlide = safeSlides[currentIndex];

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(HERO_INDEX_STORAGE_KEY);
      if (saved !== null) {
        const parsed = Number(saved);
        if (Number.isInteger(parsed) && parsed >= 0 && parsed < count) {
          setActiveIndex(parsed);
        }
      }
    } catch {
      // ignore storage access issues
    }
    const raf = window.requestAnimationFrame(() => setHydrated(true));
    return () => window.cancelAnimationFrame(raf);
  }, [count]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.sessionStorage.setItem(HERO_INDEX_STORAGE_KEY, String(currentIndex));
    } catch {
      // ignore storage access issues
    }
  }, [currentIndex, hydrated]);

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

  const textColor = activeSlide.textColor || '#FFFFFF';
  const accentColor = activeSlide.accentColor || '#C6A46A';
  const buttonBgColor = activeSlide.buttonBgColor || '#C6A46A';
  const buttonTextColor = activeSlide.buttonTextColor || '#111111';
  const useLightScrim = isDarkTextColor(textColor);

  return (
    <section
      id="hero-banner"
      aria-label="Featured Fragrance Highlights"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      className="relative w-full h-[76svh] min-h-[480px] max-h-[680px] sm:h-[100svh] sm:min-h-[640px] sm:max-h-none flex items-end overflow-hidden border-0 bg-[#ECE5D8]"
    >
      {/* Priority Slide 0 loads immediately with optimized AVIF/WebP srcset; subsequent slides hydrate in background */}
      {safeSlides.map((slide, idx) => {
        const isActive = idx === currentIndex;
        const shouldMount = idx === 0 || isActive || hydrated;
        if (!shouldMount) return null;

        const isContain = slide.imageFit === 'contain';
        const desktopSrc = getHdImageUrl(slide.desktopImage);
        const mobileSrc = getHdImageUrl(slide.mobileImage || slide.desktopImage);
        const desktopCanOptimize =
          desktopSrc.startsWith('/') ||
          desktopSrc.startsWith('https://res.cloudinary.com') ||
          desktopSrc.startsWith('https://images.unsplash.com');
        const mobileCanOptimize =
          mobileSrc.startsWith('/') ||
          mobileSrc.startsWith('https://res.cloudinary.com') ||
          mobileSrc.startsWith('https://images.unsplash.com');

        const {
          props: { src: desktopOptSrc, srcSet: desktopSrcSet }
        } = getImageProps({
          src: desktopSrc,
          alt: slide.title,
          width: 3840,
          height: 2160,
          sizes: '100vw',
          quality: 92,
          unoptimized: !desktopCanOptimize
        });
        const { props: mobileImgProps } = getImageProps({
          src: mobileSrc,
          alt: slide.title,
          width: 2160,
          height: 2880,
          sizes: '100vw',
          quality: 92,
          unoptimized: !mobileCanOptimize
        });

        if (idx === 0) {
          preload(desktopOptSrc || desktopSrc, {
            as: 'image',
            fetchPriority: 'high',
            media: '(min-width: 640px)',
            ...(desktopSrcSet ? { imageSrcSet: desktopSrcSet, imageSizes: '100vw' } : {})
          });
          preload(mobileImgProps.src || mobileSrc, {
            as: 'image',
            fetchPriority: 'high',
            media: '(max-width: 639px)',
            ...(mobileImgProps.srcSet ? { imageSrcSet: mobileImgProps.srcSet, imageSizes: '100vw' } : {})
          });
        }

        const isPrioritySlide = idx === 0 || isActive;

        return (
          <motion.div
            key={`photo-${slide.id}-${idx}`}
            initial={false}
            animate={{
              opacity: isActive ? 1 : 0,
              scale: isActive ? 1 : 1.035
            }}
            transition={
              hydrated
                ? {
                  opacity: { duration: 1.2, ease: LUXURY_EASE },
                  scale: { duration: isActive ? 6.2 : 1.2, ease: LUXURY_EASE }
                }
                : { duration: 0 }
            }
            style={{ zIndex: isActive ? 1 : 0, willChange: 'opacity, transform' }}
            aria-hidden={!isActive}
            className="pointer-events-none absolute inset-0"
          >
            <picture className="block w-full h-full">
              <source media="(min-width: 640px)" srcSet={desktopSrcSet || desktopSrc} />
              <img
                {...mobileImgProps}
                alt={slide.title}
                loading={isPrioritySlide || hydrated ? 'eager' : 'lazy'}
                decoding={idx === 0 ? 'sync' : 'async'}
                fetchPriority={idx === 0 ? 'high' : isActive ? 'high' : 'low'}
                className={`w-full h-full object-cover object-center ${isContain ? 'sm:object-contain' : ''
                  }`}
              />
            </picture>
          </motion.div>
        );
      })}

      {/* Localized Corner Scrim: keeps copy razor-sharp while leaving all perfume bottles crystal clear */}
      <div
        className={`pointer-events-none sm:hidden absolute inset-x-0 bottom-0 z-[2] h-64 transition-colors duration-500 ${useLightScrim
            ? 'bg-gradient-to-t from-[#F7F5F0]/90 via-[#F7F5F0]/58 to-transparent'
            : 'bg-gradient-to-t from-[#0E0D0B]/86 via-[#0E0D0B]/48 to-transparent'
          }`}
      />
      <div
        className="pointer-events-none hidden sm:block absolute inset-0 z-[2] transition-opacity duration-500"
        style={{
          background: useLightScrim
            ? 'radial-gradient(ellipse 52% 68% at 10% 100%, rgba(247,245,240,0.88) 0%, rgba(247,245,240,0.52) 48%, rgba(247,245,240,0) 82%)'
            : 'radial-gradient(ellipse 52% 68% at 10% 100%, rgba(14,13,11,0.82) 0%, rgba(14,13,11,0.46) 48%, rgba(14,13,11,0) 82%)'
        }}
      />
      <div className="pointer-events-none hidden sm:block absolute inset-x-0 bottom-0 z-[2] h-14 bg-gradient-to-t from-black/30 to-transparent" />

      {/* Elegant Animated Copy + Compact Square Button Inside Banner */}
      <div className="relative z-10 w-full px-4 sm:px-8 lg:px-12 pb-12 sm:pb-14">
        <div className="max-w-xl">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`copy-${activeSlide.id}-${currentIndex}`}
              initial={hydrated ? { opacity: 0, y: 14 } : false}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={hydrated ? { duration: 0.55, ease: LUXURY_EASE } : { duration: 0 }}
              className="space-y-2 sm:space-y-2.5"
            >
              <div className="inline-flex items-center gap-2.5">
                <span className="h-[1.5px] w-6 sm:w-8" style={{ backgroundColor: accentColor }} />
                <span
                  className={`font-label text-[9px] sm:text-[11px] uppercase tracking-[0.26em] font-semibold ${useLightScrim ? '' : 'drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]'
                    }`}
                  style={{ color: textColor, opacity: useLightScrim ? 0.88 : 0.96 }}
                >
                  {activeSlide.eyebrow}
                </span>
              </div>

              <h1
                className={`font-display text-2xl min-[400px]:text-3xl sm:text-5xl lg:text-6xl font-normal leading-[1.08] ${useLightScrim ? '' : 'drop-shadow-[0_4px_22px_rgba(0,0,0,0.55)]'
                  }`}
                style={{ color: textColor }}
              >
                {activeSlide.title}
              </h1>

              <p
                className={`text-[11px] sm:text-sm max-w-md leading-relaxed ${useLightScrim ? 'font-medium' : 'drop-shadow-[0_2px_10px_rgba(0,0,0,0.55)]'
                  }`}
                style={{ color: textColor, opacity: useLightScrim ? 0.88 : 0.94 }}
              >
                {activeSlide.subtitle}
              </p>

              <div className="pt-1 sm:pt-2">
                <Link
                  href={activeSlide.ctaHref}
                  style={{ backgroundColor: buttonBgColor, color: buttonTextColor }}
                  className="group relative overflow-hidden inline-flex w-fit items-center justify-center px-3.5 py-2 sm:px-5 sm:py-2.5 rounded-none font-label text-[9px] sm:text-[11px] font-semibold uppercase tracking-[0.16em] sm:tracking-[0.18em] hover:brightness-110 transition-all duration-300 shadow-[0_12px_28px_-10px_rgba(0,0,0,0.5)]"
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
                className={`relative h-[3px] rounded-none overflow-hidden transition-all duration-300 cursor-pointer ${isActive
                    ? useLightScrim ? 'w-10 sm:w-12 bg-[#111111]/25' : 'w-10 sm:w-12 bg-white/35'
                    : useLightScrim ? 'w-4 sm:w-5 bg-[#111111]/35 hover:bg-[#111111]/70' : 'w-4 sm:w-5 bg-white/45 hover:bg-white/80'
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
