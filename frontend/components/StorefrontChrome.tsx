'use client';

import React, { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { WhatsAppFloating } from '@/components/WhatsAppFloating';
import { CompareBar } from '@/components/CompareBar';
import { AnalyticsConsent } from '@/components/AnalyticsConsent';
import { AuthPromptModal } from '@/components/AuthPromptModal';

export function StorefrontChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdminPortal = pathname?.startsWith('/astar-portal');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, [pathname]);

  if (isAdminPortal) {
    return <main className="min-h-screen">{children}</main>;
  }

  return (
    <>
      <Header />
      <main className="flex-1">{children}</main>
      <Footer />
      <WhatsAppFloating />
      <CompareBar />
      <AnalyticsConsent />
      <AuthPromptModal />
    </>
  );
}
