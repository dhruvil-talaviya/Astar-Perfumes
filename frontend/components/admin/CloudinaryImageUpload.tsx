'use client';

import React, { useRef, useState } from 'react';
import { CloudUpload, Loader2 } from 'lucide-react';
import { adminFetch } from '@/lib/adminApi';
import { useStore } from '@/context/StoreContext';

interface CloudinaryImageUploadProps {
  folder?: 'products' | 'brands' | 'variants' | 'banners';
  onUploaded: (url: string, publicId?: string) => void;
  label?: string;
}

export function CloudinaryImageUpload({
  folder = 'products',
  onUploaded,
  label = 'Upload via Cloudinary'
}: CloudinaryImageUploadProps) {
  const { showToast } = useStore();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploading(true);
      const fd = new FormData();
      fd.append('image', file);
      const res = await adminFetch<{ data: { url: string; publicId: string } }>(
        `/media/upload?folder=${folder}`,
        { method: 'POST', body: fd }
      );
      if (res?.data?.url) {
        onUploaded(res.data.url, res.data.publicId);
        showToast('Image uploaded to Cloudinary');
      }
    } catch (err: any) {
      if (err.code === 'CLOUDINARY_UNCONFIGURED') {
        showToast(
          'Cloudinary keys (CLOUDINARY_CLOUD_NAME, API_KEY, API_SECRET) are not configured in backend/.env yet.',
          'info'
        );
      } else {
        showToast(err.message || 'Upload failed', 'error');
      }
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleFile}
        className="hidden"
      />
      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#C5A46D] bg-[#FAF9F6] text-xs font-semibold text-[#171717] hover:bg-[#E9DFD0] transition-colors disabled:opacity-50"
      >
        {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudUpload className="w-3.5 h-3.5 text-[#9E7E49]" />}
        {uploading ? 'Uploading...' : label}
      </button>
    </>
  );
}
