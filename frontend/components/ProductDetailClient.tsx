'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Check,
  GitCompare,
  Minus,
  Plus,
  Share2,
  ShieldAlert,
  ShoppingBag,
  Star
} from 'lucide-react';
import type { Product, ProductVariant } from '@/types';
import { formatINR } from '@/lib/format';
import { useStore } from '@/context/StoreContext';
import { apiFetch } from '@/lib/api';
import { ProductCard } from '@/components/ProductCard';
import { LuxurySelect } from '@/components/ui/LuxurySelect';
import { ButtonSpinner } from '@/components/ui/ButtonSpinner';
import { getHdImageUrl, handleProductImageError, PRODUCT_IMAGE_FALLBACK } from '@/lib/imageUrl';

interface ReviewItem {
  _id: string;
  authorName: string;
  rating: number;
  title?: string;
  comment: string;
  isVerifiedPurchase?: boolean;
  createdAt: string;
}

interface ProductDetailClientProps {
  product: Product;
  variants: ProductVariant[];
  reviews: ReviewItem[];
  relatedProducts: Product[];
  frequentlyBoughtTogether: Product[];
}

export function ProductDetailClient({
  product,
  variants,
  reviews: initialReviews,
  relatedProducts,
  frequentlyBoughtTogether
}: ProductDetailClientProps) {
  const router = useRouter();
  const { addToCart, toggleCompare, recordRecentlyViewed, user, showToast } = useStore();
  const defaultIdx = Math.max(0, variants.findIndex((v) => v.stockQuantity > 0));
  const [selectedIdx, setSelectedIdx] = useState(defaultIdx);
  const [qty, setQty] = useState(1);
  const [adding, setAdding] = useState(false);
  const [buyingNow, setBuyingNow] = useState(false);

  const [reviews, setReviews] = useState(initialReviews);
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const selected = variants[selectedIdx] || variants[0];

  const galleryImages = React.useMemo(() => {
    const urls: string[] = [];
    const pushUrl = (raw?: string | null) => {
      const hd = getHdImageUrl(raw);
      if (hd && !urls.includes(hd)) urls.push(hd);
    };
    for (const img of product.images || []) pushUrl(img?.url);
    for (const img of selected?.images || []) pushUrl(img?.url);
    for (const v of variants) {
      for (const img of v?.images || []) pushUrl(img?.url);
    }
    if (urls.length === 0) urls.push(PRODUCT_IMAGE_FALLBACK);
    return urls;
  }, [product.images, selected, variants]);

  const primaryVariantImg = getHdImageUrl(
    product.images?.[0]?.url || selected?.images?.[0]?.url,
    PRODUCT_IMAGE_FALLBACK
  );
  const [activeImage, setActiveImage] = useState(primaryVariantImg);

  useEffect(() => {
    setActiveImage(primaryVariantImg);
  }, [primaryVariantImg]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    galleryImages.forEach((url) => {
      if (!url || url === PRODUCT_IMAGE_FALLBACK) return;
      const img = new window.Image();
      img.decoding = 'async';
      img.src = url;
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {});
      }
    });
  }, [galleryImages]);

  useEffect(() => {
    recordRecentlyViewed({ ...product, variants });
  }, [product, variants, recordRecentlyViewed]);

  const handleAddToCart = () => {
    if (!selected || selected.stockQuantity < qty) return;
    setAdding(true);
    window.setTimeout(() => setAdding(false), 900);
    addToCart(product._id, selected._id, qty, { product, variant: selected }).catch(() => {
      setAdding(false);
    });
  };

  const handleBuyNow = async () => {
    if (!selected || selected.stockQuantity < qty) return;
    try {
      setBuyingNow(true);
      await addToCart(product._id, selected._id, qty, { product, variant: selected });
      if (!user) {
        router.push('/login?redirect=/checkout');
        return;
      }
      router.push('/checkout');
    } finally {
      setBuyingNow(false);
    }
  };

  const handleShare = async () => {
    const shareUrl = window.location.href;
    if (navigator.share) {
      await navigator.share({ title: product.name, text: product.shortDescription, url: shareUrl }).catch(() => {});
    } else {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Product link copied to clipboard', 'info');
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showToast('Please sign in to submit a review', 'info');
      return;
    }
    try {
      setSubmittingReview(true);
      const res = await apiFetch<{ data: ReviewItem }>(`/products/${product._id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ rating, title: reviewTitle, comment: reviewComment })
      });
      setReviews((prev) => [res.data, ...prev.filter((r) => r._id !== res.data._id)]);
      setReviewTitle('');
      setReviewComment('');
      showToast('Thank you for reviewing this fragrance!');
    } catch (err: any) {
      showToast(err.message || 'Could not submit review', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Breadcrumb */}
      <nav className="text-xs text-[#7A7267] mb-8 flex flex-wrap items-center gap-2">
        <Link href="/" className="hover:text-[#171717]">Home</Link>
        <span>/</span>
        <Link href="/shop" className="hover:text-[#171717]">Perfumes</Link>
        <span>/</span>
        <Link href={`/brands/${product.brand?.slug}`} className="hover:text-[#171717]">{product.brand?.name}</Link>
        <span>/</span>
        <span className="text-[#171717] font-medium">{product.name}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
        {/* Left: Editorial Gallery with Sub-Photos */}
        <div className="space-y-3 sm:space-y-4 lg:sticky lg:top-24 h-fit">
          <div className="relative aspect-[4/5] bg-white border border-[#E9DFD0] rounded-3xl overflow-hidden">
            {galleryImages.map((imgUrl, idx) => {
              const isVisible = imgUrl === activeImage;
              return (
                <div
                  key={`main-${imgUrl}-${idx}`}
                  className={`absolute inset-0 p-5 sm:p-8 flex items-center justify-center transition-opacity duration-150 ${
                    isVisible ? 'opacity-100 z-[1]' : 'opacity-0 z-0 pointer-events-none'
                  }`}
                  aria-hidden={!isVisible}
                >
                  <img
                    src={imgUrl}
                    alt={`${product.name}${idx > 0 ? ` view ${idx + 1}` : ''}`}
                    width={1000}
                    height={1250}
                    loading="eager"
                    fetchPriority={idx <= 1 ? 'high' : 'auto'}
                    decoding={idx === 0 ? 'sync' : 'async'}
                    onError={(e) => handleProductImageError(e.currentTarget, imgUrl)}
                    className="w-full h-full object-contain"
                  />
                </div>
              );
            })}
          </div>

          {galleryImages.length > 1 && (
            <div className="grid grid-cols-4 sm:grid-cols-5 gap-2.5">
              {galleryImages.map((imgUrl, idx) => {
                const isSelected = imgUrl === activeImage;
                return (
                  <button
                    key={`${imgUrl}-${idx}`}
                    type="button"
                    onClick={() => setActiveImage(imgUrl)}
                    onMouseEnter={() => setActiveImage((prev) => prev)}
                    aria-label={`View photo ${idx + 1} of ${product.name}`}
                    className={`aspect-[4/5] rounded-xl overflow-hidden bg-white border p-1.5 transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#111111] ring-1 ring-[#C6A46A]'
                        : 'border-[#E8E3DA] opacity-80 hover:opacity-100 hover:border-[#C6A46A]'
                    }`}
                  >
                    <img
                      src={imgUrl}
                      alt={`${product.name} view ${idx + 1}`}
                      width={240}
                      height={300}
                      loading="eager"
                      fetchPriority={idx <= 1 ? 'high' : 'auto'}
                      decoding="async"
                      onError={(e) => handleProductImageError(e.currentTarget, imgUrl)}
                      className="w-full h-full object-contain"
                    />
                  </button>
                );
              })}
            </div>
          )}

          {product.videoUrl && (
            <div className="bg-white border border-[#E9DFD0] rounded-2xl p-4 text-xs">
              <a href={product.videoUrl} target="_blank" rel="noreferrer" className="text-[#9E7E49] font-semibold underline">
                Watch Product Video →
              </a>
            </div>
          )}
        </div>

        {/* Right: Product Info & Size Variant Matrix */}
        <div>
          <div className="flex items-center justify-between gap-4">
            <Link
              href={`/brands/${product.brand?.slug}`}
              className="text-xs uppercase tracking-[0.25em] text-[#8A6A34] font-semibold hover:underline"
            >
              {product.brand?.name}
            </Link>
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 text-xs text-[#6F675C] hover:text-[#171717]"
            >
              <Share2 className="w-3.5 h-3.5" /> Share
            </button>
          </div>

          <h1 className="font-display text-xl sm:text-4xl lg:text-5xl font-normal text-[#111111] mt-1.5 sm:mt-2 leading-tight">
            {product.name}
          </h1>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 mt-3 text-xs text-[#6F675C]">
            {product.isNewArrival && (
              <span className="px-2.5 py-1 rounded-full bg-[#C6A46A] text-[#111111] font-label text-[10px] uppercase tracking-[0.16em] font-semibold">
                New
              </span>
            )}
            <span className="px-2.5 py-1 rounded-full bg-[#E9DFD0] text-[#171717] font-medium capitalize">
              {product.gender}
            </span>
            <span className="px-2.5 py-1 rounded-full border border-[#E9DFD0]">{product.concentration}</span>
            <span className="px-2.5 py-1 rounded-full border border-[#E9DFD0]">{product.fragranceFamily}</span>
            {product.averageRating > 0 && (
              <span className="inline-flex items-center gap-1 font-semibold text-[#171717]">
                <Star className="w-3.5 h-3.5 fill-[#C5A46D] text-[#C5A46D]" />
                {product.averageRating} ({product.reviewCount} reviews)
              </span>
            )}
          </div>

          <p className="text-sm text-[#4A443B] leading-relaxed mt-5">{product.shortDescription || product.description}</p>

          {/* Price Block for Selected Size */}
          {selected && (
            <div className="mt-5 sm:mt-6 p-4 sm:p-5 bg-white border border-[#E9DFD0] rounded-2xl">
              <div className="flex items-baseline gap-2.5 sm:gap-3">
                <span className="text-2xl sm:text-3xl font-bold text-[#171717]">{formatINR(selected.sellingPrice)}</span>
                {selected.mrp > selected.sellingPrice && (
                  <>
                    <span className="text-base text-[#9B9387] line-through">{formatINR(selected.mrp)}</span>
                    <span className="px-2 py-0.5 rounded bg-[#C5A46D]/25 text-[#8A6B37] text-xs font-bold">
                      Save {selected.discountPercent}%
                    </span>
                  </>
                )}
              </div>
              <p className="text-[11px] text-[#7A7267] mt-1">
                Inclusive of all applicable taxes • Size: {selected.sizeLabel} • Weight:{' '}
                {selected.weightGrams || 250}g
              </p>
            </div>
          )}

          {/* Size Selector */}
          <div className="mt-6">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs uppercase tracking-widest font-semibold">Select Size</span>
              {selected && (
                <span className={`text-xs font-medium ${selected.stockQuantity > 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                  {selected.stockQuantity > 0 ? `In Stock (${selected.stockQuantity} left)` : 'Out of Stock'}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {variants.map((v, idx) => (
                <button
                  key={v._id}
                  type="button"
                  onClick={() => {
                    setSelectedIdx(idx);
                    setQty(1);
                  }}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    idx === selectedIdx
                      ? 'bg-[#171717] text-[#FAF9F6] border-[#171717] shadow-md'
                      : 'bg-white text-[#171717] border-[#E9DFD0] hover:border-[#C5A46D]'
                  } ${v.stockQuantity === 0 ? 'opacity-50' : ''}`}
                >
                  <div className="text-sm font-bold">{v.sizeLabel}</div>
                  <div className={`text-xs mt-0.5 ${idx === selectedIdx ? 'text-[#C5A46D]' : 'text-[#6F675C]'}`}>
                    {formatINR(v.sellingPrice)}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Quantity & Add to Cart */}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <div
              className="inline-flex items-center h-[48px] border border-[#E2D8C8] bg-[#FAF8F4] rounded-full overflow-hidden select-none shadow-2xs"
              role="group"
              aria-label="Select quantity"
            >
              <button
                type="button"
                disabled={qty <= 1}
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="w-11 h-full inline-flex items-center justify-center text-[#111111] hover:bg-[#111111] hover:text-white active:scale-95 transition-colors disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-[#111111] disabled:cursor-not-allowed cursor-pointer"
                aria-label="Decrease quantity"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="min-w-[2.5rem] px-2 h-full inline-flex items-center justify-center text-sm font-semibold text-[#111111] tabular-nums bg-white border-x border-[#E2D8C8]">
                {qty}
              </span>
              <button
                type="button"
                disabled={!selected || qty >= Math.min(20, selected.stockQuantity || 1)}
                onClick={() => setQty((q) => Math.min(20, selected?.stockQuantity || 1, q + 1))}
                className="w-11 h-full inline-flex items-center justify-center text-[#111111] hover:bg-[#111111] hover:text-[#C6A46A] active:scale-95 transition-colors disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-[#111111] disabled:cursor-not-allowed cursor-pointer"
                aria-label="Increase quantity"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={!selected || selected.stockQuantity <= 0 || buyingNow}
              onClick={handleAddToCart}
              className={`flex-1 min-w-[120px] h-[42px] sm:h-[48px] inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3.5 sm:px-5 rounded-full font-label text-[10px] sm:text-xs font-semibold uppercase tracking-[0.14em] sm:tracking-[0.18em] active:scale-[0.98] transition-all duration-150 disabled:opacity-50 cursor-pointer ${
                adding
                  ? 'bg-[#C6A46A] text-[#111111]'
                  : 'bg-[#111111] text-[#F8F6F1] hover:bg-[#C6A46A] hover:text-[#111111]'
              }`}
            >
              {adding ? (
                <>
                  <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  Added to Bag
                </>
              ) : (
                <>
                  <ShoppingBag className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  {!selected || selected.stockQuantity <= 0 ? 'Out of Stock' : 'Add to Bag'}
                </>
              )}
            </button>

            <button
              type="button"
              disabled={!selected || selected.stockQuantity <= 0 || adding || buyingNow}
              onClick={handleBuyNow}
              className="flex-1 min-w-[110px] h-[42px] sm:h-[48px] inline-flex items-center justify-center px-3.5 sm:px-5 rounded-full bg-[#C6A46A] text-[#111111] font-label text-[10px] sm:text-xs font-semibold uppercase tracking-[0.14em] sm:tracking-[0.18em] hover:bg-[#d7b87e] transition-colors disabled:opacity-50 cursor-pointer"
            >
              {buyingNow ? <ButtonSpinner /> : 'Buy Now'}
            </button>

            <button
              type="button"
              onClick={() => toggleCompare({ ...product, variants })}
              className="p-2.5 sm:p-3.5 rounded-full border bg-white border-[#E9DFD0] hover:border-[#C5A46D] cursor-pointer"
              aria-label="Compare perfume"
              title="Compare perfume"
            >
              <GitCompare className="w-4 h-4" />
            </button>
          </div>

          {/* Policy Notice */}
          <div className="mt-6 space-y-3">
            <div className="flex items-start gap-3 p-4 rounded-2xl bg-[#F8F6F1] border border-[#E8E3DA] text-xs">
              <ShieldAlert className="w-4 h-4 text-[#9E7E49] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#111111]">Important Policy Note</p>
                <p className="text-[#555555] mt-0.5 leading-relaxed">
                  Orders are non-refundable once confirmed, and opened perfumes cannot be returned. Read our{' '}
                  <Link href="/shipping-policy" className="underline font-semibold text-[#111111] hover:text-[#C6A46A]">
                    Shipping &amp; Policy
                  </Link>{' '}
                  or{' '}
                  <Link href="/no-return-policy" className="underline font-semibold text-[#111111] hover:text-[#C6A46A]">
                    Damage Claims
                  </Link>
                  .
                </p>
              </div>
            </div>
          </div>

          {/* Fragrance Notes Pyramid */}
          <div className="mt-6 sm:mt-8 bg-white border border-[#E8E3DA] rounded-2xl p-4 sm:p-6">
            <h2 className="font-display text-xl sm:text-2xl font-medium mb-3 sm:mb-4">Fragrance Notes</h2>
            <div className="grid sm:grid-cols-3 gap-4 text-xs">
              <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0]">
                <p className="uppercase tracking-widest text-[#9E7E49] font-semibold mb-1.5">Top Notes</p>
                <p className="text-[#171717] font-medium">{(product.topNotes || []).join(', ') || '—'}</p>
              </div>
              <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0]">
                <p className="uppercase tracking-widest text-[#9E7E49] font-semibold mb-1.5">Heart Notes</p>
                <p className="text-[#171717] font-medium">{(product.heartNotes || []).join(', ') || '—'}</p>
              </div>
              <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0]">
                <p className="uppercase tracking-widest text-[#9E7E49] font-semibold mb-1.5">Base Notes</p>
                <p className="text-[#171717] font-medium">{(product.baseNotes || []).join(', ') || '—'}</p>
              </div>
            </div>

            {(product.longevity || product.sillage || product.countryOfOrigin || product.manufacturerDetails || product.brand?.name || product.ingredients) && (
              <div className="mt-5 pt-5 border-t border-[#E9DFD0] text-xs grid sm:grid-cols-2 gap-y-2.5 gap-x-6 text-[#4A443B]">
                {product.longevity && <div><strong>Longevity:</strong> {product.longevity}</div>}
                {product.sillage && <div><strong>Sillage:</strong> {product.sillage}</div>}
                {product.countryOfOrigin && <div><strong>Country of Origin:</strong> {product.countryOfOrigin}</div>}
                {(product.manufacturerDetails || product.brand?.name) && (
                  <div><strong>Brand / Maker:</strong> {product.manufacturerDetails || product.brand?.name}</div>
                )}
                {product.ingredients && (
                  <div className="sm:col-span-2"><strong>Ingredients:</strong> {product.ingredients}</div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Description & Frequently Bought Together */}
      <div className="mt-10 sm:mt-14 grid lg:grid-cols-3 gap-6 sm:gap-8">
        <div className="lg:col-span-2 bg-white border border-[#E9DFD0] rounded-2xl p-5 sm:p-8">
          <h2 className="font-display text-xl sm:text-2xl font-semibold mb-2.5 sm:mb-3">About This Fragrance</h2>
          <p className="text-xs sm:text-sm text-[#3F3A33] leading-relaxed whitespace-pre-line">{product.description}</p>
        </div>

        {frequentlyBoughtTogether.length > 0 && (
          <div className="bg-white border border-[#E9DFD0] rounded-2xl p-5 sm:p-6">
            <h3 className="font-display text-lg sm:text-xl font-semibold mb-4">Frequently Bought Together</h3>
            <div className="space-y-4">
              {frequentlyBoughtTogether.map((f) => {
                const v = f.variants?.[0];
                return (
                  <div key={f._id} className="flex items-center justify-between gap-3 pb-3 border-b border-[#F2ECE1] last:border-0">
                    <Link href={`/product/${f.slug}`} className="flex items-center gap-3 min-w-0">
                      <img
                        src={getHdImageUrl(f.images?.[0]?.url, PRODUCT_IMAGE_FALLBACK)}
                        onError={(e) => handleProductImageError(e.currentTarget, f.images?.[0]?.url)}
                        alt={f.name}
                        width={96}
                        height={112}
                        loading="lazy"
                        decoding="async"
                        className="w-12 h-14 object-contain p-0.5 rounded-lg bg-[#F5F0E8]"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{f.name}</p>
                        <p className="text-[11px] text-[#6F675C]">
                          {v ? `${v.sizeLabel} • ${formatINR(v.sellingPrice)}` : ''}
                        </p>
                      </div>
                    </Link>
                    {v && v.stockQuantity > 0 && (
                      <button
                        type="button"
                        onClick={() => addToCart(f._id, v._id, 1, { product: f, variant: v }).catch(() => {})}
                        className="px-3 py-1.5 rounded-full bg-[#171717] text-[#FAF9F6] text-[11px] font-semibold hover:bg-[#C6A46A] hover:text-[#111111] active:scale-95 transition-all shrink-0 cursor-pointer"
                      >
                        + Add
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Reviews */}
      <section className="mt-10 sm:mt-14 bg-white border border-[#E9DFD0] rounded-2xl p-5 sm:p-8">
        <div className="grid lg:grid-cols-3 gap-6 sm:gap-8">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-semibold mb-1.5 sm:mb-2">Customer Reviews</h2>
            <p className="text-xs text-[#6F675C] mb-4">Share your experience with this fragrance.</p>
            <form onSubmit={handleReviewSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Rating</label>
                <LuxurySelect
                  value={String(rating)}
                  onChange={(val) => setRating(Number(val))}
                  className="w-full"
                  ariaLabel="Select rating"
                  options={[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} Stars` }))}
                />
              </div>
              <input
                type="text"
                placeholder="Headline (e.g., Lasts all evening)"
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg text-xs"
              />
              <textarea
                required
                rows={3}
                placeholder="Your experience with this fragrance..."
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                className="w-full px-3 py-2 border border-[#E9DFD0] rounded-lg text-xs"
              />
              <button
                type="submit"
                disabled={submittingReview}
                className="min-w-[140px] h-[38px] inline-flex items-center justify-center px-5 rounded-full bg-[#171717] text-[#FAF9F6] text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-60"
              >
                {submittingReview ? <ButtonSpinner className="w-3.5 h-3.5" /> : 'Submit Review'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 space-y-4">
            {reviews.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-[#6F675C]">
                <AlertCircle className="w-4 h-4" /> Be the first to review {product.name}.
              </div>
            ) : (
              reviews.map((r) => (
                <div key={r._id} className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E9DFD0]">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold">{r.authorName}</span>
                      {r.isVerifiedPurchase && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-semibold">
                          <Check className="w-3 h-3" /> Verified Buyer
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: r.rating }).map((_, idx) => (
                        <Star key={idx} className="w-3 h-3 fill-[#C5A46D] text-[#C5A46D]" />
                      ))}
                    </div>
                  </div>
                  {r.title && <p className="text-sm font-semibold mt-1">{r.title}</p>}
                  <p className="text-xs text-[#4A443B] mt-1 leading-relaxed">{r.comment}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="mt-10 sm:mt-16">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold mb-4 sm:mb-6">You May Also Like</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
            {relatedProducts.map((p) => (
              <ProductCard key={p._id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
