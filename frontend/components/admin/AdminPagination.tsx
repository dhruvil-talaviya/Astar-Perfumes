'use client';

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { LuxurySelect } from '@/components/ui/LuxurySelect';

interface AdminPaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
  limit: number;
  onPageChange: (page: number) => void;
  onLimitChange?: (limit: number) => void;
  itemLabel?: string;
}

function getVisiblePages(current: number, total: number): Array<number | '...'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | '...'> = [1];
  if (current > 3) pages.push('...');
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let i = start; i <= end; i += 1) {
    pages.push(i);
  }
  if (current < total - 2) pages.push('...');
  pages.push(total);
  return pages;
}

export function AdminPagination({
  page,
  totalPages,
  totalItems,
  limit,
  onPageChange,
  onLimitChange,
  itemLabel = 'records'
}: AdminPaginationProps) {
  const safeTotalPages = Math.max(1, totalPages || 1);
  const safePage = Math.min(Math.max(1, page || 1), safeTotalPages);
  const start = totalItems === 0 ? 0 : (safePage - 1) * limit + 1;
  const end = Math.min(totalItems, safePage * limit);

  if (totalItems === 0 && !onLimitChange) return null;

  const visible = getVisiblePages(safePage, safeTotalPages);

  return (
    <div className="bg-white border border-[#E8E3DA] rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
      <div className="flex flex-wrap items-center gap-3 text-[#6F675C]">
        <span>
          Showing <strong className="text-[#111111]">{start}–{end}</strong> of{' '}
          <strong className="text-[#111111]">{totalItems}</strong> {itemLabel}
        </span>

        {onLimitChange && (
          <div className="flex items-center gap-2">
            <span>Rows:</span>
            <LuxurySelect
              value={String(limit)}
              onChange={(val) => onLimitChange(Number(val))}
              className="min-w-[82px]"
              ariaLabel={`Rows per page for ${itemLabel}`}
              options={[
                { value: '10', label: '10' },
                { value: '20', label: '20' },
                { value: '50', label: '50' }
              ]}
            />
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5 flex-wrap">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          aria-label="Previous page"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E8E3DA] bg-white text-[#111111] hover:border-[#C6A46A] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Prev</span>
        </button>

        {visible.map((entry, idx) =>
          entry === '...' ? (
            <span key={`dots-${idx}`} className="px-2 text-[#888]">
              ...
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              onClick={() => onPageChange(entry)}
              className={`min-w-[30px] h-[30px] px-2 rounded-lg font-medium transition-colors cursor-pointer ${
                entry === safePage
                  ? 'bg-[#111111] text-[#C6A46A] font-semibold'
                  : 'border border-[#E8E3DA] bg-white text-[#111111] hover:border-[#C6A46A]'
              }`}
            >
              {entry}
            </button>
          )
        )}

        <button
          type="button"
          disabled={safePage >= safeTotalPages}
          onClick={() => onPageChange(safePage + 1)}
          aria-label="Next page"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E8E3DA] bg-white text-[#111111] hover:border-[#C6A46A] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
