'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { INDIAN_CITIES_BY_STATE } from '@/lib/indiaLocations';

interface IndianCityInputProps {
  stateName: string;
  value: string;
  onChange: (city: string) => void;
  placeholder?: string;
  required?: boolean;
  className?: string;
}

const MAX_RENDERED_CITIES = 150;

export function IndianCityInput({
  stateName,
  value,
  onChange,
  placeholder = 'Select or type city',
  required = false,
  className = ''
}: IndianCityInputProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const stateCities = useMemo(() => {
    const base = INDIAN_CITIES_BY_STATE[stateName] || [];
    const current = value.trim();
    if (current && stateName && !base.some((c) => c.toLowerCase() === current.toLowerCase())) {
      return [current, ...base];
    }
    return base;
  }, [stateName, value]);

  const filteredCities = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return stateCities;
    return stateCities.filter((city) => city.toLowerCase().includes(q));
  }, [stateCities, value]);

  const visibleCities = useMemo(
    () => filteredCities.slice(0, MAX_RENDERED_CITIES),
    [filteredCities]
  );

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

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <div className="relative">
        <input
          type="text"
          required={required}
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            if (!open) setOpen(true);
          }}
          placeholder={stateName ? placeholder : 'Select state or enter pincode'}
          className="w-full pl-3.5 pr-9 py-2.5 border border-[#E8E3DA] rounded-xl text-sm bg-white text-[#111111] placeholder-[#999999] focus:outline-none focus:border-[#C6A46A]"
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label="Toggle city suggestions"
          onClick={() => setOpen((v) => !v)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#777777] hover:text-[#111111] cursor-pointer"
        >
          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${open ? 'rotate-180 text-[#C6A46A]' : ''}`} />
        </button>
      </div>

      {open && stateCities.length > 0 && (
        <div
          role="listbox"
          className="absolute z-50 mt-2 w-full max-h-60 overflow-y-auto rounded-2xl bg-white border border-[#E8E3DA] p-1.5 shadow-[0_24px_48px_-16px_rgba(17,17,17,0.18)]"
        >
          <div className="px-3 py-1 text-[10px] uppercase tracking-[0.14em] text-[#8A6A34] font-semibold border-b border-[#F2ECE1] mb-1">
            {stateCities.length} cities in {stateName}
          </div>
          {visibleCities.length === 0 ? (
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-full text-left px-3 py-2 rounded-xl text-xs text-[#6F675C]"
            >
              Using &ldquo;{value.trim()}&rdquo;
            </button>
          ) : (
            visibleCities.map((city) => {
              const active = city.toLowerCase() === value.trim().toLowerCase();
              return (
                <button
                  key={city}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    onChange(city);
                    setOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#111111] text-white'
                      : 'text-[#111111] hover:bg-[#F8F6F1]'
                  }`}
                >
                  {city}
                </button>
              );
            })
          )}
          {filteredCities.length > MAX_RENDERED_CITIES && (
            <p className="px-3 py-1.5 text-[10px] text-[#777777]">
              Showing {MAX_RENDERED_CITIES} of {filteredCities.length} cities — type to filter faster
            </p>
          )}
        </div>
      )}
    </div>
  );
}
