'use client';

import React, { useEffect, useState } from 'react';
import Script from 'next/script';

export function AnalyticsConsent() {
  const [consent, setConsent] = useState<'pending' | 'accepted' | 'declined'>('accepted');
  const [bannerVisible, setBannerVisible] = useState(false);

  const pixelId = process.env.NEXT_PUBLIC_META_PIXEL_ID;

  useEffect(() => {
    const saved = localStorage.getItem('astar_analytics_consent');
    if (saved === 'accepted' || saved === 'declined') {
      setConsent(saved);
      setBannerVisible(false);
    } else {
      setConsent('pending');
      setBannerVisible(true);
    }
  }, []);

  const choose = (choice: 'accepted' | 'declined') => {
    localStorage.setItem('astar_analytics_consent', choice);
    setConsent(choice);
    setBannerVisible(false);
  };

  return (
    <>
      {consent === 'accepted' && pixelId && (
        <Script id="meta-pixel-init" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixelId}');fbq('track','PageView');`}
        </Script>
      )}

      {bannerVisible && (
        <div className="fixed bottom-4 left-4 right-4 sm:right-auto z-50 sm:max-w-md bg-[#111111] text-[#F8F6F1] border border-[#C6A46A]/60 rounded-2xl p-4 sm:p-5 shadow-2xl">
          <p className="text-xs leading-relaxed text-[#E8E3DA] mb-3.5">
            We use cookies to keep your shopping bag saved and improve your experience on ASTAR PERFUME.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => choose('accepted')}
              className="px-4 py-1.5 rounded-full bg-[#C6A46A] text-[#111111] text-xs font-semibold hover:bg-[#D5B57D] transition-colors cursor-pointer"
            >
              Accept Cookies
            </button>
            <button
              type="button"
              onClick={() => choose('declined')}
              className="px-4 py-1.5 rounded-full border border-[#555] text-xs text-[#E8E3DA] hover:border-[#888] transition-colors cursor-pointer"
            >
              Essential Only
            </button>
          </div>
        </div>
      )}
    </>
  );
}
