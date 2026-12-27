'use client';

import React, { useEffect, useRef } from 'react';

interface AmbientMistCanvasProps {
  particleCount?: number;
  withAura?: boolean;
}

/**
 * Lightweight golden fragrance-mist canvas animation respecting prefers-reduced-motion.
 */
export function AmbientMistCanvas({ particleCount = 30, withAura = true }: AmbientMistCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });

    const particles = Array.from({ length: particleCount }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1.2 + (i % 4) * 0.85,
      vx: (Math.random() - 0.5) * 0.2,
      vy: -0.14 - Math.random() * 0.32,
      alpha: 0.14 + Math.random() * 0.3,
      pulseSpeed: 0.008 + Math.random() * 0.014,
      phase: Math.random() * Math.PI * 2
    }));

    let tick = 0;
    const render = () => {
      tick += 1;
      ctx.clearRect(0, 0, width, height);

      if (withAura) {
        const waveX = width * (0.28 + Math.sin(tick * 0.0035) * 0.1);
        const waveY = height * (0.5 + Math.cos(tick * 0.004) * 0.12);
        const aura = ctx.createRadialGradient(waveX, waveY, 10, waveX, waveY, Math.max(width, height) * 0.55);
        aura.addColorStop(0, 'rgba(198, 164, 106, 0.14)');
        aura.addColorStop(0.55, 'rgba(158, 126, 73, 0.05)');
        aura.addColorStop(1, 'rgba(17, 17, 17, 0)');
        ctx.fillStyle = aura;
        ctx.fillRect(0, 0, width, height);
      }

      for (const p of particles) {
        p.x += p.vx + Math.sin(tick * 0.01 + p.phase) * 0.13;
        p.y += p.vy;
        if (p.y < -12) {
          p.y = height + 12;
          p.x = Math.random() * width;
        }
        if (p.x < -12) p.x = width + 12;
        if (p.x > width + 12) p.x = -12;

        const a = Math.max(0.04, p.alpha + Math.sin(tick * p.pulseSpeed + p.phase) * 0.1);
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4.5);
        grad.addColorStop(0, `rgba(229, 197, 133, ${a.toFixed(3)})`);
        grad.addColorStop(0.45, `rgba(198, 164, 106, ${(a * 0.45).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(198, 164, 106, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.removeEventListener('resize', resize);
      window.cancelAnimationFrame(rafId);
    };
  }, [particleCount, withAura]);

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 w-full h-full" />;
}
