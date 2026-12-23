'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { AdminLoginForm } from '@/components/admin/AdminLoginForm';

export default function AdminPortalLoginPage() {
  const router = useRouter();
  const { admin, adminLoading } = useAdminAuth();

  useEffect(() => {
    if (!adminLoading && admin) {
      router.replace('/astar-portal');
    }
  }, [admin, adminLoading, router]);

  return <AdminLoginForm onSuccess={() => router.push('/astar-portal')} />;
}
