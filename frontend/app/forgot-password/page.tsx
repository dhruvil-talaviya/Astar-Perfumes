'use client';

import React from 'react';
import { PasswordResetWizard } from '@/components/PasswordResetWizard';

export default function ForgotPasswordPage() {
  return <PasswordResetWizard initialStep="email" />;
}
