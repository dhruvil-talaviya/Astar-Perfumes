'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, GitCompare, ShoppingBag } from 'lucide-react';
import type { Product } from '@/types';
import { formatINR } from '@/lib/format';
import { useStore } from '@/context/StoreContext';
import { getHdImageUrl } from '@/lib/imageUrl';

export function ProductCard({ product, priority = false }: { product: Product; priority?: boolean }) {
  const { addToCart, compareList, toggleCompare } = useStore();
  const variants = product.variants || [];
  const defaultIdx = Math.max(0, variants.findIndex((v) => v.stockQuantity > 0));
  const [selectedIdx, setSelectedIdx] = useState(defaultIdx);
  const [justAdded, setJustAdded] = useState(false);
  const addedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
    };
  }, []);

  const selected = variants[selectedIdx] || variants[0];
  const isCompared = compareList.some((p) => p._id === product._id);
  const imageUrl = getHdImageUrl(
    product.images?.[0]?.url || selected?.images?.[0]?.url,
    '/brand/hero-mobile-1-astar.jpg'
  );

  const notesPreview = [...(product.topNotes || []).slice(0, 2), ...(product.heartNotes || []).slice(0, 1)]
    .filter(Boolean)
    .join(' • ');

  const handleAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!selected || selected.stockQuantity <= 0) return;
    setJustAdded(true);
    if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
    addedTimerRef.current = setTimeout(() => setJustAdded(false), 900);
    addToCart(product._id, selected._id, 1, { product, variant: selected }).catch(() => {
      setJustAdded(false);
    });
  };

  return (
    <article className="luxury-card rounded-xl sm:rounded-2xl overflow-hidden flex flex-col justify-between group">
      <div>
        {/* Perfume Image Canvas */}
        <div className="relative aspect-[4/5] bg-white border-b border-[#F0ECE4] overflow-hidden">
          {/* Fixed-position Single-Row Top Action & Badge Strip */}
          <div className="pointer-events-none absolute top-2 inset-x-2 sm:top-3 sm:inset-x-3.5 z-10 flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1 flex-nowrap min-w-0">
              {product.isBestSeller && (
                <span className="px-1.5 sm:px-2 py-0.5 rounded-full bg-[#111111] text-white font-label text-[7.5px] sm:text-[9px] font-medium uppercase tracking-[0.08em] sm:tracking-[0.14em] whitespace-nowrap">
                  Signature
                </span>
              )}
              {product.isNewArrival && (
                <span className="px-1.5 sm:px-2 py-0.5 rounded-full bg-[#C6A46A] text-[#111111] font-label text-[7.5px] sm:text-[9px] font-semibold uppercase tracking-[0.08em] sm:tracking-[0.14em] whitespace-nowrap">
                  New
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => toggleCompare(product)}
              aria-label="Compare fragrance"
              title="Compare fragrance"
              className={`pointer-events-auto w-7 h-7 sm:w-8 sm:h-8 rounded-full border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                isCompared
                  ? 'bg-[#C6A46A] text-[#111111] border-[#C6A46A]'
                  : 'bg-[#FAF9F6] text-[#111111] border-[#E8E3DA] hover:border-[#C6A46A]'
              }`}
            >
              <GitCompare className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </button>
          </div>

          <Link
            href={`/product/${product.slug}`}
            className="w-full h-full flex items-center justify-center px-3 pt-9 pb-2.5 sm:px-5 sm:pt-11 sm:pb-4 overflow-hidden"
          >
            <img
              src={imageUrl}
              alt={product.name}
              width={800}
              height={1000}
              loading={priority ? 'eager' : 'lazy'}
              fetchPriority={priority ? 'high' : 'auto'}
              decoding="async"
              onError={(e) => {
                const img = e.currentTarget;
                if (img.dataset.retried !== '1' && imageUrl.includes('/api/v1/media/')) {
                  img.dataset.retried = '1';
                  setTimeout(() => {
                    img.src = `${imageUrl}${imageUrl.includes('?') ? '&' : '?'}r=1`;
                  }, 900);
                  return;
                }
                img.onerror = null;
                img.src = '/brand/hero-mobile-1-astar.jpg';
              }}
              className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-500"
            />
          </Link>
        </div>

        {/* Editorial Card Copy */}
        <div className="px-2.5 sm:px-5 pt-2.5 sm:pt-4 pb-2 sm:pb-3">
          <div className="flex items-center justify-between gap-1.5 mb-1">
            <Link
              href={`/brands/${product.brand?.slug || ''}`}
              className="font-label text-[9px] sm:text-[10px] uppercase tracking-[0.14em] sm:tracking-[0.18em] text-[#8A6A34] font-semibold hover:underline truncate"
            >
              {product.brand?.name || 'ASTAR'}
            </Link>
            <span className="hidden sm:inline font-label text-[10px] uppercase tracking-[0.12em] text-[#5E5E5E] shrink-0">
              {product.gender} • {product.fragranceFamily}
            </span>
          </div>

          <Link href={`/product/${product.slug}`} className="block">
            <h3 className="font-display text-sm sm:text-xl font-medium text-[#111111] leading-snug line-clamp-1 group-hover:text-[#9E7E49] transition-colors">
              {product.name}
            </h3>
          </Link>

          {/* Fragrance Notes Line */}
          {notesPreview && (
            <p className="text-[11px] sm:text-xs text-[#5E5E5E] line-clamp-1 mt-0.5 sm:mt-1">
              <span className="hidden sm:inline font-label text-[10px] uppercase tracking-wider text-[#111111]/70 mr-1">
                Notes:
              </span>
              {notesPreview}
            </p>
          )}

          {/* Available Sizes (60ml / 100ml) */}
          {variants.length > 0 && (
            <div className="flex flex-wrap gap-1 sm:gap-1.5 mt-2 sm:mt-3.5">
              {variants.map((v, idx) => (
                <button
                  key={v._id}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full font-label text-[9px] sm:text-[10px] tracking-wider border transition-colors cursor-pointer ${
                    idx === selectedIdx
                      ? 'bg-[#111111] text-white border-[#111111]'
                      : 'bg-[#F8F6F1] text-[#111111] border-[#E8E3DA] hover:border-[#C6A46A]'
                  } ${v.stockQuantity === 0 ? 'opacity-40 line-through' : ''}`}
                >
                  {v.sizeLabel}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Price & Quick Add to Bag */}
      <div className="px-2.5 sm:px-5 pb-3 sm:pb-5 pt-2 sm:pt-3 border-t border-[#F0ECE4] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="min-w-0">
          {selected ? (
            <div className="flex flex-wrap items-baseline gap-1.5">
              <span className="text-sm sm:text-base font-medium text-[#111111]">{formatINR(selected.sellingPrice)}</span>
              {selected.mrp > selected.sellingPrice && (
                <span className="text-[10px] sm:text-xs text-[#5E5E5E] line-through">{formatINR(selected.mrp)}</span>
              )}
              {selected.discountPercent > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-[#FAF3E6] border border-[#E6D6B8] font-label text-[8px] sm:text-[9px] font-semibold text-[#8A6A34] tracking-wider">
                  {selected.discountPercent}% OFF
                </span>
              )}
            </div>
          ) : (
            <span className="text-xs text-[#5E5E5E]">Unavailable</span>
          )}
          {selected && selected.stockQuantity <= 5 && selected.stockQuantity > 0 && (
            <p className="font-label text-[9px] sm:text-[10px] text-[#8A6A34] font-medium mt-0.5">Only {selected.stockQuantity} left</p>
          )}
        </div>

        <button
          type="button"
          disabled={!selected || selected.stockQuantity <= 0}
          onClick={handleAdd}
          className={`w-full sm:w-auto min-w-[104px] h-[34px] inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 sm:px-4 rounded-full font-label text-[9px] sm:text-[10px] font-medium uppercase tracking-[0.12em] sm:tracking-[0.14em] transition-all duration-150 active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0 ${
            justAdded
              ? 'bg-[#C6A46A] text-[#111111]'
              : 'bg-[#111111] text-white hover:bg-[#C6A46A] hover:text-[#111111]'
          }`}
        >
          {justAdded ? (
            <>
              <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              Added
            </>
          ) : (
            <>
              <ShoppingBag className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              {!selected || selected.stockQuantity <= 0 ? 'Sold Out' : 'Add to Bag'}
            </>
          )}
        </button>
      </div>
    </article>
  );
}
