'use client';

import React from 'react';
import { Check } from 'lucide-react';
import { evaluatePasswordRules } from '@/lib/validation';

interface PasswordRulesChecklistProps {
  password: string;
  variant?: 'light' | 'dark';
}

export function PasswordRulesChecklist({ password, variant = 'light' }: PasswordRulesChecklistProps) {
  const rules = evaluatePasswordRules(password);
  const items = [
    { key: 'len', label: '6–10 chars', ok: rules.lengthOk },
    { key: 'letter', label: 'Letter (A–Z)', ok: rules.hasLetter },
    { key: 'digit', label: 'Number (0–9)', ok: rules.hasDigit },
    { key: 'at', label: 'Includes @', ok: rules.hasAt }
  ];

  const boxClass =
    variant === 'dark'
      ? 'mt-2 rounded-xl bg-[#111111] border border-[#353028] p-2.5'
      : 'mt-2 rounded-xl bg-[#F8F6F1] border border-[#E8E3DA] p-2.5';

  return (
    <div className={boxClass} aria-live="polite">
      <div className="flex items-center justify-between mb-1.5">
        <span
          className={`text-[10px] uppercase tracking-[0.14em] font-semibold ${
            variant === 'dark' ? 'text-[#A79E90]' : 'text-[#777777]'
          }`}
        >
          Password format
        </span>
        <span
          className={`text-[10px] font-medium ${
            rules.lengthOk
              ? variant === 'dark'
                ? 'text-emerald-400'
                : 'text-emerald-700'
              : variant === 'dark'
              ? 'text-[#A79E90]'
              : 'text-[#777777]'
          }`}
        >
          {password.length}/10
        </span>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {items.map((item) => (
          <div
            key={item.key}
            className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${
              item.ok
                ? variant === 'dark'
                  ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-700/50'
                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : variant === 'dark'
                ? 'bg-[#191714] text-[#8E8578] border border-[#2C2720]'
                : 'bg-white text-[#777777] border border-[#E8E3DA]'
            }`}
          >
            <span
              className={`w-3.5 h-3.5 rounded-full flex items-center justify-center shrink-0 ${
                item.ok
                  ? variant === 'dark'
                    ? 'bg-emerald-500 text-[#111111]'
                    : 'bg-emerald-600 text-white'
                  : variant === 'dark'
                  ? 'bg-[#2B2620] text-transparent'
                  : 'bg-[#EDE7DC] text-transparent'
              }`}
            >
              <Check className="w-2.5 h-2.5 stroke-[3]" />
            </span>
            <span>{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
