'use client';

import React, { useRef } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';

interface Story3DBottleStageProps {
  imageUrl: string;
  alt: string;
  theme?: 'dark' | 'light';
  badgeEyebrow?: string;
  badgeTitle?: string;
  sizePill?: string;
  className?: string;
  priority?: boolean;
}

export default function Story3DBottleStage({
  imageUrl,
  alt,
  theme = 'dark',
  badgeEyebrow = 'Factory Sealed Authentic',
  badgeTitle = '60ml & 100ml Editions',
  sizePill = '60 ML  •  100 ML',
  className = '',
  priority = false,
}: Story3DBottleStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);

  const springConfig = { stiffness: 140, damping: 18, mass: 0.6 };
  const smoothX = useSpring(pointerX, springConfig);
  const smoothY = useSpring(pointerY, springConfig);

  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-10, 10]);
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [10, -10]);
  const glowX = useTransform(smoothX, [-0.5, 0.5], ['25%', '75%']);
  const glowY = useTransform(smoothY, [-0.5, 0.5], ['25%', '75%']);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el || e.pointerType === 'touch') return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    pointerX.set(Math.max(-0.5, Math.min(0.5, nx)));
    pointerY.set(Math.max(-0.5, Math.min(0.5, ny)));
  };

  const handlePointerLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  const isDark = theme === 'dark';

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative select-none ${className}`}
      style={{ perspective: '1200px' }}
    >
      <motion.div
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
        animate={{ y: [0, -6, 0] }}
        transition={{
          y: {
            duration: 5.5,
            repeat: Infinity,
            ease: 'easeInOut',
          },
        }}
        className="relative w-full"
      >
        {/* Depth Layer 0: Soft 3D Ambient Halo */}
        <div
          aria-hidden="true"
          style={{ transform: 'translateZ(-28px) scale(0.95)' }}
          className={`pointer-events-none absolute -inset-4 rounded-3xl blur-2xl transition-opacity duration-500 ${
            isDark
              ? 'bg-[radial-gradient(circle_at_50%_45%,rgba(198,164,106,0.24),rgba(138,106,52,0.08)_55%,transparent_80%)]'
              : 'bg-[radial-gradient(circle_at_50%_45%,rgba(198,164,106,0.22),rgba(232,226,216,0.45)_60%,transparent_85%)]'
          }`}
        />

        {/* Depth Layer 1: Precision Geometric Vector Frame */}
        <div
          aria-hidden="true"
          style={{ transform: 'translateZ(12px)' }}
          className="pointer-events-none absolute inset-0 z-20"
        >
          <svg
            viewBox="0 0 400 480"
            fill="none"
            className="h-full w-full overflow-visible"
            preserveAspectRatio="none"
          >
            {/* Outer Orbital Hairline */}
            <ellipse
              cx="200"
              cy="240"
              rx="168"
              ry="205"
              stroke={isDark ? 'rgba(198,164,106,0.26)' : 'rgba(138,106,52,0.22)'}
              strokeWidth="0.9"
              strokeDasharray="4 6"
            />
            {/* Inner Rotated Gold Ring */}
            <ellipse
              cx="200"
              cy="240"
              rx="145"
              ry="180"
              transform="rotate(-8 200 240)"
              stroke={isDark ? 'rgba(246,243,238,0.14)' : 'rgba(17,17,17,0.09)'}
              strokeWidth="0.75"
            />
            {/* Corner Technical Vector Brackets */}
            <path
              d="M16 42 V16 H42 M358 16 H384 V42 M16 438 V464 H42 M358 464 H384 V438"
              stroke={isDark ? 'rgba(198,164,106,0.65)' : 'rgba(138,106,52,0.55)'}
              strokeWidth="1.35"
              strokeLinecap="square"
            />
            {/* Diamond Axis Nodes */}
            <path d="M200 28 L204 34 L200 40 L196 34 Z" fill="#C6A46A" fillOpacity="0.8" />
            <path d="M200 440 L204 446 L200 452 L196 446 Z" fill="#C6A46A" fillOpacity="0.8" />
          </svg>
        </div>

        {/* Depth Layer 2: Main 3D Stage Card & Product Photography */}
        <div
          style={{ transform: 'translateZ(24px)' }}
          className={`relative overflow-hidden rounded-2xl border shadow-2xl ${
            isDark
              ? 'border-[#C6A46A]/25 bg-gradient-to-b from-[#1D1B18] via-[#151310] to-[#0E0D0B] shadow-black/60'
              : 'border-[#E2DACD] bg-gradient-to-b from-[#FFFFFF] via-[#FBF9F5] to-[#F1ECE2] shadow-[0_24px_55px_-22px_rgba(17,17,17,0.18)]'
          }`}
        >
          <div className="relative aspect-[4/5] w-full overflow-hidden">
            <img
              src={imageUrl}
              alt={alt}
              loading={priority ? 'eager' : 'lazy'}
              className="h-full w-full object-cover object-center transition-transform duration-700 ease-out hover:scale-[1.03]"
            />

            {/* Specular Light Reflection Layer */}
            <motion.div
              aria-hidden="true"
              style={{
                background: isDark
                  ? 'radial-gradient(circle at var(--gx) var(--gy), rgba(255,245,220,0.16), transparent 58%)'
                  : 'radial-gradient(circle at var(--gx) var(--gy), rgba(255,255,255,0.34), transparent 58%)',
                ['--gx' as string]: glowX,
                ['--gy' as string]: glowY,
              }}
              className="pointer-events-none absolute inset-0"
            />

            {/* Subtle Bottom Readability Gradient */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t ${
                isDark
                  ? 'from-black/75 via-black/25 to-transparent'
                  : 'from-[#111111]/60 via-[#111111]/15 to-transparent'
              }`}
            />
          </div>
        </div>

        {/* Depth Layer 3: Floating Top-Right Size Pill */}
        <div
          style={{ transform: 'translateZ(42px)' }}
          className={`pointer-events-none absolute right-3 top-3 sm:right-5 sm:top-5 z-30 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 backdrop-blur-md shadow-lg ${
            isDark
              ? 'border-[#C6A46A]/40 bg-[#12110E]/85 text-[#F6F3EE]'
              : 'border-[#C6A46A]/45 bg-[#FFFFFF]/90 text-[#111111]'
          }`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#C6A46A]" />
          <span className="text-[9px] sm:text-[10px] font-semibold tracking-[0.18em] uppercase whitespace-nowrap">
            {sizePill}
          </span>
        </div>

        {/* Depth Layer 4: Floating Bottom-Left Authenticity Plaque */}
        <div
          style={{ transform: 'translateZ(48px)' }}
          className={`pointer-events-none absolute bottom-3 left-3 right-3 sm:right-auto sm:bottom-5 sm:left-5 z-30 rounded-xl border px-3.5 py-2.5 backdrop-blur-md shadow-xl ${
            isDark
              ? 'border-[#C6A46A]/35 bg-[#11100E]/85 text-[#F6F3EE]'
              : 'border-[#E6DFD3] bg-[#FFFFFF]/92 text-[#111111]'
          }`}
        >
          <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-[#C6A46A]">
            {badgeEyebrow}
          </p>
          <p className="mt-0.5 text-xs sm:text-sm font-serif tracking-wide">
            {badgeTitle}
          </p>
        </div>
      </motion.div>
    </div>
  );
}
