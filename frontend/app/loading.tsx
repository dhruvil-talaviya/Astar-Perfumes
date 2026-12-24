import React from 'react';

export default function RootLoading() {
  return (
    <div className="min-h-[70vh] bg-[#F8F6F1] animate-pulse">
      <div className="w-full h-[64vh] min-h-[380px] bg-[#EAE5DC]" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="h-7 w-56 bg-[#EAE5DC] rounded mb-3 mx-auto" />
        <div className="h-4 w-80 bg-[#EAE5DC] rounded mb-10 mx-auto" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="bg-white border border-[#E8E3DA] rounded-2xl overflow-hidden">
              <div className="aspect-[4/5] bg-[#EAE5DC]" />
              <div className="p-4 space-y-2.5">
                <div className="h-3 w-20 bg-[#EAE5DC] rounded" />
                <div className="h-5 w-4/5 bg-[#EAE5DC] rounded" />
                <div className="h-8 w-full bg-[#EAE5DC] rounded-lg mt-3" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
