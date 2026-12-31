'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Filter, SlidersHorizontal, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import type { Brand, Product } from '@/types';
import { ProductCard } from '@/components/ProductCard';
import { useStore } from '@/context/StoreContext';
import { LuxurySelect } from '@/components/ui/LuxurySelect';

interface CatalogExplorerProps {
  title: string;
  subtitle?: string;
  presetGender?: 'men' | 'women' | 'unisex';
  presetBestSeller?: boolean;
  presetNewArrival?: boolean;
  presetBrandSlug?: string;
  initialFragranceFamily?: string;
  initialBrand?: string;
  initialGender?: string;
  initialSize?: string;
  initialSort?: string;
  initialMinPrice?: string;
  initialMaxPrice?: string;
  initialInStock?: boolean;
  initialDiscountOnly?: boolean;
  initialNewArrivalsOnly?: boolean;
  syncUrl?: boolean;
  initialSearch?: string;
  initialProducts?: Product[];
  initialBrands?: Brand[];
  initialTotal?: number;
  initialTotalPages?: number;
}

const SIZES = ['30ml', '50ml', '60ml', '100ml', '200ml'];
const FAMILIES = ['Woody', 'Floral', 'Oriental', 'Oud', 'Citrus', 'Aquatic', 'Amber', 'Spicy', 'Gourmand'];

