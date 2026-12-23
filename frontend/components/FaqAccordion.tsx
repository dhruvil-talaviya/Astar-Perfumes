'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';

export interface FaqItem {
  category: 'Authenticity & Sizing' | 'Orders & Shipping' | 'Payments & Claims';
  q: string;
  a: string;
}

const CATEGORIES = ['All', 'Authenticity & Sizing', 'Orders & Shipping', 'Payments & Claims'] as const;

export function FaqAccordion({ items }: { items: FaqItem[] }) {
  const [selectedCategory, setSelectedCategory] = useState<(typeof CATEGORIES)[number]>('All');
  const [openQuestion, setOpenQuestion] = useState<string | null>(items[0]?.q ?? null);

  const visible =
    selectedCategory === 'All' ? items : items.filter((item) => item.category === selectedCategory);

  return (
    <div className="space-y-8">
      {/* Category Filter Pills */}
      <div className="flex flex-wrap justify-center gap-2">
        {CATEGORIES.map((category) => {
          const active = selectedCategory === category;
          return (
            <button
              key={category}
              type="button"
              onClick={() => setSelectedCategory(category)}
              className={`px-4 py-2 rounded-full font-label text-[10px] sm:text-[11px] uppercase tracking-[0.16em] font-medium border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#111111] text-white border-[#111111]'
                  : 'bg-white text-[#777777] border-[#E8E3DA] hover:border-[#C6A46A] hover:text-[#111111]'
              }`}
            >
              {category}
            </button>
          );
        })}
      </div>

      {/* Accordion List */}
      <div className="space-y-3">
        {visible.map((item) => {
          const isOpen = openQuestion === item.q;
          return (
            <div
              key={item.q}
              className={`bg-white border rounded-2xl transition-colors ${
                isOpen ? 'border-[#C6A46A] shadow-[0_12px_32px_-20px_rgba(17,17,17,0.2)]' : 'border-[#E8E3DA]'
              }`}
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenQuestion(isOpen ? null : item.q)}
                className="w-full px-5 sm:px-7 py-5 text-left flex items-center justify-between gap-4 cursor-pointer"
              >
                <div>
                  <span className="block font-label text-[9px] uppercase tracking-[0.2em] text-[#C6A46A] font-medium mb-1">
                    {item.category}
                  </span>
                  <h2 className="font-display text-xl sm:text-2xl font-normal text-[#111111] leading-snug">
                    {item.q}
                  </h2>
                </div>
                <span
                  className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition-transform duration-200 ${
                    isOpen
                      ? 'bg-[#111111] text-[#C6A46A] border-[#111111] rotate-180'
                      : 'bg-[#F8F6F1] text-[#777777] border-[#E8E3DA]'
                  }`}
                >
                  <ChevronDown className="w-4 h-4" />
                </span>
              </button>
              {isOpen && (
                <div className="px-5 sm:px-7 pb-6 pt-0">
                  <div className="border-t border-[#F1EDE5] pt-4 text-sm text-[#555555] leading-relaxed">
                    {item.a}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Concierge Link */}
      <div className="text-center pt-2 text-xs text-[#777777]">
        Still have a question?{' '}
        <Link href="/contact" className="text-[#111111] font-semibold underline hover:text-[#C6A46A]">
          Contact Concierge
        </Link>
      </div>
    </div>
  );
}
