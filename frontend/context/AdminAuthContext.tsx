'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { adminFetch, refreshAdminSession, setAdminAccessToken } from '@/lib/adminApi';

export interface AdminStaffUser {
  id: string;
  staffCode?: string;
  name: string;
  email: string;
  phone?: string;
  role: 'admin';
}

interface AdminAuthContextValue {
  admin: AdminStaffUser | null;
  adminLoading: boolean;
  refreshAdminAuth: () => Promise<void>;
  loginAdmin: (accessToken: string, admin: AdminStaffUser) => void;
  setAdminUser: (admin: AdminStaffUser) => void;
  logoutAdmin: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = useState<AdminStaffUser | null>(null);
  const [adminLoading, setAdminLoading] = useState(true);

  const refreshAdminAuth = useCallback(async () => {
    try {
      setAdminLoading(true);
      const { accessToken, admin: refreshedAdmin } = await refreshAdminSession();
      if (accessToken && refreshedAdmin) {
        setAdminAccessToken(accessToken);
        setAdmin(refreshedAdmin);
      } else {
        setAdminAccessToken(null);
        setAdmin(null);
      }
    } catch {
      setAdminAccessToken(null);
      setAdmin(null);
    } finally {
      setAdminLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAdminAuth();
  }, [refreshAdminAuth]);

  const loginAdmin = useCallback((accessToken: string, loggedAdmin: AdminStaffUser) => {
    setAdminAccessToken(accessToken);
    setAdmin(loggedAdmin);
  }, []);

  const setAdminUser = useCallback((updatedAdmin: AdminStaffUser) => {
    setAdmin(updatedAdmin);
  }, []);

  const logoutAdmin = useCallback(async () => {
    try {
      await adminFetch('/admin-auth/logout', { method: 'POST', skipAuthRefresh: true });
    } catch {
      // ignore
    }
    setAdminAccessToken(null);
    setAdmin(null);
  }, []);

  return (
    <AdminAuthContext.Provider value={{ admin, adminLoading, refreshAdminAuth, loginAdmin, setAdminUser, logoutAdmin }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error('useAdminAuth must be used inside AdminAuthProvider');
  return ctx;
}
