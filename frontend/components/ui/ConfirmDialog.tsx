'use client';

import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { ButtonSpinner } from '@/components/ui/ButtonSpinner';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning';
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  variant = 'danger',
  loading = false,
  onConfirm,
  onCancel
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, loading, onCancel]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[80] bg-[#111111]/60 backdrop-blur-[3px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          onClick={() => !loading && onCancel()}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md bg-white border border-[#E8E3DA] rounded-[24px] p-6 sm:p-7 shadow-[0_24px_70px_-12px_rgba(17,17,17,0.45)]"
          >
            <button
              type="button"
              disabled={loading}
              onClick={onCancel}
              aria-label="Close confirmation dialog"
              className="absolute top-4 right-4 p-1.5 rounded-full text-[#777777] hover:text-[#111111] hover:bg-[#F8F6F1] transition-colors cursor-pointer disabled:opacity-40"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-3.5">
              <div
                className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 border ${
                  variant === 'danger'
                    ? 'bg-red-50 border-red-200 text-red-600'
                    : 'bg-amber-50 border-amber-200 text-amber-700'
                }`}
              >
                {variant === 'danger' ? <Trash2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
              </div>
              <div className="min-w-0 flex-1 pr-4">
                <p className="font-label text-[10px] uppercase tracking-[0.22em] text-[#C6A46A] font-semibold">
                  Confirm Action
                </p>
                <h2 id="confirm-dialog-title" className="font-display text-2xl font-normal text-[#111111] mt-0.5 leading-snug">
                  {title}
                </h2>
                <p className="text-xs sm:text-sm text-[#555555] mt-2 leading-relaxed">{description}</p>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={onCancel}
                className="w-full sm:w-auto px-5 py-2.5 rounded-full border border-[#E8E3DA] bg-[#FAF9F6] text-xs font-semibold text-[#111111] hover:border-[#111111] transition-colors cursor-pointer disabled:opacity-50"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={onConfirm}
                className={`w-full sm:w-auto min-w-[110px] h-[38px] px-5 rounded-full text-xs font-semibold text-white transition-colors flex items-center justify-center cursor-pointer disabled:opacity-70 ${
                  variant === 'danger'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-[#111111] hover:bg-[#C6A46A] hover:text-[#111111]'
                }`}
              >
                {loading ? <ButtonSpinner className="w-3.5 h-3.5" /> : confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
