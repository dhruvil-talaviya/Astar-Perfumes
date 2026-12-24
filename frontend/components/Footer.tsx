'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import { ButtonSpinner } from '@/components/ui/ButtonSpinner';

export function Footer() {
  const { showToast, websiteSettings } = useStore();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const socials = websiteSettings.socialLinks || {};

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    try {
      setSubmitting(true);
      await apiFetch('/ops/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), source: 'footer' })
      });
      setEmail('');
      showToast(`Thank you for subscribing to ${websiteSettings.storeName}.`);
    } catch (err: any) {
      showToast(err.message || 'Subscription failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const socialItems = [
    {
      key: 'instagram',
      label: 'Instagram',
      url: socials.instagram,
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2Zm0 1.8A3.95 3.95 0 0 0 3.8 7.75v8.5a3.95 3.95 0 0 0 3.95 3.95h8.5a3.95 3.95 0 0 0 3.95-3.95v-8.5a3.95 3.95 0 0 0-3.95-3.95h-8.5Zm9.05 2.1a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 1.8A3.2 3.2 0 1 0 12 15.2 3.2 3.2 0 0 0 12 8.8Z" />
        </svg>
      )
    },
    {
      key: 'whatsapp',
      label: 'WhatsApp',
      url: socials.whatsapp,
      icon: (
        <svg viewBox="0 0 32 32" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M16.004 3.2c-7.058 0-12.8 5.742-12.8 12.8 0 2.256.588 4.46 1.708 6.404L3.1 28.8l6.556-1.72a12.74 12.74 0 0 0 6.348 1.688h.006c7.058 0 12.8-5.742 12.8-12.8s-5.748-12.768-12.806-12.768Zm7.454 18.08c-.314.888-1.824 1.696-2.518 1.802-.648.1-1.468.14-2.37-.146-.548-.174-1.252-.406-2.154-.796-3.792-1.638-6.268-5.464-6.458-5.716-.188-.252-1.544-2.056-1.544-3.922 0-1.866.976-2.782 1.322-3.162.346-.378.756-.474 1.008-.474.252 0 .504.002.724.012.232.01.544-.088.85.648.314.756 1.072 2.618 1.166 2.808.094.188.156.41.03.662-.126.252-.188.41-.378.63-.188.22-.398.49-.568.658-.188.188-.384.394-.164.772.22.378.976 1.61 2.096 2.608 1.44 1.284 2.654 1.682 3.032 1.872.378.188.598.158.818-.094.22-.252.944-1.102 1.196-1.48.252-.378.504-.314.85-.188.346.126 2.202 1.038 2.58 1.228.378.188.63.284.724.44.094.158.094.914-.22 1.802Z" />
        </svg>
      )
    },
    {
      key: 'facebook',
      label: 'Facebook',
      url: socials.facebook,
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M13.5 22v-8.2h2.75l.42-3.2H13.5V8.55c0-.93.26-1.56 1.59-1.56h1.7V4.12A22.7 22.7 0 0 0 14.3 4c-2.46 0-4.15 1.5-4.15 4.26v2.34H7.4v3.2h2.75V22h3.35Z" />
        </svg>
      )
    },
    {
      key: 'youtube',
      label: 'YouTube',
      url: socials.youtube,
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M21.58 7.19a2.75 2.75 0 0 0-1.94-1.95C17.92 4.8 12 4.8 12 4.8s-5.92 0-7.64.44a2.75 2.75 0 0 0-1.94 1.95A28.7 28.7 0 0 0 2 12a28.7 28.7 0 0 0 .42 4.81 2.75 2.75 0 0 0 1.94 1.95c1.72.44 7.64.44 7.64.44s5.92 0 7.64-.44a2.75 2.75 0 0 0 1.94-1.95A28.7 28.7 0 0 0 22 12a28.7 28.7 0 0 0-.42-4.81ZM10 15.1V8.9l5.2 3.1L10 15.1Z" />
        </svg>
      )
    },
    {
      key: 'pinterest',
      label: 'Pinterest',
      url: socials.pinterest,
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M12.2 2C6.88 2 4 5.56 4 9.45c0 1.8.95 4.04 2.48 4.75.23.11.35.06.4-.16.04-.17.24-.97.33-1.35.03-.12.01-.22-.08-.34-.51-.62-.92-1.76-.92-2.82 0-2.73 2.04-5.38 5.52-5.38 3 0 5.1 2.04 5.1 4.97 0 3.31-1.67 5.6-3.84 5.6-1.2 0-2.1-.99-1.81-2.2.34-1.45 1.01-3.02 1.01-4.07 0-.94-.5-1.72-1.55-1.72-1.23 0-2.22 1.27-2.22 2.97 0 1.08.37 1.81.37 1.81l-1.47 6.23c-.44 1.85-.07 4.12-.03 4.35.02.13.18.17.26.07.11-.14 1.48-1.84 1.95-3.54.13-.48.76-2.96.76-2.96.38.72 1.47 1.35 2.64 1.35 3.47 0 5.83-3.16 5.83-7.39C20.63 5.23 17.1 2 12.2 2Z" />
        </svg>
      )
    }
  ].filter((item) => Boolean(item.url && item.url.trim()));

  return (
    <footer className="bg-[#111111] text-white border-t border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-12">
        <div>
          <img
            src={websiteSettings.logoLightUrl || '/brand/astar-logo-light.svg'}
            alt={websiteSettings.storeName}
            width={140}
            height={56}
            className="h-14 w-auto mb-4"
          />
          <p className="font-brand text-xs tracking-[0.22em] uppercase text-[#C6A46A] mb-3">
            {websiteSettings.storeName}
          </p>
          <p className="text-sm text-[#A6A096] leading-relaxed mb-4">
            {websiteSettings.tagline} {websiteSettings.footerDescription}
          </p>
          <div className="text-xs text-[#A6A096] space-y-1 mb-5">
            {websiteSettings.supportEmail && <p>{websiteSettings.supportEmail}</p>}
            {websiteSettings.supportPhone && <p>{websiteSettings.supportPhone}</p>}
            {websiteSettings.storeAddress && <p>{websiteSettings.storeAddress}</p>}
          </div>
          {socialItems.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5">
              {socialItems.map((item) => (
                <a
                  key={item.key}
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={item.label}
                  title={item.label}
                  className="w-9 h-9 rounded-full bg-white/5 border border-white/15 text-[#C6A46A] hover:bg-[#C6A46A] hover:text-[#111111] transition-colors flex items-center justify-center"
                >
                  {item.icon}
                </a>
              ))}
            </div>
          )}
        </div>

        <div>
          <h3 className="font-label text-[11px] uppercase tracking-[0.2em] text-[#C6A46A] font-medium mb-5">
            The Collection
          </h3>
          <ul className="space-y-3 text-sm text-[#D6D0C6]">
            <li><Link href="/shop" className="hover:text-[#C6A46A] transition-colors">Shop All Perfumes</Link></li>
            <li><Link href="/men" className="hover:text-[#C6A46A] transition-colors">Men&apos;s Fragrances</Link></li>
            <li><Link href="/women" className="hover:text-[#C6A46A] transition-colors">Women&apos;s Fragrances</Link></li>
            <li><Link href="/unisex" className="hover:text-[#C6A46A] transition-colors">Unisex Editions</Link></li>
            <li><Link href="/brands" className="hover:text-[#C6A46A] transition-colors">Perfume Brands</Link></li>
            <li><Link href="/brands/dada-perfumes" className="hover:text-[#C6A46A] transition-colors">DADA Perfumes</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="font-label text-[11px] uppercase tracking-[0.2em] text-[#C6A46A] font-medium mb-5">
            Customer Care
          </h3>
          <ul className="space-y-3 text-sm text-[#D6D0C6]">
            <li><Link href="/track-order" className="hover:text-[#C6A46A] transition-colors">Track Your Order</Link></li>
            <li><Link href="/no-return-policy" className="hover:text-[#C6A46A] transition-colors">No-Return Policy &amp; Claims</Link></li>
            <li><Link href="/shipping-policy" className="hover:text-[#C6A46A] transition-colors">Shipping Policy</Link></li>
            <li><Link href="/faq" className="hover:text-[#C6A46A] transition-colors">FAQ</Link></li>
            <li><Link href="/about" className="hover:text-[#C6A46A] transition-colors">About {websiteSettings.storeName}</Link></li>
            <li><Link href="/contact" className="hover:text-[#C6A46A] transition-colors">Contact Us</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="font-label text-[11px] uppercase tracking-[0.2em] text-[#C6A46A] font-medium mb-5">
            {websiteSettings.footerNewsletterTitle}
          </h3>
          <p className="text-sm text-[#A6A096] mb-4 leading-relaxed">
            {websiteSettings.footerNewsletterDescription}
          </p>
          <form onSubmit={handleSubscribe} className="flex flex-col gap-2.5">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Your email address"
              className="px-4 py-2.5 rounded-full bg-white/5 border border-white/15 text-sm text-white placeholder-[#A3A3A3] focus:outline-none focus:border-[#C6A46A]"
            />
            <button
              type="submit"
              disabled={submitting}
              className="h-[40px] px-4 rounded-full bg-[#C6A46A] text-[#111111] font-label text-[11px] font-semibold uppercase tracking-[0.18em] hover:bg-[#d6b780] transition-colors flex items-center justify-center disabled:opacity-70 cursor-pointer"
            >
              {submitting ? <ButtonSpinner className="w-3.5 h-3.5" /> : 'Subscribe'}
            </button>
          </form>
        </div>
      </div>

      <div className="border-t border-white/10 py-6 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-[#A3A3A3]">
          <p>
            © {new Date().getFullYear()}{' '}
            <span className="font-brand text-[#C6A46A]">{websiteSettings.storeName}</span>.{' '}
            {websiteSettings.copyrightText}
          </p>
          <div className="flex items-center gap-5">
            <Link href="/privacy-policy" className="hover:text-white transition-colors">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-white transition-colors">Terms &amp; Conditions</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
