'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface LuxurySelectOption {
  value: string;
  label: string;
}

interface LuxurySelectProps {
  value: string;
  onChange: (value: string) => void;
  options: LuxurySelectOption[];
  placeholder?: string;
  variant?: 'pill' | 'field';
  align?: 'left' | 'right';
  className?: string;
  ariaLabel?: string;
}

export function LuxurySelect({
  value,
  onChange,
  options,
  placeholder = 'Select an option',
  variant = 'field',
  align = 'left',
  className = '',
  ariaLabel
}: LuxurySelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const triggerRadius = variant === 'pill' ? 'rounded-full px-4 py-2.5' : 'rounded-xl px-3.5 py-2.5';

  return (
    <div ref={rootRef} className={`relative inline-block text-left ${className}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
        className={`w-full flex items-center justify-between gap-3 bg-white border text-xs font-label tracking-wide text-[#111111] transition-all cursor-pointer ${triggerRadius} ${
          open ? 'border-[#C6A46A] ring-2 ring-[#C6A46A]/20' : 'border-[#E8E3DA] hover:border-[#C6A46A]'
        }`}
      >
        <span className="truncate">{selected ? selected.label : placeholder}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#777777] shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180 text-[#C6A46A]' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute z-50 mt-2 min-w-[160px] max-w-[calc(100vw-2rem)] w-full max-h-64 overflow-y-auto rounded-2xl bg-white border border-[#E8E3DA] p-1.5 shadow-[0_24px_48px_-16px_rgba(17,17,17,0.16)] ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-xs font-sans text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#111111] text-white font-medium'
                    : 'text-[#111111] hover:bg-[#F8F6F1] hover:text-[#111111]'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && <Check className="w-3.5 h-3.5 text-[#C6A46A] shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
