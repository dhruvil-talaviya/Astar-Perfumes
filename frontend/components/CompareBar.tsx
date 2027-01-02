'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { GitCompare, X } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { formatINR } from '@/lib/format';
import { getHdImageUrl, PRODUCT_IMAGE_FALLBACK } from '@/lib/imageUrl';

export function CompareBar() {
  const { compareList, toggleCompare, clearCompare } = useStore();
  const [modalOpen, setModalOpen] = useState(false);

  if (compareList.length === 0) return null;

  return (
    <>
      <div className="fixed bottom-4 left-4 right-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-40 bg-[#111111] text-[#F8F6F1] border border-[#C6A46A] rounded-2xl sm:rounded-full px-4 sm:px-5 py-2.5 shadow-2xl flex flex-wrap items-center justify-between sm:justify-center gap-2.5 sm:gap-4 max-w-xl">
        <div className="flex items-center gap-2 text-xs">
          <GitCompare className="w-4 h-4 text-[#C6A46A] shrink-0" />
          <span>{compareList.length} selected</span>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="px-3.5 py-1.5 rounded-full bg-[#C6A46A] text-[#111111] text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            Compare Now
          </button>
          <button type="button" onClick={clearCompare} className="text-xs text-[#B8B0A4] hover:text-white cursor-pointer">
            Clear
          </button>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 sm:p-4" onClick={() => setModalOpen(false)}>
          <div
            className="bg-[#F8F6F1] border border-[#E8E3DA] rounded-2xl max-w-4xl w-full max-h-[85vh] overflow-auto p-4 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-display text-2xl font-semibold">Fragrance Comparison</h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {compareList.map((p) => (
                <div key={p._id} className="bg-white border border-[#E9DFD0] rounded-xl p-4 relative">
                  <button
                    type="button"
                    onClick={() => toggleCompare(p)}
                    className="absolute top-3 right-3 text-[#777] hover:text-[#171717]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <img
                    src={getHdImageUrl(p.images?.[0]?.url, PRODUCT_IMAGE_FALLBACK)}
                    alt={p.name}
                    width={224}
                    height={288}
                    loading="lazy"
                    decoding="async"
                    className="w-28 h-36 object-contain p-1 bg-[#F8F6F1] mx-auto rounded-lg mb-3"
                  />
                  <p className="text-[11px] uppercase tracking-widest text-[#9E7E49]">{p.brand?.name}</p>
                  <Link href={`/product/${p.slug}`} onClick={() => setModalOpen(false)} className="font-display text-lg font-semibold block mb-2">
                    {p.name}
                  </Link>
                  <dl className="space-y-1.5 text-xs text-[#444]">
                    <div><dt className="font-semibold inline">Price: </dt><dd className="inline">{formatINR(p.minPrice)} – {formatINR(p.maxPrice)}</dd></div>
                    <div><dt className="font-semibold inline">Family: </dt><dd className="inline">{p.fragranceFamily}</dd></div>
                    <div><dt className="font-semibold inline">Concentration: </dt><dd className="inline">{p.concentration}</dd></div>
                    <div><dt className="font-semibold inline">Longevity: </dt><dd className="inline">{p.longevity || '8–10 Hours'}</dd></div>
                    <div><dt className="font-semibold inline">Top Notes: </dt><dd className="inline">{(p.topNotes || []).join(', ')}</dd></div>
                    <div><dt className="font-semibold inline">Base Notes: </dt><dd className="inline">{(p.baseNotes || []).join(', ')}</dd></div>
                    <div><dt className="font-semibold inline">Sizes: </dt><dd className="inline">{(p.variants || []).map((v) => v.sizeLabel).join(', ')}</dd></div>
                  </dl>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
