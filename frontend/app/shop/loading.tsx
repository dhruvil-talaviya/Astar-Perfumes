import React from 'react';

export default function ShopLoading() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 animate-pulse">
      <div className="border-b border-[#E9DFD0] pb-6 mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="h-3 w-40 bg-[#EAE5DC] rounded" />
          <div className="h-10 w-64 bg-[#EAE5DC] rounded" />
          <div className="h-4 w-80 max-w-full bg-[#EAE5DC] rounded" />
        </div>
        <div className="h-10 w-44 bg-[#EAE5DC] rounded-full" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        <div className="hidden lg:block bg-white border border-[#E9DFD0] rounded-2xl p-5 h-96" />
        <div className="lg:col-span-3 grid grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="bg-white border border-[#E8E3DA] rounded-2xl overflow-hidden">
              <div className="aspect-[4/5] bg-[#EAE5DC]" />
              <div className="p-4 space-y-2.5">
                <div className="h-3 w-20 bg-[#EAE5DC] rounded" />
                <div className="h-5 w-4/5 bg-[#EAE5DC] rounded" />
                <div className="h-9 w-full bg-[#EAE5DC] rounded-lg mt-2" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
