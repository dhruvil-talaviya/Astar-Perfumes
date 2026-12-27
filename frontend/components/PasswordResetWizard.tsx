'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getEmailError, getPasswordError } from '@/lib/validation';
import { useStore } from '@/context/StoreContext';
import { ButtonSpinner } from '@/components/ui/ButtonSpinner';

type ResetStep = 'email' | 'otp' | 'password';

interface PasswordResetWizardProps {
  initialEmail?: string;
  initialStep?: ResetStep;
}

const STEPS: { key: ResetStep; label: string; num: number }[] = [
  { key: 'email', label: 'Email', num: 1 },
  { key: 'otp', label: 'OTP', num: 2 },
  { key: 'password', label: 'Password', num: 3 }
];

export function PasswordResetWizard({
  initialEmail = '',
  initialStep = 'email'
}: PasswordResetWizardProps) {
  const router = useRouter();
  const { showToast } = useStore();
  const [step, setStep] = useState<ResetStep>(initialEmail && initialStep === 'otp' ? 'otp' : initialStep);
  const [email, setEmail] = useState(initialEmail);
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '']);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  const otp = otpDigits.join('');
  const currentStepIndex = STEPS.findIndex((s) => s.key === step);

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const emailErr = getEmailError(cleanEmail);
    if (emailErr) {
      showToast(emailErr, 'error');
      return;
    }
    try {
      setSubmitting(true);
      await apiFetch('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail })
      });
      setEmail(cleanEmail);
      setOtpDigits(['', '', '', '']);
      setStep('otp');
      showToast('4-digit OTP sent to your registered email.');
      window.setTimeout(() => otpRefs.current[0]?.focus(), 120);
    } catch (err: any) {
      showToast(err.message || 'Could not send OTP to that email', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(otp)) {
      showToast('Please enter the 4-digit OTP sent to your email', 'error');
      return;
    }
    try {
      setSubmitting(true);
      await apiFetch('/auth/verify-reset-otp', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim().toLowerCase(), otp })
      });
      showToast('OTP verified! Please enter your new password.');
      setStep('password');
    } catch (err: any) {
      showToast(err.message || 'Invalid or expired 4-digit OTP', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const pwdErr = getPasswordError(password);
    if (pwdErr) {
      showToast(pwdErr, 'error');
      return;
    }
    if (password !== confirmPassword) {
      showToast('New password and confirm password do not match', 'error');
      return;
    }
    try {
      setSubmitting(true);
      await apiFetch('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          otp,
          password,
          confirmPassword
        })
      });
      showToast('Password changed successfully! Please sign in.');
      router.replace('/login');
    } catch (err: any) {
      showToast(err.message || 'Could not update password', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOtpChange = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (!cleaned) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }
    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, 4).split('');
      const next = [chars[0] || '', chars[1] || '', chars[2] || '', chars[3] || ''];
      setOtpDigits(next);
      const focusIdx = Math.min(3, chars.length);
      otpRefs.current[focusIdx]?.focus();
      return;
    }
    const next = [...otpDigits];
    next[index] = cleaned;
    setOtpDigits(next);
    if (index < 3) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const passwordsMismatch = Boolean(confirmPassword) && password !== confirmPassword;

  return (
    <div className="min-h-[calc(100dvh-4rem)] sm:min-h-[calc(100dvh-5rem)] flex items-center justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-md bg-white border border-[#E8E3DA] rounded-[28px] p-6 sm:p-8 shadow-sm">
        <p className="font-label text-[10px] uppercase tracking-[0.24em] text-[#C6A46A] font-medium text-center">
          Account Recovery
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-normal text-center text-[#111111] mt-1 mb-5">
          Reset Password
        </h1>

        {/* 3-Step Indicator */}
        <div className="grid grid-cols-3 gap-2 mb-6">
          {STEPS.map((item, idx) => {
            const done = idx < currentStepIndex;
            const active = idx === currentStepIndex;
            return (
              <div key={item.key} className="flex flex-col items-center gap-1.5">
                <div className="w-full flex items-center">
                  <div
                    className={`mx-auto w-7 h-7 rounded-full flex items-center justify-center font-label text-[10px] font-semibold transition-colors ${
                      done
                        ? 'bg-[#C6A46A] text-[#111111]'
                        : active
                        ? 'bg-[#111111] text-white'
                        : 'bg-[#F8F6F1] text-[#8B7D6B] border border-[#E8E3DA]'
                    }`}
                  >
                    {done ? <Check className="w-3.5 h-3.5" /> : item.num}
                  </div>
                </div>
                <span
                  className={`font-label text-[9px] uppercase tracking-[0.16em] ${
                    active ? 'text-[#111111] font-semibold' : 'text-[#8B7D6B]'
                  }`}
                >
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>

        <div className="overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            {step === 'email' && (
              <motion.form
                key="step-email"
                onSubmit={handleSendOtp}
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 16 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="space-y-4"
              >
                <div>
                  <label
                    htmlFor="forgot-email"
                    className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5"
                  >
                    Registered Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#999999] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="forgot-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 border border-[#BEB4A4] hover:border-[#8E8270] rounded-xl text-base sm:text-sm bg-[#FCFBF8] focus:bg-white focus:outline-none focus:border-[#C6A46A] focus:ring-2 focus:ring-[#C6A46A]/20 transition-colors"
                    />
                  </div>
                  {email.length > 0 && getEmailError(email) && (
                    <p role="alert" className="text-[11px] text-red-600 mt-1">{getEmailError(email)}</p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-[46px] rounded-full bg-[#111111] text-white font-label text-[11px] font-semibold uppercase tracking-[0.2em] hover:bg-[#C6A46A] hover:text-[#111111] transition-colors flex items-center justify-center cursor-pointer disabled:opacity-70"
                >
                  {submitting ? <ButtonSpinner /> : 'Continue'}
                </button>
              </motion.form>
            )}

            {step === 'otp' && (
              <motion.form
                key="step-otp"
                onSubmit={handleVerifyOtp}
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="space-y-4"
              >
                <p className="text-xs text-center text-[#777777]">
                  Enter the 4-digit OTP sent to <span className="text-[#111111] font-medium">{email}</span>.
                </p>
                <div>
                  <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-2 text-center">
                    4-Digit Email OTP
                  </label>
                  <div className="grid grid-cols-4 gap-3 max-w-[260px] mx-auto">
                    {otpDigits.map((digit, index) => (
                      <input
                        key={index}
                        ref={(el) => {
                          otpRefs.current[index] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        aria-label={`OTP digit ${index + 1}`}
                        value={digit}
                        onChange={(e) => handleOtpChange(index, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(index, e)}
                        className="h-12 text-center text-lg font-semibold border border-[#BEB4A4] hover:border-[#8E8270] rounded-xl bg-[#FCFBF8] text-[#111111] focus:outline-none focus:border-[#C6A46A] focus:bg-white focus:ring-2 focus:ring-[#C6A46A]/20 transition-colors"
                      />
                    ))}
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={submitting || otp.length !== 4}
                  className="w-full h-[46px] rounded-full bg-[#111111] text-white font-label text-[11px] font-semibold uppercase tracking-[0.2em] hover:bg-[#C6A46A] hover:text-[#111111] transition-colors flex items-center justify-center cursor-pointer disabled:opacity-50"
                >
                  {submitting ? <ButtonSpinner /> : 'Continue'}
                </button>
                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setOtpDigits(['', '', '', '']);
                      setStep('email');
                    }}
                    className="text-[#777777] hover:text-[#111111] underline cursor-pointer"
                  >
                    Change Email
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleSendOtp()}
                    className="text-[#9E7E49] font-semibold hover:underline cursor-pointer disabled:opacity-50"
                  >
                    Resend OTP
                  </button>
                </div>
              </motion.form>
            )}

            {step === 'password' && (
              <motion.form
                key="step-password"
                onSubmit={handleResetPassword}
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="space-y-4"
              >
                <p className="text-xs text-center text-[#777777]">
                  Set a new password for <span className="text-[#111111] font-medium">{email}</span>.
                </p>

                <div>
                  <label
                    htmlFor="reset-new-password"
                    className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5"
                  >
                    New Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#999999] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="reset-new-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      maxLength={10}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={`w-full pl-10 pr-11 py-2.5 border rounded-xl text-base sm:text-sm bg-[#FCFBF8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C6A46A]/20 transition-colors ${
                        password.length > 0 && getPasswordError(password)
                          ? 'border-red-500 focus:border-red-500'
                          : 'border-[#BEB4A4] hover:border-[#8E8270] focus:border-[#C6A46A]'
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
                  {password.length > 0 && getPasswordError(password) && (
                    <p role="alert" className="text-[11px] text-red-600 mt-1">{getPasswordError(password)}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="reset-confirm-password"
                    className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5"
                  >
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#999999] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="reset-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      maxLength={10}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className={`w-full pl-10 pr-11 py-2.5 border rounded-xl text-base sm:text-sm bg-[#FCFBF8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C6A46A]/20 transition-colors ${
                        passwordsMismatch
                          ? 'border-red-500 focus:border-red-500'
                          : 'border-[#BEB4A4] hover:border-[#8E8270] focus:border-[#C6A46A]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#777777] hover:text-[#111111] cursor-pointer"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {passwordsMismatch && (
                    <p className="text-[11px] text-red-600 mt-1">Passwords do not match.</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting || passwordsMismatch}
                  className="w-full h-[46px] rounded-full bg-[#111111] text-white font-label text-[11px] font-semibold uppercase tracking-[0.2em] hover:bg-[#C6A46A] hover:text-[#111111] transition-colors flex items-center justify-center cursor-pointer disabled:opacity-50"
                >
                  {submitting ? <ButtonSpinner /> : 'Change Password'}
                </button>
              </motion.form>
            )}
          </AnimatePresence>
        </div>

        <div className="mt-6 pt-4 border-t border-[#E8E3DA]/80 text-center">
          <Link href="/login" className="text-xs text-[#9E7E49] hover:underline">
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
