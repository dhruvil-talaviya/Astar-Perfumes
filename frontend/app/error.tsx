'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { RefreshCw, Home } from 'lucide-react';

export default function GlobalError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Storefront error boundary:', error);
  }, [error]);

  return (
    <div className="min-h-[65vh] bg-[#F8F6F1] flex items-center justify-center px-4 py-16">
      <div className="max-w-md w-full bg-white border border-[#E8E3DA] rounded-2xl p-8 text-center shadow-sm">
        <p className="font-label text-[10px] uppercase tracking-[0.22em] text-[#8A6A34] font-semibold mb-2">
          ASTAR PERFUME
        </p>
        <h1 className="font-display text-xl sm:text-3xl text-[#111111] mb-2 sm:mb-3">Something went wrong</h1>
        <p className="text-xs sm:text-sm text-[#555555] leading-relaxed mb-5 sm:mb-6">
          We hit a brief hiccup while loading this page. Your bag and account remain safe — please try again.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 sm:px-6 sm:py-3 rounded-full bg-[#111111] text-white font-label text-[10px] sm:text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#8A6A34] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Try Again
          </button>
          <Link
            href="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full border border-[#E8E3DA] bg-white text-[#111111] font-label text-xs font-semibold uppercase tracking-[0.16em] hover:border-[#111111]"
          >
            <Home className="w-3.5 h-3.5" /> Return Home
          </Link>
        </div>
      </div>
    </div>
  );
}
