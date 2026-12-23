'use client';

import React, { useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { adminFetch } from '@/lib/adminApi';
import { useAdminAuth, type AdminStaffUser } from '@/context/AdminAuthContext';
import { useStore } from '@/context/StoreContext';

export function AdminLoginForm({ onSuccess }: { onSuccess?: () => void }) {
  const { loginAdmin } = useAdminAuth();
  const { showToast } = useStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      setLoading(true);
      const res = await adminFetch<{ data: { accessToken: string; admin: AdminStaffUser } }>('/admin-auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
        skipAuthRefresh: true
      });
      loginAdmin(res.data.accessToken, res.data.admin);
      showToast(`Authenticated: ${res.data.admin.name}`);
      onSuccess?.();
    } catch (err: any) {
      const msg = err.message || 'Invalid administrator credentials';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#111111] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-[#191714] border border-[#C5A46D]/40 rounded-3xl p-6 sm:p-10 text-[#FAF9F6] shadow-2xl">
        <div className="flex flex-col items-center text-center mb-7">
          <img src="/brand/astar-logo-light.svg" alt="Astar Perfumes" className="h-12 sm:h-14 w-auto mb-4" />
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#26221C] border border-[#C5A46D]/40 text-[10px] uppercase tracking-[0.22em] text-[#C5A46D] font-semibold mb-3">
            <ShieldCheck className="w-3.5 h-3.5" /> Isolated Operations Console
          </div>
          <h1 className="font-display text-3xl font-semibold">Admin Sign In</h1>
          <p className="text-xs text-[#A79E90] mt-1">
            Enter your Admin ID and password to access ASTAR Console.
          </p>
        </div>

        {errorMsg && (
          <div className="mb-5 p-3 rounded-xl bg-red-950/60 border border-red-700/70 text-xs text-red-200">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs uppercase tracking-wider text-[#D6CFC4] font-semibold mb-1.5">
              Admin ID / Email
            </label>
            <input
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@astarperfumes.com"
              className="w-full px-4 py-3 rounded-xl bg-[#111111] border border-[#353028] text-sm text-[#FAF9F6] placeholder-[#6E675C] focus:outline-none focus:border-[#C5A46D]"
            />
          </div>

          <div>
            <label className="block text-xs uppercase tracking-wider text-[#D6CFC4] font-semibold mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter admin password"
                className="w-full pl-4 pr-11 py-3 rounded-xl bg-[#111111] border border-[#353028] text-sm text-[#FAF9F6] placeholder-[#6E675C] focus:outline-none focus:border-[#C5A46D]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#A79E90] hover:text-[#C5A46D] cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-full bg-[#C5A46D] text-[#171717] text-xs font-bold uppercase tracking-[0.2em] hover:bg-[#d7b985] transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            {loading ? 'Signing In...' : 'Sign In to Admin'}
          </button>
        </form>
      </div>
    </div>
  );
}
