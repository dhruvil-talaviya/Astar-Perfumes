'use client';

import React, { useEffect, useState } from 'react';
import { UserCheck } from 'lucide-react';
import { adminFetch } from '@/lib/adminApi';
import { useAdminAuth, type AdminStaffUser } from '@/context/AdminAuthContext';
import { useStore } from '@/context/StoreContext';

export default function AdminProfilePage() {
  const { admin, setAdminUser } = useAdminAuth();
  const { showToast } = useStore();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (admin) {
      setName(admin.name || '');
      setPhone(admin.phone || '');
    }
  }, [admin]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      showToast('Admin name must be at least 2 characters', 'error');
      return;
    }
    try {
      setSaving(true);
      const res = await adminFetch<{ data: { admin: AdminStaffUser } }>('/admin-auth/me', {
        method: 'PATCH',
        body: JSON.stringify({
          name: trimmedName,
          phone: phone.trim()
        })
      });
      if (res.data?.admin) {
        setAdminUser(res.data.admin);
      }
      showToast('Administrator name & profile updated');
    } catch (err: any) {
      showToast(err.message || 'Could not update profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-xl">
      <div>
        <p className="text-xs uppercase tracking-[0.25em] text-[#9E7E49] font-semibold">Account Settings</p>
        <h1 className="font-display text-3xl font-semibold">Administrator Profile</h1>
        <p className="text-xs text-[#6F675C] mt-1">
          Update the administrator display name shown in the console sidebar and order/audit logs.
        </p>
      </div>

      <form onSubmit={handleSave} className="bg-white border border-[#E9DFD0] rounded-2xl p-6 space-y-4 text-xs">
        <h2 className="font-display text-2xl font-semibold flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-[#C5A46D]" /> Profile Details
        </h2>

        <div>
          <label className="block font-semibold mb-1">Administrator Name *</label>
          <input
            required
            minLength={2}
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter admin display name"
            className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
          />
        </div>

        <div>
          <label className="block font-semibold mb-1">Login Email</label>
          <input
            value={admin?.email || ''}
            disabled
            className="w-full px-3 py-2 border border-[#E9DFD0] bg-[#FAF9F6] text-[#6F675C] rounded-xl"
          />
        </div>

        <div>
          <label className="block font-semibold mb-1">Contact Phone (Optional)</label>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="10-digit phone number"
            className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2.5 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold hover:bg-[#C5A46D] hover:text-[#171717] transition-colors cursor-pointer disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Admin Profile'}
        </button>
      </form>
    </div>
  );
}
