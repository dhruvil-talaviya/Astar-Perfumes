import React from 'react';
import type { Metadata } from 'next';
import { AdminAuthProvider } from '@/context/AdminAuthContext';
import { AdminShell } from '@/components/admin/AdminShell';

export const metadata: Metadata = {
  title: 'ASTAR Admin Portal',
  manifest: '/astar-portal/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'ASTAR Admin'
  },
  icons: {
    icon: '/brand/favicon-192x192.png',
    apple: '/brand/favicon-192x192.png'
  }
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminAuthProvider>
      <AdminShell>{children}</AdminShell>
    </AdminAuthProvider>
  );
}
