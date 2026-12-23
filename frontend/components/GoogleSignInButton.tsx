'use client';

import React, { useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import { ButtonSpinner } from '@/components/ui/ButtonSpinner';
import type { User } from '@/types';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (cfg: { client_id: string; callback: (resp: { credential?: string }) => void }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, any>) => void;
        };
      };
    };
  }
}

interface GoogleSignInButtonProps {
  mode?: 'signin' | 'signup';
  redirectTo?: string | null;
  onSuccess?: () => void;
}

export function GoogleSignInButton({
  mode = 'signin',
  redirectTo = '/account',
  onSuccess
}: GoogleSignInButtonProps) {
  const router = useRouter();
  const { loginWithTokens, showToast } = useStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const onSuccessRef = useRef(onSuccess);
  const redirectToRef = useRef(redirectTo);
  const modeRef = useRef(mode);
  const [gsiReady, setGsiReady] = useState(false);
  const [loading, setLoading] = useState(false);

  onSuccessRef.current = onSuccess;
  redirectToRef.current = redirectTo;
  modeRef.current = mode;

  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';

  useEffect(() => {
    if (!clientId || typeof window === 'undefined') return;
    if (window.google?.accounts?.id) {
      setGsiReady(true);
      return;
    }
    const timer = window.setInterval(() => {
      if (window.google?.accounts?.id) {
        setGsiReady(true);
        window.clearInterval(timer);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [clientId]);

  useEffect(() => {
    if (!clientId || !gsiReady || !window.google?.accounts?.id || !containerRef.current) return;

    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: async (response: { credential?: string }) => {
        if (!response.credential) {
          showToast('Google authentication did not return a token', 'error');
          return;
        }
        try {
          setLoading(true);
          const res = await apiFetch<{ data: { accessToken: string; user: User; isNewUser?: boolean } }>('/auth/google', {
            method: 'POST',
            body: JSON.stringify({ idToken: response.credential })
          });
          loginWithTokens(res.data.accessToken, res.data.user);
          if (res.data.isNewUser) {
            showToast(`Registered successfully! Welcome to ASTAR PERFUME, ${res.data.user.name}.`);
          } else if (modeRef.current === 'signup') {
            showToast(
              `This account is already registered. Logged in successfully as ${res.data.user.name}.`,
              'info'
            );
          } else {
            showToast(`Logged in successfully! Welcome back, ${res.data.user.name}.`);
          }
          onSuccessRef.current?.();
          if (redirectToRef.current) {
            router.replace(redirectToRef.current);
          }
        } catch (err: any) {
          showToast(err.message || 'Google sign-in failed', 'error');
        } finally {
          setLoading(false);
        }
      }
    });

    const renderGoogleBtn = () => {
      if (!containerRef.current || !window.google?.accounts?.id) return;
      const boxWidth = Math.round(containerRef.current.getBoundingClientRect().width || 360);
      const width = Math.min(400, Math.max(220, boxWidth));
      containerRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(containerRef.current, {
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        width,
        text: mode === 'signup' ? 'signup_with' : 'continue_with'
      });
    };

    renderGoogleBtn();
    const ro =
      typeof ResizeObserver !== 'undefined' && containerRef.current
        ? new ResizeObserver(() => renderGoogleBtn())
        : null;
    if (ro && containerRef.current) ro.observe(containerRef.current);
    return () => ro?.disconnect();
  }, [clientId, gsiReady, loginWithTokens, mode, router, showToast]);

  return (
    <div className="w-full">
      {clientId && (
        <Script
          src="https://accounts.google.com/gsi/client"
          strategy="afterInteractive"
          onLoad={() => setGsiReady(true)}
          onReady={() => setGsiReady(true)}
        />
      )}

      <div className="relative my-3.5">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t border-[#E8E3DA]" />
        </div>
        <div className="relative flex justify-center text-[11px] uppercase tracking-widest">
          <span className="bg-white px-3 text-[#8B7D6B]">Or</span>
        </div>
      </div>

      {clientId ? (
        <div className="relative flex flex-col items-center w-full min-h-[44px] justify-center">
          <div
            ref={containerRef}
            className={`min-h-[44px] flex items-center justify-center w-full overflow-hidden transition-opacity ${
              loading ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          />
          {loading && (
            <div className="absolute inset-0 rounded-full border border-[#E8E3DA] bg-[#F8F6F1] flex items-center justify-center">
              <ButtonSpinner className="w-4 h-4 text-[#111111]" />
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() =>
            showToast(
              'Google Sign-In is temporarily unavailable. Please sign in with your email and password.',
              'info'
            )
          }
          className="w-full py-3 px-4 rounded-full border border-[#D4C6B2] bg-[#FAF9F6] hover:bg-[#F3ECE0] text-xs font-semibold text-[#171717] flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          {mode === 'signup' ? 'Create Account with Google' : 'Continue with Google'}
        </button>
      )}
    </div>
  );
}
