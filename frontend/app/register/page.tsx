'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useStore } from '@/context/StoreContext';
import { CustomerAuthCard } from '@/components/CustomerAuthCard';

function RegisterPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, authLoading } = useStore();
  const [activeTab, setActiveTab] = useState<'register' | 'login'>('register');
  const redirectTarget = searchParams.get('redirect') || '/account';

  useEffect(() => {
    if (!authLoading && user) {
      router.replace(redirectTarget);
    }
  }, [authLoading, user, redirectTarget, router]);

  return (
    <div className="min-h-[calc(100dvh-4rem)] sm:min-h-[calc(100dvh-5rem)] flex items-center justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-[460px] bg-white border border-[#E8E3DA] rounded-[28px] p-6 sm:p-8 shadow-sm">
        <CustomerAuthCard
          idPrefix="register-page"
          activeTab={activeTab}
          onTabChange={setActiveTab}
          redirectTo={redirectTarget}
        />
        <div className="mt-4 text-center">
          <Link href="/shop" className="text-xs text-[#777777] hover:text-[#111111] underline">
            Continue browsing as guest
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center px-4">
          <p className="font-label text-[11px] uppercase tracking-[0.2em] text-[#777777]">Loading registration...</p>
        </div>
      }
    >
      <RegisterPageInner />
    </Suspense>
  );
}
