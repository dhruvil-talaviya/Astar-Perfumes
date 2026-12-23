'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { PasswordResetWizard } from '@/components/PasswordResetWizard';

function ResetPasswordInner() {
  const searchParams = useSearchParams();
  const initialEmail = (searchParams.get('email') || '').trim().toLowerCase();
  return <PasswordResetWizard initialEmail={initialEmail} initialStep={initialEmail ? 'otp' : 'email'} />;
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="p-16 text-center text-sm">Loading...</div>}>
      <ResetPasswordInner />
    </Suspense>
  );
}
