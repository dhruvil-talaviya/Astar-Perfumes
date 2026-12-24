import React from 'react';

export default function ProductDetailLoading() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 animate-pulse">
      <div className="h-4 w-48 bg-[#EAE5DC] rounded mb-8" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
        <div className="space-y-4">
          <div className="aspect-[4/5] rounded-2xl bg-[#EAE5DC]" />
          <div className="grid grid-cols-4 gap-2.5">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="aspect-[4/5] rounded-xl bg-[#EAE5DC]" />
            ))}
          </div>
        </div>
        <div className="space-y-5">
          <div className="h-3 w-28 bg-[#EAE5DC] rounded" />
          <div className="h-11 w-4/5 bg-[#EAE5DC] rounded" />
          <div className="flex gap-2">
            <div className="h-6 w-20 bg-[#EAE5DC] rounded-full" />
            <div className="h-6 w-24 bg-[#EAE5DC] rounded-full" />
          </div>
          <div className="h-24 w-full bg-[#EAE5DC] rounded-2xl" />
          <div className="h-14 w-full bg-[#EAE5DC] rounded-xl" />
          <div className="h-12 w-full bg-[#EAE5DC] rounded-full" />
        </div>
      </div>
    </div>
  );
}
