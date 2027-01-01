'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { LogOut, MapPin, Package, Plus, Trash2, User as UserIcon } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { apiFetch } from '@/lib/api';
import { getIndianMobileError, getIndianPincodeError, isValidIndianPincode, sanitizeDigits } from '@/lib/validation';
import { LuxurySelect } from '@/components/ui/LuxurySelect';
import { IndianCityInput } from '@/components/ui/IndianCityInput';
import { INDIAN_STATE_OPTIONS, lookupIndianPincode } from '@/lib/indiaLocations';
import type { Address } from '@/types';

export default function AccountPage() {
  const { user, authLoading, logout, showToast, refreshAuth, openAuthModal } = useStore();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [pinLookupInfo, setPinLookupInfo] = useState('');
  const [newAddr, setNewAddr] = useState({
    label: 'Home',
    fullName: '',
    phone: '',
    line1: '',
    line2: '',
    city: '',
    state: '',
    pincode: ''
  });

  useEffect(() => {
    const cleanPin = String(newAddr.pincode || '').trim();
    if (!isValidIndianPincode(cleanPin)) {
      setPinLookupInfo('');
      return;
    }
    let cancelled = false;
    setPinLookupInfo('Detecting city & state...');
    lookupIndianPincode(cleanPin).then((res) => {
      if (cancelled || !res) {
        if (!cancelled) setPinLookupInfo('');
        return;
      }
      setNewAddr((prev) => ({
        ...prev,
        state: res.state || prev.state,
        city: res.city || prev.city
      }));
      setPinLookupInfo(res.city && res.state ? `Auto-filled: ${res.city}, ${res.state}` : '');
    });
    return () => {
      cancelled = true;
    };
  }, [newAddr.pincode]);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setPhone(user.phone || '');
      apiFetch<{ data: Address[] }>('/auth/addresses')
        .then((res) => setAddresses(res.data || []))
        .catch(() => {});
    }
  }, [user]);

  if (authLoading) return <div className="p-16 text-center text-sm">Loading your profile...</div>;

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14 sm:py-20 text-center">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold mb-2.5">Sign In Required</h1>
        <p className="text-xs sm:text-sm text-[#6F675C] mb-6">Access your saved addresses and order history.</p>
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="px-7 py-3 rounded-full bg-[#171717] text-[#FAF9F6] text-xs font-bold uppercase tracking-widest cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  const updateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const phoneErr = getIndianMobileError(phone, false);
    if (phoneErr) {
      showToast(phoneErr, 'error');
      return;
    }
    try {
      await apiFetch('/auth/me', { method: 'PATCH', body: JSON.stringify({ name: name.trim(), phone: phone.trim() }) });
      await refreshAuth();
      showToast('Profile updated');
    } catch (err: any) {
      showToast(err.message || 'Update failed', 'error');
    }
  };

  const addAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addresses.length >= 3) {
      showToast('Maximum 3 addresses allowed. Please remove one existing address first.', 'error');
      setShowAddrForm(false);
      return;
    }
    const addrPhoneErr = getIndianMobileError(newAddr.phone, true);
    if (addrPhoneErr) {
      showToast(addrPhoneErr, 'error');
      return;
    }
    if (!newAddr.state) {
      showToast('Please select an Indian State / Union Territory', 'error');
      return;
    }
    if (!newAddr.city.trim()) {
      showToast('Please select or enter a city', 'error');
      return;
    }
    const pinErr = getIndianPincodeError(newAddr.pincode, true);
    if (pinErr) {
      showToast(pinErr, 'error');
      return;
    }
    try {
      const res = await apiFetch<{ data: Address }>('/auth/addresses', {
        method: 'POST',
        body: JSON.stringify({ ...newAddr, city: newAddr.city.trim(), country: 'India', isDefault: addresses.length === 0 })
      });
      setAddresses((prev) => [...prev, res.data]);
      setNewAddr({
        label: 'Home',
        fullName: '',
        phone: '',
        line1: '',
        line2: '',
        city: '',
        state: '',
        pincode: ''
      });
      setShowAddrForm(false);
      showToast('Address saved');
    } catch (err: any) {
      showToast(err.message || 'Failed to add address', 'error');
    }
  };

  const deleteAddress = async (id: string) => {
    try {
      await apiFetch(`/auth/addresses/${id}`, { method: 'DELETE' });
      const res = await apiFetch<{ data: Address[] }>('/auth/addresses');
      setAddresses(res.data || []);
      showToast('Address removed', 'info');
    } catch (err: any) {
      showToast(err.message || 'Delete failed', 'error');
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 border-b border-[#E8E3DA] pb-5 sm:pb-6 mb-6 sm:mb-8">
        <div>
          <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-[#C6A46A] font-medium">Client Suite</p>
          <h1 className="font-display text-2xl sm:text-4xl font-normal mt-1">Welcome, {user.name}</h1>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/account/orders"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#E8E3DA] bg-white font-label text-[11px] uppercase tracking-wider font-medium"
          >
            <Package className="w-3.5 h-3.5" /> My Orders
          </Link>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#111111] text-white font-label text-[11px] uppercase tracking-wider font-medium"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 sm:gap-8">
        {/* Profile */}
        <div className="bg-white border border-[#E8E3DA] rounded-2xl sm:rounded-3xl p-5 sm:p-7">
          <h2 className="font-display text-xl sm:text-3xl font-normal mb-4 sm:mb-5 flex items-center gap-2.5 text-[#111111]">
            <UserIcon className="w-4 h-4 text-[#C6A46A]" /> Personal Details
          </h2>
          <form onSubmit={updateProfile} className="space-y-4">
            <div>
              <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5">
                Full Name
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-4 py-2.5 border border-[#E8E3DA] rounded-xl text-sm bg-white focus:outline-none focus:border-[#C6A46A]"
              />
            </div>
            <div>
              <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5">
                Email
              </label>
              <input
                value={user.email}
                disabled
                className="w-full px-4 py-2.5 border border-[#E8E3DA] bg-[#F8F6F1] rounded-xl text-sm text-[#777777]"
              />
            </div>
            <div>
              <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1.5">
                Phone
              </label>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={phone}
                onChange={(e) => setPhone(sanitizeDigits(e.target.value, 10))}
                placeholder="10-digit mobile number"
                className="w-full px-4 py-2.5 border border-[#E8E3DA] rounded-xl text-sm bg-white focus:outline-none focus:border-[#C6A46A]"
              />
              {phone.length > 0 && getIndianMobileError(phone, false) && (
                <p className="text-[11px] text-red-600 mt-1">{getIndianMobileError(phone, false)}</p>
              )}
            </div>
            <button
              type="submit"
              className="px-7 py-3 rounded-full bg-[#111111] text-white font-label text-[11px] font-semibold uppercase tracking-[0.18em] hover:bg-[#C6A46A] hover:text-[#111111] transition-colors cursor-pointer"
            >
              Save Changes
            </button>
          </form>
        </div>

        {/* Addresses */}
        <div className="bg-white border border-[#E8E3DA] rounded-3xl p-6 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <div className="flex items-center gap-2.5">
              <h2 className="font-display text-2xl sm:text-3xl font-normal flex items-center gap-2.5 text-[#111111]">
                <MapPin className="w-4 h-4 text-[#C6A46A]" /> Saved Addresses
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-[#F8F6F1] border border-[#E8E3DA] font-label text-[10px] uppercase tracking-wider text-[#777777]">
                {addresses.length} / 3
              </span>
            </div>
            <button
              type="button"
              disabled={addresses.length >= 3 && !showAddrForm}
              onClick={() => {
                if (addresses.length >= 3) {
                  showToast('Maximum 3 addresses saved. Remove one address to add another.', 'info');
                  return;
                }
                setShowAddrForm((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#E8E3DA] hover:border-[#C6A46A] font-label text-[10px] uppercase tracking-[0.16em] font-semibold text-[#111111] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Plus className="w-3.5 h-3.5 text-[#C6A46A]" />{' '}
              {showAddrForm ? 'Close' : addresses.length >= 3 ? 'Limit Reached (3/3)' : 'Add Address'}
            </button>
          </div>

          {addresses.length >= 3 && (
            <div className="mb-4 px-4 py-3 rounded-2xl bg-[#F8F6F1] border border-[#C6A46A]/50 text-xs text-[#4A443B]">
              You have saved the maximum of <strong>3 addresses</strong>. Remove one existing address below before adding a fourth.
            </div>
          )}

          {showAddrForm && (
            <form onSubmit={addAddress} className="mb-6 p-4 sm:p-5 rounded-2xl bg-[#F8F6F1] border border-[#E8E3DA] space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1">
                    Label
                  </label>
                  <LuxurySelect
                    value={newAddr.label}
                    onChange={(val) => setNewAddr({ ...newAddr, label: val })}
                    className="w-full"
                    ariaLabel="Address label"
                    options={[
                      { value: 'Home', label: 'Home' },
                      { value: 'Work', label: 'Work' },
                      { value: 'Other', label: 'Gift / Other' }
                    ]}
                  />
                </div>
                <div>
                  <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1">
                    Full Name *
                  </label>
                  <input
                    required
                    placeholder="Recipient name"
                    value={newAddr.fullName}
                    onChange={(e) => setNewAddr({ ...newAddr, fullName: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-[#E8E3DA] rounded-xl text-sm bg-white focus:outline-none focus:border-[#C6A46A]"
                  />
                </div>
                <div>
                  <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1">
                    Mobile Number *
                  </label>
                  <input
                    required
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    pattern="[6-9][0-9]{9}"
                    placeholder="10-digit mobile"
                    value={newAddr.phone}
                    onChange={(e) => setNewAddr({ ...newAddr, phone: sanitizeDigits(e.target.value, 10) })}
                    className="w-full px-3.5 py-2.5 border border-[#E8E3DA] rounded-xl text-sm bg-white focus:outline-none focus:border-[#C6A46A]"
                  />
                  {newAddr.phone.length > 0 && getIndianMobileError(newAddr.phone, true) && (
                    <p className="text-[11px] text-red-600 mt-1">{getIndianMobileError(newAddr.phone, true)}</p>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1">
                  Address Line 1 *
                </label>
                <input
                  required
                  placeholder="House / Flat No, Building, Street"
                  value={newAddr.line1}
                  onChange={(e) => setNewAddr({ ...newAddr, line1: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-[#E8E3DA] rounded-xl text-sm bg-white focus:outline-none focus:border-[#C6A46A]"
                />
              </div>

              <div>
                <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1">
                  Address Line 2 (Optional)
                </label>
                <input
                  placeholder="Area, Society, Landmark"
                  value={newAddr.line2}
                  onChange={(e) => setNewAddr({ ...newAddr, line2: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-[#E8E3DA] rounded-xl text-sm bg-white focus:outline-none focus:border-[#C6A46A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1">
                    Pincode *
                  </label>
                  <input
                    required
                    type="text"
                    inputMode="numeric"
                    pattern="[1-9][0-9]{5}"
                    maxLength={6}
                    placeholder="6-digit pincode"
                    value={newAddr.pincode}
                    onChange={(e) => setNewAddr({ ...newAddr, pincode: sanitizeDigits(e.target.value, 6) })}
                    className="w-full px-3.5 py-2.5 border border-[#E8E3DA] rounded-xl text-sm bg-white focus:outline-none focus:border-[#C6A46A]"
                  />
                  {pinLookupInfo && !getIndianPincodeError(newAddr.pincode, true) && (
                    <p className="text-[11px] text-[#8A6A34] font-medium mt-1">{pinLookupInfo}</p>
                  )}
                  {newAddr.pincode.length > 0 && getIndianPincodeError(newAddr.pincode, true) && (
                    <p className="text-[11px] text-red-600 mt-1">{getIndianPincodeError(newAddr.pincode, true)}</p>
                  )}
                </div>
                <div>
                  <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1">
                    Indian State / UT *
                  </label>
                  <LuxurySelect
                    value={newAddr.state}
                    onChange={(val) =>
                      setNewAddr((prev) => ({
                        ...prev,
                        state: val,
                        city: prev.state === val ? prev.city : ''
                      }))
                    }
                    placeholder="Select State"
                    className="w-full"
                    ariaLabel="Indian State or Union Territory"
                    options={INDIAN_STATE_OPTIONS}
                  />
                </div>
                <div>
                  <label className="block font-label text-[10px] uppercase tracking-[0.14em] font-semibold text-[#111111] mb-1">
                    City *
                  </label>
                  <IndianCityInput
                    required
                    stateName={newAddr.state}
                    value={newAddr.city}
                    onChange={(city) => setNewAddr({ ...newAddr, city })}
                  />
                </div>
              </div>

              <button
                type="submit"
                className="px-6 py-2.5 rounded-full bg-[#111111] text-white font-label text-[11px] font-semibold uppercase tracking-[0.18em] hover:bg-[#C6A46A] hover:text-[#111111] transition-colors cursor-pointer"
              >
                Save Address
              </button>
            </form>
          )}

          <div className="space-y-3">
            {addresses.length === 0 ? (
              <p className="text-xs text-[#777777]">No saved addresses yet.</p>
            ) : (
              addresses.map((addr) => (
                <div key={addr._id} className="p-4 rounded-2xl border border-[#E8E3DA] flex items-start justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-[#111111]">
                      {addr.label} — {addr.fullName}{' '}
                      {addr.isDefault && <span className="text-[#C6A46A] font-medium">(Default)</span>}
                    </p>
                    <p className="text-[#666666] mt-1">
                      {addr.line1}
                      {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state} - {addr.pincode}
                    </p>
                    <p className="text-[#777777] mt-0.5">Phone: {addr.phone}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteAddress(addr._id)}
                    aria-label="Delete saved address"
                    className="text-[#888888] hover:text-red-600 cursor-pointer p-1"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
