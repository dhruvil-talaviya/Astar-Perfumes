'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { apiFetch } from '@/lib/api';

function VerifyEmailInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const [status, setStatus] = useState<'verifying' | 'ok' | 'error'>('verifying');
  const [msg, setMsg] = useState('Verifying your email...');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMsg('Missing verification token.');
      return;
    }
    apiFetch('/auth/verify-email', { method: 'POST', body: JSON.stringify({ token }) })
      .then(() => {
        setStatus('ok');
        setMsg('Your email has been verified!');
      })
      .catch((err) => {
        setStatus('error');
        setMsg(err.message || 'Verification failed.');
      });
  }, [token]);

  return (
    <div className="max-w-md mx-auto px-4 py-12 sm:py-20 text-center">
      <div className="bg-white border border-[#E9DFD0] rounded-2xl sm:rounded-3xl p-6 sm:p-8">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold mb-3">Email Verification</h1>
        <p className={`text-xs sm:text-sm mb-6 ${status === 'error' ? 'text-red-600' : 'text-[#4A443B]'}`}>{msg}</p>
        <Link href="/login" className="px-6 py-2.5 rounded-full bg-[#171717] text-[#FAF9F6] text-xs font-semibold uppercase tracking-widest">
          Go to Sign In
        </Link>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="p-16 text-center text-sm">Verifying...</div>}>
      <VerifyEmailInner />
    </Suspense>
  );
}