export function CatalogExplorer({
  title,
  subtitle,
  presetGender,
  presetBestSeller,
  presetNewArrival,
  presetBrandSlug,
  initialFragranceFamily = '',
  initialBrand = '',
  initialGender = '',
  initialSize = '',
  initialSort = 'popular',
  initialMinPrice = '',
  initialMaxPrice = '',
  initialInStock = false,
  initialDiscountOnly = false,
  initialNewArrivalsOnly = false,
  syncUrl = false,
  initialSearch = '',
  initialProducts,
  initialBrands,
  initialTotal,
  initialTotalPages
}: CatalogExplorerProps) {
  const { recentlyViewed } = useStore();
  const hasHydratedData = Array.isArray(initialProducts) && initialProducts.length > 0;
  const initialQuerySignature = JSON.stringify({
    brand: presetBrandSlug || initialBrand || '',
    gender: presetGender || initialGender || '',
    family: initialFragranceFamily || '',
    size: initialSize || '',
    minPrice: initialMinPrice || '',
    maxPrice: initialMaxPrice || '',
    inStock: Boolean(initialInStock),
    discountOnly: Boolean(initialDiscountOnly),
    newArrivalsOnly: Boolean(presetNewArrival || initialNewArrivalsOnly),
    search: initialSearch || '',
    sort: initialSort || 'popular',
    page: 1
  });
  const skipSignatureRef = useRef<string | null>(hasHydratedData ? initialQuerySignature : null);

  const [products, setProducts] = useState<Product[]>(initialProducts || []);
  const [brands, setBrands] = useState<Brand[]>(initialBrands || []);
  const [loading, setLoading] = useState(!hasHydratedData);
  const [loadError, setLoadError] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [selectedBrand, setSelectedBrand] = useState(presetBrandSlug || initialBrand || '');
  const [selectedGender, setSelectedGender] = useState(presetGender || initialGender || '');
  const [selectedFamily, setSelectedFamily] = useState(initialFragranceFamily || '');
  const [selectedSize, setSelectedSize] = useState(initialSize || '');
  const [minPrice, setMinPrice] = useState(initialMinPrice || '');
  const [maxPrice, setMaxPrice] = useState(initialMaxPrice || '');
  const [debouncedMinPrice, setDebouncedMinPrice] = useState(initialMinPrice || '');
  const [debouncedMaxPrice, setDebouncedMaxPrice] = useState(initialMaxPrice || '');
  const [inStockOnly, setInStockOnly] = useState(Boolean(initialInStock));
  const [discountOnly, setDiscountOnly] = useState(Boolean(initialDiscountOnly));
  const [newArrivalsOnly, setNewArrivalsOnly] = useState(Boolean(presetNewArrival || initialNewArrivalsOnly));
  const [sort, setSort] = useState(initialSort || 'popular');
  const [search, setSearch] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(initialTotalPages || 1);
  const [total, setTotal] = useState(initialTotal ?? (initialProducts?.length || 0));

  useEffect(() => {
    setSearch(initialSearch);
    setDebouncedSearch(initialSearch);
  }, [initialSearch]);

  useEffect(() => {
    setSelectedFamily(initialFragranceFamily || '');
    if (!presetBrandSlug) setSelectedBrand(initialBrand || '');
    if (!presetGender) setSelectedGender(initialGender || '');
    setSelectedSize(initialSize || '');
    setMinPrice(initialMinPrice || '');
    setMaxPrice(initialMaxPrice || '');
    setDebouncedMinPrice(initialMinPrice || '');
    setDebouncedMaxPrice(initialMaxPrice || '');
    setInStockOnly(Boolean(initialInStock));
    setDiscountOnly(Boolean(initialDiscountOnly));
    if (!presetNewArrival) setNewArrivalsOnly(Boolean(initialNewArrivalsOnly));
    setSort(initialSort || 'popular');
    setPage(1);
  }, [
    initialFragranceFamily,
    initialBrand,
    initialGender,
    initialSize,
    initialMinPrice,
    initialMaxPrice,
    initialInStock,
    initialDiscountOnly,
    initialNewArrivalsOnly,
    initialSort,
    presetBrandSlug,
    presetGender,
    presetNewArrival
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setDebouncedMinPrice(minPrice);
      setDebouncedMaxPrice(maxPrice);
    }, 250);
    return () => clearTimeout(timer);
  }, [search, minPrice, maxPrice]);

  useEffect(() => {
    if (initialBrands && initialBrands.length > 0) return;
    apiFetch<{ data: Brand[] }>('/brands')
      .then((res) => setBrands(res.data || []))
      .catch(() => {});
  }, [initialBrands]);

  const loadProducts = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError('');
      const params = new URLSearchParams();
      if (selectedBrand) params.set('brand', selectedBrand);
      if (selectedGender) params.set('gender', selectedGender);
      if (selectedFamily) params.set('fragranceFamily', selectedFamily);
      if (selectedSize) params.set('size', selectedSize);
      if (debouncedMinPrice) params.set('minPrice', debouncedMinPrice);
      if (debouncedMaxPrice) params.set('maxPrice', debouncedMaxPrice);
      if (inStockOnly) params.set('inStock', 'true');
      if (discountOnly) params.set('hasDiscount', 'true');
      if (presetBestSeller) params.set('isBestSeller', 'true');
      if (presetNewArrival || newArrivalsOnly) params.set('isNewArrival', 'true');
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
      params.set('sort', sort);
      params.set('page', String(page));
      params.set('limit', '12');

      const res = await apiFetch<{
        data: { items: Product[]; pagination: { total: number; totalPages: number } };
      }>(`/products?${params.toString()}`);

      setProducts(res.data?.items || []);
      setTotal(res.data?.pagination?.total || 0);
      setTotalPages(res.data?.pagination?.totalPages || 1);
    } catch (err: any) {
      setProducts([]);
      setLoadError(err?.message || 'Unable to connect to store server.');
    } finally {
      setLoading(false);
    }
  }, [
    selectedBrand,
    selectedGender,
    selectedFamily,
    selectedSize,
    debouncedMinPrice,
    debouncedMaxPrice,
    inStockOnly,
    discountOnly,
    presetBestSeller,
    presetNewArrival,
    newArrivalsOnly,
    debouncedSearch,
    sort,
    page
  ]);

  useEffect(() => {
    const currentSignature = JSON.stringify({
      brand: selectedBrand || '',
      gender: selectedGender || '',
      family: selectedFamily || '',
      size: selectedSize || '',
      minPrice: debouncedMinPrice || '',
      maxPrice: debouncedMaxPrice || '',
      inStock: Boolean(inStockOnly),
      discountOnly: Boolean(discountOnly),
      newArrivalsOnly: Boolean(presetNewArrival || newArrivalsOnly),
      search: debouncedSearch || '',
      sort: sort || 'popular',
      page
    });

    if (syncUrl && typeof window !== 'undefined') {
      const nextParams = new URLSearchParams();
      if (selectedFamily) nextParams.set('fragranceFamily', selectedFamily);
      if (selectedBrand && !presetBrandSlug) nextParams.set('brand', selectedBrand);
      if (selectedGender && !presetGender) nextParams.set('gender', selectedGender);
      if (selectedSize) nextParams.set('size', selectedSize);
      if (debouncedMinPrice) nextParams.set('minPrice', debouncedMinPrice);
      if (debouncedMaxPrice) nextParams.set('maxPrice', debouncedMaxPrice);
      if (inStockOnly) nextParams.set('inStock', 'true');
      if (discountOnly) nextParams.set('hasDiscount', 'true');
      if (newArrivalsOnly && !presetNewArrival) nextParams.set('isNewArrival', 'true');
      if (debouncedSearch.trim()) nextParams.set('search', debouncedSearch.trim());
      if (sort && sort !== 'popular') nextParams.set('sort', sort);
      const qs = nextParams.toString();
      const targetUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
      window.history.replaceState(null, '', targetUrl);
    }

    if (skipSignatureRef.current && skipSignatureRef.current === currentSignature) {
      skipSignatureRef.current = null;
      return;
    }
    skipSignatureRef.current = null;
    loadProducts();
  }, [
    loadProducts,
    selectedBrand,
    selectedGender,
    selectedFamily,
    selectedSize,
    debouncedMinPrice,
    debouncedMaxPrice,
    inStockOnly,
    discountOnly,
    presetNewArrival,
    newArrivalsOnly,
    debouncedSearch,
    sort,
    page,
    syncUrl,
    presetBrandSlug,
    presetGender
  ]);

  const resetFilters = () => {
    if (!presetBrandSlug) setSelectedBrand('');
    if (!presetGender) setSelectedGender('');
    setSelectedFamily('');
    setSelectedSize('');
    setMinPrice('');
    setMaxPrice('');
    setInStockOnly(false);
    setDiscountOnly(false);
    if (!presetNewArrival) setNewArrivalsOnly(false);
    setSearch('');
    setPage(1);
  };

  const FilterPanel = (
    <div className="space-y-6 text-sm">
      <div className="flex items-center justify-between">
        <span className="font-label text-[11px] uppercase tracking-[0.2em] font-medium text-[#111111] flex items-center gap-1.5">
          <Filter className="w-3.5 h-3.5 text-[#C6A46A]" /> Refine
        </span>
        <button type="button" onClick={resetFilters} className="text-xs text-[#777] underline hover:text-[#171717]">
          Reset
        </button>
      </div>

      {!presetBrandSlug && (
        <div>
          <label className="block text-xs uppercase tracking-widest font-semibold mb-2">Brand</label>
          <LuxurySelect
            value={selectedBrand}
            onChange={(val) => {
              setSelectedBrand(val);
              setPage(1);
            }}
            options={[
              { value: '', label: 'All Brands' },
              ...brands.map((b) => ({ value: b.slug, label: b.name }))
            ]}
            className="w-full"
            ariaLabel="Filter by brand"
          />
        </div>
      )}

      {!presetGender && (
        <div>
          <label className="block text-xs uppercase tracking-widest font-semibold mb-2">Gender</label>
          <div className="flex flex-wrap gap-1.5">
            {['', 'men', 'women', 'unisex'].map((g) => (
              <button
                key={g || 'all'}
                type="button"
                onClick={() => {
                  setSelectedGender(g);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-full text-xs border capitalize ${
                  selectedGender === g
                    ? 'bg-[#171717] text-[#FAF9F6] border-[#171717]'
                    : 'bg-white border-[#E9DFD0] text-[#171717]'
                }`}
              >
                {g || 'All'}
              </button>
            ))}
          </div>
        </div>
      )}

      <div>
        <label className="block text-xs uppercase tracking-widest font-semibold mb-2">Bottle Size</label>
        <div className="flex flex-wrap gap-1.5">
          {SIZES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setSelectedSize(selectedSize === s ? '' : s);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-full text-xs border ${
                selectedSize === s
                  ? 'bg-[#171717] text-[#FAF9F6] border-[#171717]'
                  : 'bg-white border-[#E9DFD0] text-[#171717]'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-xs uppercase tracking-widest font-semibold mb-2">Fragrance Family</label>
        <div className="flex flex-wrap gap-1.5">
          {FAMILIES.map((fam) => {
            const isSelected = selectedFamily.toLowerCase() === fam.toLowerCase();
            return (
              <button
                key={fam}
                type="button"
                onClick={() => {
                  setSelectedFamily(isSelected ? '' : fam);
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-md text-xs border transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#C5A46D] text-[#171717] border-[#C5A46D] font-semibold'
                    : 'bg-white border-[#E9DFD0] hover:border-[#C5A46D]'
                }`}
              >
                {fam}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label className="block text-xs uppercase tracking-widest font-semibold mb-2">Price Range (₹)</label>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            placeholder="Min ₹"
            value={minPrice}
            onChange={(e) => {
              setMinPrice(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-white border border-[#E9DFD0] rounded-lg text-xs"
          />
          <input
            type="number"
            placeholder="Max ₹"
            value={maxPrice}
            onChange={(e) => {
              setMaxPrice(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-white border border-[#E9DFD0] rounded-lg text-xs"
          />
        </div>
      </div>

      <div className="space-y-2 pt-2 border-t border-[#E9DFD0]">
        <label className="flex items-center gap-2 text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => {
              setInStockOnly(e.target.checked);
              setPage(1);
            }}
            className="accent-[#171717]"
          />
          In Stock Only
        </label>
        <label className="flex items-center gap-2 text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={discountOnly}
            onChange={(e) => {
              setDiscountOnly(e.target.checked);
              setPage(1);
            }}
            className="accent-[#171717]"
          />
          On Offer / Discounted
        </label>
        {!presetNewArrival && (
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={newArrivalsOnly}
              onChange={(e) => {
                setNewArrivalsOnly(e.target.checked);
                setPage(1);
              }}
              className="accent-[#171717]"
            />
            New Arrivals Only
          </label>
        )}
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-10">
      <div className="border-b border-[#E9DFD0] pb-5 sm:pb-6 mb-6 sm:mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-[#8A6A34] font-semibold mb-1">ASTAR PERFUME • COLLECTION</p>
          <h1 className="font-display text-xl sm:text-4xl lg:text-5xl font-normal text-[#111111]">
            {syncUrl && selectedFamily ? `${selectedFamily} Fragrances` : title}
          </h1>
          {(syncUrl && selectedFamily
            ? `Perfumes matching the ${selectedFamily} scent family and fragrance notes.`
            : subtitle) && (
            <p className="text-[11px] sm:text-sm text-[#5E5E5E] mt-1 sm:mt-1.5">
              {syncUrl && selectedFamily
                ? `Perfumes matching the ${selectedFamily} scent family and fragrance notes.`
                : subtitle}
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {!presetNewArrival && (
              <button
                type="button"
                onClick={() => {
                  setNewArrivalsOnly((v) => !v);
                  setPage(1);
                }}
                className={`px-3.5 py-1.5 rounded-none border font-label text-[10px] uppercase tracking-[0.16em] font-semibold transition-colors cursor-pointer ${
                  newArrivalsOnly
                    ? 'bg-[#C6A46A] text-[#111111] border-[#C6A46A]'
                    : 'bg-white text-[#111111] border-[#E8E3DA] hover:border-[#C6A46A]'
                }`}
              >
                New Arrivals
              </button>
            )}
            {selectedFamily && (
              <button
                type="button"
                onClick={() => {
                  setSelectedFamily('');
                  setPage(1);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-none border border-[#C6A46A] bg-[#C6A46A] text-[#111111] font-label text-[10px] uppercase tracking-[0.16em] font-semibold cursor-pointer"
              >
                Scent: {selectedFamily} <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5 sm:gap-3 w-full md:w-auto">
          <span className="text-xs text-[#5E5E5E]">{total} fragrances</span>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className="lg:hidden inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full border border-[#E8E3DA] bg-white text-xs font-semibold shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" /> Filters
            </button>
            <LuxurySelect
              value={sort}
              onChange={(val) => {
                setSort(val);
                setPage(1);
              }}
              variant="pill"
              align="right"
              className="flex-1 sm:flex-none min-w-[165px]"
              ariaLabel="Sort perfumes"
              options={[
                { value: 'popular', label: 'Sort: Popularity' },
                { value: 'price_asc', label: 'Price: Low to High' },
                { value: 'price_desc', label: 'Price: High to Low' },
                { value: 'newest', label: 'Newest Arrivals' },
                { value: 'rating', label: 'Highest Rated' }
              ]}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        <aside className="hidden lg:block bg-white border border-[#E9DFD0] rounded-2xl p-5 h-fit lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto overscroll-contain luxury-scroll sticky top-24">
          {FilterPanel}
        </aside>

        <div className="lg:col-span-3">
          <h2 className="sr-only">Fragrance Catalogue</h2>
          {loading ? (
            <div className="grid grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-6" aria-busy="true" aria-label="Loading fragrances">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="bg-white border border-[#E8E3DA] rounded-xl sm:rounded-2xl overflow-hidden animate-pulse">
                  <div className="aspect-[4/5] bg-[#EAE5DC]" />
                  <div className="p-3 sm:p-4 space-y-2.5">
                    <div className="h-2.5 w-20 bg-[#EAE5DC] rounded" />
                    <div className="h-4 w-4/5 bg-[#EAE5DC] rounded" />
                    <div className="h-3 w-2/3 bg-[#EAE5DC] rounded" />
                    <div className="h-9 w-full bg-[#EAE5DC] rounded-lg mt-2" />
                  </div>
                </div>
              ))}
            </div>
          ) : loadError ? (
            <div className="bg-white border border-red-200 rounded-2xl p-10 sm:p-12 text-center space-y-3">
              <p className="font-display text-2xl text-[#111111]">Unable to Load Perfumes</p>
              <p className="text-sm text-[#6F675C]">
                The store API is currently unreachable ({loadError}). Please check backend &amp; database connectivity.
              </p>
              <button
                type="button"
                onClick={loadProducts}
                className="px-6 py-2.5 rounded-full bg-[#111111] text-white text-xs font-semibold uppercase tracking-wider hover:bg-[#C6A46A] hover:text-[#111111] transition-colors cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : products.length === 0 ? (
            <div className="bg-white border border-[#E9DFD0] rounded-2xl p-12 text-center">
              <p className="font-display text-2xl mb-2">No matching fragrances found</p>
              <p className="text-sm text-[#6F675C] mb-5">Try clearing some size or price filters to discover more scents.</p>
              <button
                type="button"
                onClick={resetFilters}
                className="px-6 py-2.5 rounded-full bg-[#171717] text-[#FAF9F6] text-xs font-semibold uppercase tracking-wider"
              >
                Clear All Filters
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-6">
                {products.map((product, idx) => (
                  <ProductCard key={product._id} product={product} priority={idx < 4} />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="mt-10 flex items-center justify-center gap-2">
                  {Array.from({ length: totalPages }).map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setPage(idx + 1)}
                      className={`w-9 h-9 rounded-full text-xs font-semibold border ${
                        page === idx + 1
                          ? 'bg-[#171717] text-[#FAF9F6] border-[#171717]'
                          : 'bg-white border-[#E9DFD0] text-[#171717]'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Recently Viewed */}
      {recentlyViewed.length > 0 && (
        <section className="mt-16 pt-12 border-t border-[#E9DFD0]">
          <h2 className="font-display text-2xl font-semibold mb-6">Recently Viewed</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
            {recentlyViewed.slice(0, 4).map((p) => (
              <ProductCard key={p._id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Mobile Filter Drawer */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 lg:hidden" onClick={() => setMobileFiltersOpen(false)}>
          <div
            className="w-80 max-w-full h-full bg-[#FAF9F6] p-6 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <span className="font-display text-xl font-semibold">Refine Fragrances</span>
              <button type="button" onClick={() => setMobileFiltersOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            {FilterPanel}
          </div>
        </div>
      )}
    </div>
  );
}
