'use client';

import React, { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { CustomerAuthCard } from '@/components/CustomerAuthCard';

const AUTH_ROUTES = ['/login', '/register', '/forgot-password', '/reset-password', '/verify-email', '/checkout'];
const DISMISS_STORAGE_KEY = 'astar_auth_prompt_dismissed';

export function AuthPromptModal() {
  const pathname = usePathname();
  const {
    user,
    authLoading,
    authModalOpen,
    authModalTab,
    openAuthModal,
    closeAuthModal
  } = useStore();
  const pathnameRef = useRef(pathname);

  pathnameRef.current = pathname;

  useEffect(() => {
    if (user && authModalOpen) {
      closeAuthModal();
    }
  }, [user, authModalOpen, closeAuthModal]);

  useEffect(() => {
    if (authLoading || user) return;
    if (!pathname || pathname.startsWith('/astar-portal') || AUTH_ROUTES.some((r) => pathname.startsWith(r))) {
      return;
    }
    try {
      if (sessionStorage.getItem(DISMISS_STORAGE_KEY) === '1') return;
    } catch {
      // ignore storage errors
    }

    const timer = window.setTimeout(() => {
      const current = pathnameRef.current || '';
      if (current.startsWith('/astar-portal') || AUTH_ROUTES.some((r) => current.startsWith(r))) {
        return;
      }
      openAuthModal('register');
    }, 5000);

    return () => window.clearTimeout(timer);
  }, [authLoading, user, pathname, openAuthModal]);

  useEffect(() => {
    if (!authModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAuthModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [authModalOpen, closeAuthModal]);

  if (!authModalOpen || user) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-[#111111]/60 backdrop-blur-[3px] flex items-start sm:items-center justify-center p-3 sm:p-5 overflow-y-auto overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-prompt-title"
      onClick={closeAuthModal}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="relative w-full max-w-[420px] my-auto max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2.5rem)] overflow-y-auto bg-white border border-[#E8E3DA] rounded-3xl p-5 sm:p-6 shadow-[0_24px_70px_-12px_rgba(17,17,17,0.4)]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={closeAuthModal}
          aria-label="Close sign in dialog"
          className="absolute top-3.5 right-3.5 p-2 rounded-full text-[#777777] hover:text-[#111111] hover:bg-[#F8F6F1] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <CustomerAuthCard
          idPrefix="auth-prompt"
          activeTab={authModalTab}
          onTabChange={(tab) => openAuthModal(tab)}
          onSuccess={closeAuthModal}
          onForgotPasswordClick={closeAuthModal}
          redirectTo={null}
        />

        <button
          type="button"
          onClick={closeAuthModal}
          className="mt-3 w-full text-center text-xs text-[#777777] hover:text-[#111111] underline cursor-pointer"
        >
          Continue browsing as guest
        </button>
      </motion.div>
    </div>
  );
}
