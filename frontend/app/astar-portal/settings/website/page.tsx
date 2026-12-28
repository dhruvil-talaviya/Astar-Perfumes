'use client';

import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  FileText,
  Globe,
  Image as ImageIcon,
  Mail,
  MapPin,
  Megaphone,
  Monitor,
  Plus,
  Share2,
  Smartphone,
  Trash2
} from 'lucide-react';
import { adminFetch } from '@/lib/adminApi';
import { useStore } from '@/context/StoreContext';
import { CloudinaryImageUpload } from '@/components/admin/CloudinaryImageUpload';
import { DEFAULT_HERO_SLIDES, MAX_HERO_SLIDES, type HeroSlide } from '@/lib/heroSlides';
import {
  DEFAULT_WEBSITE_SETTINGS,
  normalizeWebsiteSettings,
  type WebsiteSettings
} from '@/lib/websiteSettings';

export default function AdminWebsiteSettingsPage() {
  const { showToast, refreshWebsiteSettings } = useStore();
  const [form, setForm] = useState<WebsiteSettings>(DEFAULT_WEBSITE_SETTINGS);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminFetch<{ data: Partial<WebsiteSettings> }>('/ops/settings/website')
      .then((res) => {
        if (res.data && Object.keys(res.data).length) {
          setForm(normalizeWebsiteSettings(res.data));
        }
      })
      .catch(() => {});
  }, []);

  const updateSlide = (idx: number, patch: Partial<HeroSlide>) => {
    setForm((prev) => ({
      ...prev,
      heroSlides: prev.heroSlides.map((slide, sIdx) => (sIdx === idx ? { ...slide, ...patch } : slide))
    }));
  };

  const addSlide = () => {
    if (form.heroSlides.length >= MAX_HERO_SLIDES) {
      showToast(`Maximum ${MAX_HERO_SLIDES} hero carousel slides allowed`, 'info');
      return;
    }
    const nextNum = form.heroSlides.length + 1;
    const template = DEFAULT_HERO_SLIDES[(nextNum - 1) % DEFAULT_HERO_SLIDES.length];
    setForm((prev) => ({
      ...prev,
      heroSlides: [
        ...prev.heroSlides,
        {
          ...template,
          id: `slide-${Date.now()}`
        }
      ]
    }));
  };

  const removeSlide = (idx: number) => {
    if (form.heroSlides.length <= 1) {
      showToast('At least 1 hero slide is required', 'info');
      return;
    }
    setForm((prev) => ({
      ...prev,
      heroSlides: prev.heroSlides.filter((_, sIdx) => sIdx !== idx)
    }));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await adminFetch('/ops/settings/website', {
        method: 'PUT',
        body: JSON.stringify({
          ...form,
          heroSlides: form.heroSlides.slice(0, MAX_HERO_SLIDES)
        })
      });
      await refreshWebsiteSettings(true);
      showToast('All website, store, footer, hero & social settings updated');
    } catch (err: any) {
      showToast(err.message || 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <p className="text-xs uppercase tracking-[0.25em] text-[#9E7E49] font-semibold">Store Settings</p>
        <h1 className="font-display text-3xl font-semibold">Website, Store Details, Footer &amp; Socials</h1>
        <p className="text-xs text-[#6F675C] mt-1">
          Changes saved here update the header, footer, WhatsApp button, contact page, about page, and homepage live.
        </p>
      </div>

      <form onSubmit={save} className="space-y-6 text-xs">
        {/* Store Identity & Logos */}
        <div className="bg-white border border-[#E9DFD0] rounded-2xl p-6 space-y-5">
          <h2 className="font-display text-2xl font-semibold flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#C5A46D]" /> Store Identity &amp; Logos
          </h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold mb-1">Store / Brand Name</label>
              <input
                value={form.storeName}
                onChange={(e) => setForm({ ...form, storeName: e.target.value })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Tagline</label>
              <input
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-semibold text-[#171717]">Header Logo (Light Background)</label>
                <CloudinaryImageUpload
                  folder="banners"
                  label="Upload Logo"
                  currentUrl={form.logoDarkUrl}
                  onUploaded={(url) => setForm((prev) => ({ ...prev, logoDarkUrl: url }))}
                  onRemove={() => setForm((prev) => ({ ...prev, logoDarkUrl: '' }))}
                />
              </div>
              <input
                value={form.logoDarkUrl}
                onChange={(e) => setForm((prev) => ({ ...prev, logoDarkUrl: e.target.value }))}
                placeholder="/brand/astar-logo.svg or https://..."
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white"
              />
              {form.logoDarkUrl && (
                <div className="h-14 rounded-lg border border-[#E9DFD0] bg-white flex items-center justify-center px-4">
                  <img src={form.logoDarkUrl} alt="Header Logo Preview" className="max-h-10 w-auto object-contain" />
                </div>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-semibold text-[#171717]">Footer Logo (Dark Background)</label>
                <CloudinaryImageUpload
                  folder="banners"
                  label="Upload Light Logo"
                  currentUrl={form.logoLightUrl}
                  onUploaded={(url) => setForm((prev) => ({ ...prev, logoLightUrl: url }))}
                  onRemove={() => setForm((prev) => ({ ...prev, logoLightUrl: '' }))}
                />
              </div>
              <input
                value={form.logoLightUrl}
                onChange={(e) => setForm((prev) => ({ ...prev, logoLightUrl: e.target.value }))}
                placeholder="/brand/astar-logo-light.svg or https://..."
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white"
              />
              {form.logoLightUrl && (
                <div className="h-14 rounded-lg border border-[#242424] bg-[#111111] flex items-center justify-center px-4">
                  <img src={form.logoLightUrl} alt="Footer Logo Preview" className="max-h-10 w-auto object-contain" />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Homepage Animated Red & White Notice Banner */}
        <div className="bg-white border border-[#E9DFD0] rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-semibold flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#B91C1C]" /> Homepage Notice Banner (After Hero Photo)
            </h2>
            <label className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FAF9F6] border border-[#E9DFD0] font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={form.noticeEnabled}
                onChange={(e) => setForm({ ...form, noticeEnabled: e.target.checked })}
                className="accent-[#B91C1C] w-4 h-4"
              />
              <span>{form.noticeEnabled ? 'Notice Visible' : 'Notice Hidden'}</span>
            </label>
          </div>

          <div>
            <label className="block font-semibold mb-1">Notice Message (Displayed in Red &amp; White Animated Bar)</label>
            <input
              value={form.noticeText}
              onChange={(e) => setForm({ ...form, noticeText: e.target.value })}
              placeholder="We are going to start selling real products from next week."
              maxLength={240}
              className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
            />
          </div>

          {form.noticeEnabled && form.noticeText.trim() && (
            <div className="rounded-xl overflow-hidden border border-[#991B1B]">
              <p className="text-[10px] uppercase tracking-widest font-semibold text-[#6F675C] px-3 py-1 bg-[#FAF9F6] border-b border-[#E9DFD0]">
                Live Preview
              </p>
              <div className="bg-gradient-to-r from-[#991B1B] via-[#B91C1C] to-[#991B1B] text-white py-2.5 overflow-hidden">
                <div className="animate-notice-marquee items-center">
                  {[0, 1].map((dup) => (
                    <div key={dup} className="flex items-center shrink-0">
                      {[0, 1, 2].map((rep) => (
                        <span key={rep} className="px-8 text-[11px] font-semibold tracking-[0.05em] whitespace-nowrap shrink-0">
                          {form.noticeText.trim()}
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Contact, Studio Address & WhatsApp */}
        <div className="bg-white border border-[#E9DFD0] rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-2xl font-semibold flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#C5A46D]" /> Contact Details, Studio Address &amp; WhatsApp
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block font-semibold mb-1">Support &amp; Inquiry Email</label>
              <input
                value={form.supportEmail}
                onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Support Phone Number</label>
              <input
                value={form.supportPhone}
                onChange={(e) => setForm({ ...form, supportPhone: e.target.value })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Support Hours</label>
              <input
                value={form.supportHours}
                onChange={(e) => setForm({ ...form, supportHours: e.target.value })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">WhatsApp Number (with 91)</label>
              <input
                value={form.whatsappNumber}
                onChange={(e) => {
                  const nextNumber = e.target.value;
                  const nextDigits = nextNumber.replace(/\D/g, '');
                  const prevDigits = String(form.whatsappNumber || '').replace(/\D/g, '');
                  const currentWaUrl = String(form.socialLinks.whatsapp || '').trim();
                  const shouldSyncWaLink =
                    !currentWaUrl ||
                    currentWaUrl.includes('919999999999') ||
                    (prevDigits && currentWaUrl.includes(prevDigits));
                  setForm({
                    ...form,
                    whatsappNumber: nextNumber,
                    socialLinks: shouldSyncWaLink && nextDigits
                      ? { ...form.socialLinks, whatsapp: `https://wa.me/${nextDigits}` }
                      : form.socialLinks
                  });
                }}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Contact Page Studio Title</label>
              <input
                value={form.storeSubtitle}
                onChange={(e) => setForm({ ...form, storeSubtitle: e.target.value })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block font-semibold mb-1">Studio / Store Address (Shown in Footer &amp; Contact Page)</label>
              <input
                value={form.storeAddress}
                onChange={(e) => setForm({ ...form, storeAddress: e.target.value })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block font-semibold mb-1">WhatsApp Floating Button Prefilled Message</label>
              <input
                value={form.whatsappDefaultMessage}
                onChange={(e) => setForm({ ...form, whatsappDefaultMessage: e.target.value })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
          </div>
        </div>

        {/* Homepage Brand Story & Newsletter + About Copy */}
        <div className="bg-white border border-[#E9DFD0] rounded-2xl p-6 space-y-5">
          <h2 className="font-display text-2xl font-semibold flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#C5A46D]" /> Homepage Story, Newsletter &amp; About Us
          </h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold mb-1">Brand Story Eyebrow</label>
              <input
                value={form.brandStoryEyebrow}
                onChange={(e) => setForm({ ...form, brandStoryEyebrow: e.target.value })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Brand Story Heading</label>
              <input
                value={form.brandStoryTitle}
                onChange={(e) => setForm({ ...form, brandStoryTitle: e.target.value })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Brand Story Paragraph 1</label>
              <textarea
                rows={2}
                value={form.brandStoryBody1}
                onChange={(e) => setForm({ ...form, brandStoryBody1: e.target.value })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Brand Story Paragraph 2</label>
              <textarea
                rows={2}
                value={form.brandStoryBody2}
                onChange={(e) => setForm({ ...form, brandStoryBody2: e.target.value })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
            <div className="sm:col-span-2 p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-semibold text-[#171717]">Brand Story Feature Photo</label>
                <CloudinaryImageUpload
                  folder="banners"
                  label="Upload Story Photo"
                  currentUrl={form.brandStoryImageUrl}
                  onUploaded={(url) => setForm((prev) => ({ ...prev, brandStoryImageUrl: url }))}
                  onRemove={() => setForm((prev) => ({ ...prev, brandStoryImageUrl: '' }))}
                />
              </div>
              <input
                value={form.brandStoryImageUrl}
                onChange={(e) => setForm({ ...form, brandStoryImageUrl: e.target.value })}
                placeholder="/brand/brand-story-bottle.jpg or https://..."
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white"
              />
              {form.brandStoryImageUrl ? (
                <div className="h-36 w-28 rounded-xl overflow-hidden border border-[#E9DFD0] bg-[#171411]">
                  <img src={form.brandStoryImageUrl} alt="Brand Story Preview" className="w-full h-full object-cover" />
                </div>
              ) : (
                <p className="text-[11px] text-[#777777]">Photo cleared — upload a new photo or save to use default bottle visual.</p>
              )}
            </div>
            <div className="sm:col-span-2 p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0] space-y-1.5">
              <label className="font-semibold text-[#171717] block">
                Brand Story Background Video URL (Optional MP4 / WebM Loop)
              </label>
              <input
                placeholder="https://...mp4 (leave blank to use built-in golden mist animation)"
                value={form.brandStoryVideoUrl || ''}
                onChange={(e) => setForm({ ...form, brandStoryVideoUrl: e.target.value })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#E9DFD0] grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold mb-1 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#9E7E49]" /> Homepage Newsletter Eyebrow
              </label>
              <input
                value={form.newsletterEyebrow}
                onChange={(e) => setForm({ ...form, newsletterEyebrow: e.target.value })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Homepage Newsletter Heading</label>
              <input
                value={form.newsletterTitle}
                onChange={(e) => setForm({ ...form, newsletterTitle: e.target.value })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Homepage Newsletter Description</label>
              <input
                value={form.newsletterDescription}
                onChange={(e) => setForm({ ...form, newsletterDescription: e.target.value })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#E9DFD0] grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold mb-1 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-[#9E7E49]" /> About Us Page — Paragraph 1
              </label>
              <textarea
                rows={3}
                value={form.aboutDescription1}
                onChange={(e) => setForm({ ...form, aboutDescription1: e.target.value })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">About Us Page — Paragraph 2</label>
              <textarea
                rows={3}
                value={form.aboutDescription2}
                onChange={(e) => setForm({ ...form, aboutDescription2: e.target.value })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
          </div>
        </div>

        {/* Hero Carousel Manager (Max 4 Slides — Separate Desktop & Mobile Sizes) */}
        <div className="bg-white border border-[#E9DFD0] rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-[#C5A46D]" /> Homepage Hero Carousel (Max {MAX_HERO_SLIDES} Slides)
              </h2>
              <p className="text-[#6F675C] mt-1">
                Configure up to 4 auto-rotating slides with separate <strong>Desktop (16:9 widescreen)</strong> and{' '}
                <strong>Mobile (3:4 tall portrait)</strong> photos so each screen contains its full image cleanly.
              </p>
            </div>
            <button
              type="button"
              onClick={addSlide}
              disabled={form.heroSlides.length >= MAX_HERO_SLIDES}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Slide ({form.heroSlides.length}/{MAX_HERO_SLIDES})
            </button>
          </div>

          <div className="space-y-4">
            {form.heroSlides.map((slide, idx) => (
              <div key={slide.id} className="rounded-2xl border border-[#E9DFD0] bg-[#FAF9F6]/60 p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-[#E9DFD0] pb-2.5">
                  <p className="font-label text-[11px] uppercase tracking-[0.2em] font-semibold text-[#171717]">
                    Slide 0{idx + 1}
                  </p>
                  {form.heroSlides.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeSlide(idx)}
                      className="inline-flex items-center gap-1 text-red-600 hover:underline font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  )}
                </div>

                {/* Desktop Photo vs Mobile Photo Upload Slots */}
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-xl bg-white border border-[#E9DFD0] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="font-semibold flex items-center gap-1.5 text-[#171717]">
                        <Monitor className="w-3.5 h-3.5 text-[#9E7E49]" /> Desktop / Screen Photo (16:9)
                      </label>
                      <CloudinaryImageUpload
                        folder="banners"
                        label="Upload Desktop"
                        currentUrl={slide.desktopImage}
                        onUploaded={(url) => updateSlide(idx, { desktopImage: url })}
                        onRemove={() => updateSlide(idx, { desktopImage: '' })}
                      />
                    </div>
                    <input
                      value={slide.desktopImage}
                      onChange={(e) => updateSlide(idx, { desktopImage: e.target.value })}
                      placeholder="/brand/hero-luxury.jpg or https://..."
                      className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white"
                    />
                    {slide.desktopImage ? (
                      <div className="aspect-video w-full rounded-lg overflow-hidden bg-[#ECE5D8] border border-[#E9DFD0]">
                        <img
                          src={slide.desktopImage}
                          alt={`Slide ${idx + 1} desktop`}
                          className={`w-full h-full ${slide.imageFit === 'contain' ? 'object-contain' : 'object-cover'}`}
                        />
                      </div>
                    ) : (
                      <div className="aspect-video w-full rounded-lg border border-dashed border-[#D6CCC0] bg-[#FAF9F6] flex items-center justify-center text-[11px] text-[#777777] px-4 text-center">
                        Desktop photo removed. Upload a photo or leave blank to use default.
                      </div>
                    )}
                  </div>

                  <div className="p-3.5 rounded-xl bg-white border border-[#E9DFD0] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="font-semibold flex items-center gap-1.5 text-[#171717]">
                        <Smartphone className="w-3.5 h-3.5 text-[#9E7E49]" /> Mobile Portrait Photo (3:4)
                      </label>
                      <CloudinaryImageUpload
                        folder="banners"
                        label="Upload Mobile"
                        currentUrl={slide.mobileImage}
                        onUploaded={(url) => updateSlide(idx, { mobileImage: url })}
                        onRemove={() => updateSlide(idx, { mobileImage: '' })}
                      />
                    </div>
                    <input
                      value={slide.mobileImage}
                      onChange={(e) => updateSlide(idx, { mobileImage: e.target.value })}
                      placeholder="/brand/hero-mobile-1.jpg or https://..."
                      className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg bg-white"
                    />
                    {slide.mobileImage ? (
                      <div className="aspect-[3/4] max-h-44 mx-auto rounded-lg overflow-hidden bg-[#ECE5D8] border border-[#E9DFD0]">
                        <img
                          src={slide.mobileImage}
                          alt={`Slide ${idx + 1} mobile`}
                          className={`w-full h-full ${slide.imageFit === 'contain' ? 'object-contain' : 'object-cover'}`}
                        />
                      </div>
                    ) : (
                      <div className="aspect-[3/4] max-h-44 mx-auto rounded-lg border border-dashed border-[#D6CCC0] bg-[#FAF9F6] flex items-center justify-center text-[11px] text-[#777777] px-4 text-center">
                        Mobile photo removed. Will fall back to Desktop photo unless you upload a portrait image.
                      </div>
                    )}
                  </div>
                </div>

                {/* Editorial Words & Button */}
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Eyebrow Label</label>
                    <input
                      value={slide.eyebrow}
                      onChange={(e) => updateSlide(idx, { eyebrow: e.target.value })}
                      className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Editorial Headline</label>
                    <input
                      value={slide.title}
                      onChange={(e) => updateSlide(idx, { title: e.target.value })}
                      className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Photo Sizing Mode</label>
                    <select
                      value={slide.imageFit}
                      onChange={(e) => updateSlide(idx, { imageFit: e.target.value === 'contain' ? 'contain' : 'cover' })}
                      className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl bg-white"
                    >
                      <option value="cover">Cover Full Bleed — No Borders (Recommended)</option>
                      <option value="contain">Contain Full Photo (Desktop)</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="block font-semibold mb-1">Subtitle</label>
                    <input
                      value={slide.subtitle}
                      onChange={(e) => updateSlide(idx, { subtitle: e.target.value })}
                      className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Button Text</label>
                    <input
                      value={slide.ctaLabel}
                      onChange={(e) => updateSlide(idx, { ctaLabel: e.target.value })}
                      className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl bg-white"
                    />
                  </div>
                  <div className="sm:col-span-1 lg:col-span-2">
                    <label className="block font-semibold mb-1">Button Link</label>
                    <input
                      value={slide.ctaHref}
                      onChange={(e) => updateSlide(idx, { ctaHref: e.target.value })}
                      placeholder="/shop"
                      className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl bg-white"
                    />
                  </div>

                  {/* Customizable Slide Colors */}
                  <div className="sm:col-span-2 lg:col-span-3 pt-2 border-t border-[#E9DFD0] grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Text Color</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={slide.textColor || '#FFFFFF'}
                          onChange={(e) => updateSlide(idx, { textColor: e.target.value })}
                          className="w-9 h-9 rounded-lg border border-[#E9DFD0] p-0.5 cursor-pointer bg-white shrink-0"
                        />
                        <input
                          value={slide.textColor || '#FFFFFF'}
                          onChange={(e) => updateSlide(idx, { textColor: e.target.value })}
                          className="w-full px-2.5 py-1.5 border border-[#E9DFD0] rounded-lg bg-white uppercase font-mono text-[11px]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Accent Color</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={slide.accentColor || '#C6A46A'}
                          onChange={(e) => updateSlide(idx, { accentColor: e.target.value })}
                          className="w-9 h-9 rounded-lg border border-[#E9DFD0] p-0.5 cursor-pointer bg-white shrink-0"
                        />
                        <input
                          value={slide.accentColor || '#C6A46A'}
                          onChange={(e) => updateSlide(idx, { accentColor: e.target.value })}
                          className="w-full px-2.5 py-1.5 border border-[#E9DFD0] rounded-lg bg-white uppercase font-mono text-[11px]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Button Fill</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={slide.buttonBgColor || '#C6A46A'}
                          onChange={(e) => updateSlide(idx, { buttonBgColor: e.target.value })}
                          className="w-9 h-9 rounded-lg border border-[#E9DFD0] p-0.5 cursor-pointer bg-white shrink-0"
                        />
                        <input
                          value={slide.buttonBgColor || '#C6A46A'}
                          onChange={(e) => updateSlide(idx, { buttonBgColor: e.target.value })}
                          className="w-full px-2.5 py-1.5 border border-[#E9DFD0] rounded-lg bg-white uppercase font-mono text-[11px]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Button Text Color</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={slide.buttonTextColor || '#111111'}
                          onChange={(e) => updateSlide(idx, { buttonTextColor: e.target.value })}
                          className="w-9 h-9 rounded-lg border border-[#E9DFD0] p-0.5 cursor-pointer bg-white shrink-0"
                        />
                        <input
                          value={slide.buttonTextColor || '#111111'}
                          onChange={(e) => updateSlide(idx, { buttonTextColor: e.target.value })}
                          className="w-full px-2.5 py-1.5 border border-[#E9DFD0] rounded-lg bg-white uppercase font-mono text-[11px]"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer Copy & Social Media Links */}
        <div className="bg-white border border-[#E9DFD0] rounded-2xl p-6 space-y-5">
          <h2 className="font-display text-2xl font-semibold flex items-center gap-2">
            <Share2 className="w-4 h-4 text-[#C5A46D]" /> Footer Content &amp; Social Media Icons
          </h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Footer Brand Description</label>
              <textarea
                rows={2}
                value={form.footerDescription}
                onChange={(e) => setForm({ ...form, footerDescription: e.target.value })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Footer Newsletter Column Title</label>
              <input
                value={form.footerNewsletterTitle}
                onChange={(e) => setForm({ ...form, footerNewsletterTitle: e.target.value })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Footer Newsletter Description</label>
              <input
                value={form.footerNewsletterDescription}
                onChange={(e) => setForm({ ...form, footerNewsletterDescription: e.target.value })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Footer Bottom Legal / Copyright Notice</label>
              <input
                value={form.copyrightText}
                onChange={(e) => setForm({ ...form, copyrightText: e.target.value })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
          </div>

          <p className="text-[#6F675C] pt-2 border-t border-[#E9DFD0]">
            Every social media URL you enter below will automatically display its official logo icon in the storefront footer. Leave blank to hide.
          </p>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold mb-1">Instagram URL</label>
              <input
                placeholder="https://instagram.com/astarperfumes"
                value={form.socialLinks.instagram || ''}
                onChange={(e) => setForm({ ...form, socialLinks: { ...form.socialLinks, instagram: e.target.value } })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">WhatsApp Link</label>
              <input
                placeholder="https://wa.me/919999999999"
                value={form.socialLinks.whatsapp || ''}
                onChange={(e) => setForm({ ...form, socialLinks: { ...form.socialLinks, whatsapp: e.target.value } })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Facebook URL</label>
              <input
                placeholder="https://facebook.com/astarperfumes"
                value={form.socialLinks.facebook || ''}
                onChange={(e) => setForm({ ...form, socialLinks: { ...form.socialLinks, facebook: e.target.value } })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">YouTube URL</label>
              <input
                placeholder="https://youtube.com/@astarperfumes"
                value={form.socialLinks.youtube || ''}
                onChange={(e) => setForm({ ...form, socialLinks: { ...form.socialLinks, youtube: e.target.value } })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Pinterest URL</label>
              <input
                placeholder="https://pinterest.com/astarperfumes"
                value={form.socialLinks.pinterest || ''}
                onChange={(e) => setForm({ ...form, socialLinks: { ...form.socialLinks, pinterest: e.target.value } })}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-xl"
              />
            </div>
          </div>
        </div>

        <button type="submit" disabled={saving} className="w-full sm:w-auto px-7 py-3 rounded-full bg-[#171717] text-[#FAF9F6] font-semibold cursor-pointer disabled:opacity-50 text-center">
          {saving ? 'Saving...' : 'Save All Website & Footer Settings'}
        </button>
      </form>
    </div>
  );
}
