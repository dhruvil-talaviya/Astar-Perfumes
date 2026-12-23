'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ArrowUp } from 'lucide-react';
import { useStore } from '@/context/StoreContext';

export function WhatsAppFloating() {
  const pathname = usePathname();
  const { websiteSettings } = useStore();
  const [showTop, setShowTop] = useState(false);
  const cleanNumber = (
    websiteSettings.whatsappNumber ||
    process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ||
    '919999999999'
  ).replace(/\D/g, '');
  const text = encodeURIComponent(
    websiteSettings.whatsappDefaultMessage ||
      'Hello ASTAR PERFUME! I would like fragrance recommendations or order support.'
  );

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 450);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (pathname?.startsWith('/checkout')) {
    return null;
  }

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-center gap-2.5">
      {showTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Scroll to top"
          className="w-10 h-10 rounded-full bg-[#171717]/90 text-[#FAF9F6] border border-[#C5A46D]/60 shadow-lg flex items-center justify-center hover:bg-[#171717] transition-all cursor-pointer"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      )}

      <a
        href={`https://wa.me/${cleanNumber}?text=${text}`}
        target="_blank"
        rel="noreferrer"
        aria-label="Chat on WhatsApp"
        title="Chat on WhatsApp"
        className="w-14 h-14 rounded-full bg-[#25D366] text-white border-2 border-white shadow-2xl flex items-center justify-center hover:scale-110 transition-transform"
      >
        <svg viewBox="0 0 32 32" className="w-7 h-7 fill-current" aria-hidden="true">
          <path d="M16.004 3.2c-7.058 0-12.8 5.742-12.8 12.8 0 2.256.588 4.46 1.708 6.404L3.1 28.8l6.556-1.72a12.74 12.74 0 0 0 6.348 1.688h.006c7.058 0 12.8-5.742 12.8-12.8s-5.748-12.768-12.806-12.768Zm7.454 18.08c-.314.888-1.824 1.696-2.518 1.802-.648.1-1.468.14-2.37-.146-.548-.174-1.252-.406-2.154-.796-3.792-1.638-6.268-5.464-6.458-5.716-.188-.252-1.544-2.056-1.544-3.922 0-1.866.976-2.782 1.322-3.162.346-.378.756-.474 1.008-.474.252 0 .504.002.724.012.232.01.544-.088.85.648.314.756 1.072 2.618 1.166 2.808.094.188.156.41.03.662-.126.252-.188.41-.378.63-.188.22-.398.49-.568.658-.188.188-.384.394-.164.772.22.378.976 1.61 2.096 2.608 1.44 1.284 2.654 1.682 3.032 1.872.378.188.598.158.818-.094.22-.252.944-1.102 1.196-1.48.252-.378.504-.314.85-.188.346.126 2.202 1.038 2.58 1.228.378.188.63.284.724.44.094.158.094.914-.22 1.802Z" />
        </svg>
      </a>
    </div>
  );
}
