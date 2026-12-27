'use client';

import React, { useRef, useState } from 'react';
import { CloudUpload, Loader2, Trash2 } from 'lucide-react';
import { adminFetch } from '@/lib/adminApi';
import { useStore } from '@/context/StoreContext';

interface CloudinaryImageUploadProps {
  folder?: 'products' | 'brands' | 'variants' | 'banners';
  onUploaded: (url: string, publicId?: string) => void;
  label?: string;
  currentUrl?: string;
  onRemove?: () => void;
  removeLabel?: string;
}

export async function deleteUploadedMediaIfManaged(url?: string) {
  if (!url) return;
  const match = String(url).match(/\/api\/v1\/media\/([a-f0-9]{24})(?:\?|$)/i);
  if (!match?.[1]) return;
  await adminFetch(`/media/${match[1]}`, { method: 'DELETE' }).catch(() => {});
}

export function CloudinaryImageUpload({
  folder = 'products',
  onUploaded,
  label = 'Upload via Cloudinary',
  currentUrl = '',
  onRemove,
  removeLabel = 'Delete Photo'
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
        showToast('Image uploaded');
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

  const handleRemove = () => {
    if (currentUrl) {
      void deleteUploadedMediaIfManaged(currentUrl);
    }
    onRemove?.();
    showToast('Photo removed', 'info');
  };

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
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
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#C5A46D] bg-[#FAF9F6] text-xs font-semibold text-[#171717] hover:bg-[#E9DFD0] transition-colors disabled:opacity-50 cursor-pointer"
      >
        {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudUpload className="w-3.5 h-3.5 text-[#9E7E49]" />}
        {uploading ? 'Uploading...' : label}
      </button>
      {onRemove && Boolean(currentUrl?.trim()) && (
        <button
          type="button"
          disabled={uploading}
          onClick={handleRemove}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-red-200 bg-white text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50 cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          {removeLabel}
        </button>
      )}
    </div>
  );
}
