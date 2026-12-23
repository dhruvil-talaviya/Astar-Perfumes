'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { Eye, EyeOff } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getEmailError, getPasswordError } from '@/lib/validation';
import { useStore } from '@/context/StoreContext';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import { PasswordRulesChecklist } from '@/components/ui/PasswordRulesChecklist';
import type { User } from '@/types';

interface CustomerAuthCardProps {
  activeTab: 'register' | 'login';
  onTabChange: (tab: 'register' | 'login') => void;
  onSuccess?: () => void;
  onForgotPasswordClick?: () => void;
  redirectTo?: string | null;
  idPrefix?: string;
}

export function CustomerAuthCard({
  activeTab,
  onTabChange,
  onSuccess,
  onForgotPasswordClick,
  redirectTo = null,
  idPrefix = 'customer-auth'
}: CustomerAuthCardProps) {
  const router = useRouter();
  const { loginWithTokens, showToast } = useStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleHint, setGoogleHint] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const emailError = getEmailError(email);
  const passwordError = getPasswordError(password);

  const switchTab = (tab: 'register' | 'login') => {
    setGoogleHint('');
    setSubmitted(false);
    onTabChange(tab);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setGoogleHint('');
    if (emailError || passwordError) {
      showToast(emailError || passwordError, 'error');
      return;
    }
    try {
      setLoading(true);
      const cleanEmail = email.trim().toLowerCase();
      if (activeTab === 'register') {
        const res = await apiFetch<{ data: { accessToken: string; user: User; isNewUser?: boolean } }>('/auth/register', {
          method: 'POST',
          skipAuthRefresh: true,
          body: JSON.stringify({ email: cleanEmail, password })
        });
        loginWithTokens(res.data.accessToken, res.data.user);
        showToast('Registered successfully! Welcome to ASTAR PERFUME.');
      } else {
        const res = await apiFetch<{ data: { accessToken: string; user: User } }>('/auth/login', {
          method: 'POST',
          skipAuthRefresh: true,
          body: JSON.stringify({ email: cleanEmail, password })
        });
        loginWithTokens(res.data.accessToken, res.data.user);
        showToast(`Logged in successfully! Welcome back, ${res.data.user.name}.`);
      }
      setEmail('');
      setPassword('');
      setSubmitted(false);
      onSuccess?.();
      if (redirectTo) {
        router.replace(redirectTo);
      }
    } catch (err: any) {
      const msg = err?.message || '';
      if (err?.code === 'GOOGLE_AUTH_REQUIRED' || err?.code === 'EMAIL_EXISTS_GOOGLE') {
        setGoogleHint(msg);
        showToast(msg, 'info');
        if (activeTab === 'register') {
          onTabChange('login');
        }
      } else if (activeTab === 'register' && (err?.code === 'EMAIL_EXISTS' || /already exists|already registered/i.test(msg))) {
        showToast('This email is already registered. Please sign in to continue.', 'info');
        onTabChange('login');
      } else {
        showToast(msg || (activeTab === 'register' ? 'Registration failed' : 'Sign in failed'), 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <p className="px-6 font-label text-[10px] uppercase tracking-[0.26em] text-[#C6A46A] font-medium text-center">
        MEMBER ACCESS
      </p>

      <div className="overflow-hidden min-h-[72px]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`header-${activeTab}`}
            initial={{ opacity: 0, x: activeTab === 'register' ? -14 : 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: activeTab === 'register' ? 14 : -14 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
          >
            <h2
              id={`${idPrefix}-title`}
              className="font-display text-2xl sm:text-3xl font-normal text-center text-[#111111] mt-1.5"
            >
              {activeTab === 'register' ? 'Create Your Account' : 'Welcome Back'}
            </h2>
            <p className="text-xs text-center text-[#777777] mt-1.5 mb-5">
              {activeTab === 'register'
                ? 'Join with your email or Google to save your bag and order effortlessly.'
                : 'Sign in with your email or Google to view orders and saved scents.'}
            </p>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Animated Pill Slider */}
      <div
        role="tablist"
        aria-label="Account mode"
        className="relative grid grid-cols-2 p-1 rounded-full bg-[#F8F6F1] border border-[#E8E3DA] mb-5 select-none"
      >
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full bg-[#111111] shadow-[0_6px_16px_-4px_rgba(17,17,17,0.35)]"
          initial={false}
          animate={{ x: activeTab === 'register' ? '0%' : '100%' }}
          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        />
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'register'}
          onClick={() => switchTab('register')}
          className={`relative z-10 py-2.5 rounded-full font-label text-[10px] uppercase tracking-[0.16em] font-semibold transition-colors duration-200 cursor-pointer ${
            activeTab === 'register' ? 'text-white' : 'text-[#6F675C] hover:text-[#111111]'
          }`}
        >
          Create Account
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'login'}
          onClick={() => switchTab('login')}
          className={`relative z-10 py-2.5 rounded-full font-label text-[10px] uppercase tracking-[0.16em] font-semibold transition-colors duration-200 cursor-pointer ${
            activeTab === 'login' ? 'text-white' : 'text-[#6F675C] hover:text-[#111111]'
          }`}
        >
          Sign In
        </button>
      </div>

      <div className="overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.form
            key={`form-${activeTab}`}
            onSubmit={handleSubmit}
            noValidate
            initial={{ opacity: 0, x: activeTab === 'register' ? -18 : 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: activeTab === 'register' ? 18 : -18 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="space-y-3.5"
          >
            <div>
              <label
                htmlFor={`${idPrefix}-email`}
                className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5"
              >
                Email Address
              </label>
              <input
                id={`${idPrefix}-email`}
                name="customerEmail"
                type="email"
                required
                autoComplete="section-customer email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={`w-full px-4 py-2.5 border rounded-xl text-sm bg-white text-[#111111] placeholder-[#999999] focus:outline-none ${
                  (submitted || email.length > 0) && emailError
                    ? 'border-red-400 focus:border-red-500'
                    : 'border-[#E8E3DA] focus:border-[#C6A46A]'
                }`}
              />
              {(submitted || email.length > 0) && emailError && (
                <p className="text-[11px] text-red-600 mt-1">{emailError}</p>
              )}
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-password`}
                className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5"
              >
                Password (6–10 chars, letter, number &amp; @)
              </label>
              <div className="relative">
                <input
                  id={`${idPrefix}-password`}
                  name="customerPassword"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  maxLength={10}
                  autoComplete={
                    activeTab === 'register' ? 'section-customer new-password' : 'section-customer current-password'
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="e.g. Astar@202"
                  className={`w-full pl-4 pr-11 py-2.5 border rounded-xl text-sm bg-white text-[#111111] placeholder-[#999999] focus:outline-none ${
                    (submitted || password.length > 0) && passwordError
                      ? 'border-red-400 focus:border-red-500'
                      : 'border-[#E8E3DA] focus:border-[#C6A46A]'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#777777] hover:text-[#111111] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {(submitted || password.length > 0) && passwordError && (
                <p className="text-[11px] text-red-600 mt-1">{passwordError}</p>
              )}
              {(activeTab === 'register' || password.length > 0 || submitted) && (
                <PasswordRulesChecklist password={password} />
              )}
            </div>

            {activeTab === 'login' && (
              <div className="text-right">
                <Link
                  href="/forgot-password"
                  onClick={() => onForgotPasswordClick?.()}
                  className="text-xs text-[#9E7E49] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-full bg-[#111111] text-white font-label text-[11px] font-semibold uppercase tracking-[0.2em] hover:bg-[#C6A46A] hover:text-[#111111] transition-colors disabled:opacity-50 cursor-pointer"
            >
              {loading
                ? activeTab === 'register'
                  ? 'Creating Account...'
                  : 'Signing In...'
                : activeTab === 'register'
                ? 'Create Account'
                : 'Sign In'}
            </button>
          </motion.form>
        </AnimatePresence>
      </div>

      {googleHint && (
        <div className="mt-4 p-3 rounded-xl bg-[#F8F6F1] border border-[#E8E3DA] text-xs text-[#4A443B] leading-relaxed">
          <p>{googleHint}</p>
          <Link
            href="/forgot-password"
            onClick={() => onForgotPasswordClick?.()}
            className="inline-block mt-1.5 font-semibold text-[#9E7E49] hover:underline"
          >
            Set a password via 4-digit email OTP →
          </Link>
        </div>
      )}

      <GoogleSignInButton
        mode={activeTab === 'register' ? 'signup' : 'signin'}
        redirectTo={redirectTo}
        onSuccess={onSuccess}
      />
    </div>
  );
}
