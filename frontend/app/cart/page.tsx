'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, Minus, Plus, ShieldAlert, ShoppingBag, Tag, Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import { formatINR } from '@/lib/format';
import { ButtonSpinner } from '@/components/ui/ButtonSpinner';
import type { AvailableCoupon } from '@/types';
import { getHdImageUrl } from '@/lib/imageUrl';

export default function CartPage() {
  const router = useRouter();
  const { user, authLoading, cart, cartLoading, updateCartQty, removeFromCart, applyCoupon, removeCoupon, showToast } = useStore();
  const [couponInput, setCouponInput] = useState('');
  const [applying, setApplying] = useState(false);
  const [removingVariantId, setRemovingVariantId] = useState<string | null>(null);
  const [fallbackCoupons, setFallbackCoupons] = useState<AvailableCoupon[]>([]);
  const availableCoupons = Array.isArray(cart.availableCoupons) ? cart.availableCoupons : fallbackCoupons;

  const handleQtyChange = (variantId: string, nextQty: number) => {
    void updateCartQty(variantId, nextQty);
  };

  const handleRemoveItem = async (variantId: string) => {
    if (removingVariantId) return;
    try {
      setRemovingVariantId(variantId);
      await removeFromCart(variantId);
    } finally {
      setRemovingVariantId(null);
    }
  };

  useEffect(() => {
    if (!cart.items.length || Array.isArray(cart.availableCoupons)) {
      return;
    }
    apiFetch<{ data: AvailableCoupon[] }>('/cart/coupons', { skipAuthRefresh: true })
      .then((res) => setFallbackCoupons(res.data || []))
      .catch(() => setFallbackCoupons([]));
  }, [cart.items.length, cart.availableCoupons, user]);

  const handleProceedCheckout = () => {
    if (authLoading) return;
    if (!user) {
      showToast('Please sign in or create an account to continue to your delivery address.', 'info');
      router.push('/login?redirect=/checkout');
      return;
    }
    router.push('/checkout');
  };

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    try {
      setApplying(true);
      await applyCoupon(couponInput.trim());
      setCouponInput('');
    } catch (err: any) {
      showToast(err.message || 'Invalid coupon', 'error');
    } finally {
      setApplying(false);
    }
  };

  const handleQuickApplyCoupon = async (code: string) => {
    try {
      setApplying(true);
      await applyCoupon(code);
    } catch (err: any) {
      showToast(err.message || 'Could not apply coupon', 'error');
    } finally {
      setApplying(false);
    }
  };

  if (!cartLoading && cart.items.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-14 sm:py-20 text-center">
        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#E9DFD0] mx-auto flex items-center justify-center mb-4 sm:mb-5">
          <ShoppingBag className="w-6 h-6 sm:w-7 sm:h-7 text-[#171717]" />
        </div>
        <h1 className="font-display text-xl sm:text-4xl font-semibold mb-1.5 sm:mb-2">Your Shopping Bag Is Empty</h1>
        <p className="text-[11px] sm:text-sm text-[#6F675C] mb-5 sm:mb-7 max-w-sm mx-auto leading-relaxed">
          Browse our collection of authentic perfumes across 30ml, 50ml, 100ml, and 200ml bottle sizes.
        </p>
        <Link
          href="/shop"
          className="inline-flex items-center gap-1.5 px-5 py-2.5 sm:px-7 sm:py-3.5 rounded-full bg-[#171717] text-[#FAF9F6] text-[10px] sm:text-xs font-bold uppercase tracking-[0.16em] sm:tracking-widest hover:bg-[#C5A46D] hover:text-[#171717] transition-colors"
        >
          Browse Perfumes <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
      <h1 className="font-display text-xl sm:text-4xl font-normal mb-5 sm:mb-8">Your Shopping Bag</h1>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Items List */}
        <div className="lg:col-span-2 space-y-4">
          {cart.items.map((item) => (
            <div
              key={item.variant._id}
              className="bg-white border border-[#E9DFD0] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
            >
              <div className="flex items-start sm:items-center gap-3 sm:gap-4 w-full sm:w-auto min-w-0">
                <Link href={`/product/${item.product.slug}`} className="w-20 h-24 rounded-xl overflow-hidden bg-white border border-[#EAE5DC] shrink-0">
                  <img
                    src={getHdImageUrl(item.product.images?.[0]?.url || item.variant.images?.[0]?.url, '/images/perfumes/dada-noir.svg')}
                    alt={item.product.name}
                    width={160}
                    height={192}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-contain p-1"
                  />
                </Link>
                <div className="min-w-0">
                  <p className="font-label text-[10px] uppercase tracking-[0.18em] text-[#8A6A34] font-semibold">
                    {item.product.brand?.name}
                  </p>
                  <Link href={`/product/${item.product.slug}`} className="font-display text-lg font-normal text-[#111111] hover:underline block truncate">
                    {item.product.name}
                  </Link>
                  <p className="text-xs text-[#777777] mt-0.5">
                    Size: <strong className="text-[#111111]">{item.variant.sizeLabel}</strong> • Unit: {formatINR(item.variant.sellingPrice)}
                  </p>
                  {!item.inStock && (
                    <p className="text-xs text-red-600 font-semibold mt-1">
                      Exceeds current stock ({item.variant.stockQuantity} left)
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between w-full sm:w-auto gap-3 sm:gap-5 pt-3 sm:pt-0 border-t sm:border-t-0 border-[#F2ECE1]">
                <div className="flex flex-col gap-1">
                  <div
                    className="inline-flex items-center h-9 rounded-full border border-[#E2D8C8] bg-[#FAF8F4] overflow-hidden select-none shadow-2xs"
                    role="group"
                    aria-label={`Quantity selector for ${item.product.name}`}
                  >
                    <button
                      type="button"
                      disabled={removingVariantId === item.variant._id}
                      onClick={() => handleQtyChange(item.variant._id, item.quantity - 1)}
                      aria-label={item.quantity <= 1 ? `Remove ${item.product.name}` : `Decrease quantity for ${item.product.name}`}
                      title={item.quantity <= 1 ? 'Remove item' : 'Decrease quantity'}
                      className="w-9 h-full inline-flex items-center justify-center text-[#111111] hover:bg-[#111111] hover:text-white active:scale-95 transition-colors disabled:opacity-35 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span
                      aria-live="polite"
                      className="min-w-[2.25rem] px-2 h-full inline-flex items-center justify-center text-xs sm:text-sm font-semibold text-[#111111] tabular-nums bg-white border-x border-[#E2D8C8]"
                    >
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      disabled={
                        removingVariantId === item.variant._id ||
                        item.quantity >= Math.min(20, Number(item.variant.stockQuantity || 20))
                      }
                      onClick={() => handleQtyChange(item.variant._id, item.quantity + 1)}
                      aria-label={`Increase quantity for ${item.product.name}`}
                      title={
                        item.quantity >= Math.min(20, Number(item.variant.stockQuantity || 20))
                          ? 'Maximum available quantity reached'
                          : 'Increase quantity'
                      }
                      className="w-9 h-full inline-flex items-center justify-center text-[#111111] hover:bg-[#111111] hover:text-[#C6A46A] active:scale-95 transition-colors disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-[#111111] disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-3 sm:gap-4">
                  <div className="text-right min-w-[76px]">
                    <p className="font-bold text-sm sm:text-base tabular-nums text-[#111111]">{formatINR(item.lineTotal)}</p>
                  </div>

                  <button
                    type="button"
                    disabled={removingVariantId === item.variant._id}
                    onClick={() => handleRemoveItem(item.variant._id)}
                    aria-label={`Remove ${item.product.name} from bag`}
                    title="Remove item"
                    className="w-9 h-9 rounded-full inline-flex items-center justify-center border border-transparent text-[#6F675C] hover:text-red-600 hover:bg-red-50 hover:border-red-200 transition-colors disabled:opacity-40 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}

          {/* No-Return Policy */}
          <div className="flex items-start gap-3 p-4 sm:p-5 rounded-2xl bg-white border border-[#E8E3DA] text-xs">
            <ShieldAlert className="w-4 h-4 text-[#C6A46A] shrink-0 mt-0.5" />
            <div>
              <p className="font-label text-[10px] uppercase tracking-[0.18em] font-semibold text-[#111111]">
                No-Return Policy
              </p>
              <p className="text-[#555555] mt-1 leading-relaxed">
                Perfume orders are final sale once confirmed, and opened bottles cannot be returned. For damaged, wrong, or missing items within 48 hours of delivery, see our{' '}
                <Link href="/no-return-policy" className="underline font-semibold text-[#111111] hover:text-[#C6A46A]">
                  No-Return Policy
                </Link>
                .
              </p>
            </div>
          </div>
        </div>

        {/* Summary & Coupon */}
        <div className="bg-white border border-[#E9DFD0] rounded-2xl p-6 h-fit space-y-5">
          <h2 className="font-display text-2xl font-semibold">Order Summary</h2>

          <form onSubmit={handleApplyCoupon} className="space-y-2">
            <label className="text-xs uppercase tracking-wider font-semibold text-[#6F675C] flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-[#C5A46D]" /> Promo Code
            </label>
            {cart.appliedCoupon ? (
              <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-[#FAF9F6] border border-[#C5A46D] text-xs">
                <div>
                  <span className="inline-flex items-center gap-1">
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    Applied: <strong className="text-[#9E7E49]">{cart.couponCode}</strong>
                  </span>
                  {cart.appliedCoupon?.description && (
                    <p className="text-[11px] text-[#6F675C] mt-0.5">{cart.appliedCoupon.description}</p>
                  )}
                </div>
                <button type="button" onClick={removeCoupon} className="text-red-600 underline shrink-0 cursor-pointer">
                  Remove
                </button>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Enter coupon code"
                  className="flex-1 min-w-0 px-3 py-2 border border-[#E8E3DA] rounded-lg text-xs uppercase bg-white focus:outline-none focus:border-[#C6A46A]"
                />
                <button
                  type="submit"
                  disabled={applying}
                  className="w-full sm:w-auto min-w-[82px] inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#111111] text-white font-label text-xs font-semibold uppercase tracking-wider hover:bg-[#8A6A34] disabled:opacity-60 cursor-pointer"
                >
                  {applying ? <ButtonSpinner /> : 'Apply'}
                </button>
              </div>
            )}
          </form>

          {/* Backend-Driven Available Coupons */}
          {availableCoupons.length > 0 && !cart.appliedCoupon && (
            <div className="space-y-2 pt-1">
              <p className="font-label text-[10px] uppercase tracking-[0.18em] text-[#777777] font-medium">
                Available Offers
              </p>
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {availableCoupons.map((offer) => (
                  <div
                    key={offer._id}
                    className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2.5 ${
                      offer.eligible
                        ? 'bg-[#FAF9F6] border-[#E8E3DA]'
                        : 'bg-[#FAF9F6]/50 border-[#F0ECE4] opacity-75'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono font-bold text-[#111111]">{offer.code}</span>
                        {offer.eligible && offer.potentialDiscount > 0 && (
                          <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                            Save {formatINR(offer.potentialDiscount)}
                          </span>
                        )}
                        {offer.conditionSummary && (
                          <span className="text-[10px] text-[#8A6A34] bg-[#F8F6F1] border border-[#E8E3DA] px-1.5 py-0.5 rounded">
                            {offer.conditionSummary}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#6F675C] mt-0.5 line-clamp-2">
                        {offer.eligible ? offer.description || 'Eligible on your bag' : offer.reason || offer.description}
                      </p>
                    </div>
                    {offer.eligible && (
                      <button
                        type="button"
                        disabled={applying}
                        onClick={() => handleQuickApplyCoupon(offer.code)}
                        className="px-3 py-1.5 rounded-full bg-[#111111] text-white font-label text-[10px] uppercase tracking-wider font-semibold hover:bg-[#C6A46A] hover:text-[#111111] transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        Apply
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <dl className="space-y-2.5 text-sm border-t border-[#E9DFD0] pt-4">
            <div className="flex justify-between">
              <dt className="text-[#6F675C]">Subtotal</dt>
              <dd className="font-medium tabular-nums">{formatINR(cart.subtotal)}</dd>
            </div>
            {cart.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <dt>Coupon Discount</dt>
                <dd className="tabular-nums">-{formatINR(cart.discountAmount)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-[#6F675C]">Shipping</dt>
              <dd className="font-medium tabular-nums">
                {cart.shippingCharge === 0 ? (
                  <span className="text-emerald-700">
                    FREE{(cart.shippingDiscount ?? 0) > 0 ? ` (Saved ${formatINR(cart.shippingDiscount)})` : ''}
                  </span>
                ) : (
                  formatINR(cart.shippingCharge)
                )}
              </dd>
            </div>
            {cart.gstEnabled && (cart.taxAmount ?? 0) > 0 && (
              <div className="flex justify-between text-xs text-[#6F675C]">
                <dt>
                  {cart.taxInclusive === false ? 'GST' : 'Included GST'} ({cart.taxRate || 18}%)
                </dt>
                <dd className="tabular-nums">{formatINR(cart.taxAmount)}</dd>
              </div>
            )}
            <div className="flex justify-between text-base font-bold border-t border-[#E9DFD0] pt-3">
              <dt>Final Payable</dt>
              <dd className="tabular-nums">{formatINR(cart.totalAmount)}</dd>
            </div>
          </dl>

          <button
            type="button"
            disabled={authLoading}
            onClick={handleProceedCheckout}
            className="w-full h-[44px] sm:h-[50px] inline-flex items-center justify-center gap-2 px-5 sm:px-6 rounded-xl bg-[#111111] text-white font-label text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.16em] hover:bg-[#C6A46A] hover:text-[#111111] transition-colors cursor-pointer disabled:opacity-70"
          >
            {authLoading ? (
              <ButtonSpinner />
            ) : (
              <>
                Proceed to Checkout <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
