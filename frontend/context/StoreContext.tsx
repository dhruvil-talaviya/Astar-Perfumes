'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiFetch, refreshCustomerSession, setAccessToken } from '@/lib/api';
import { recomputeCartOptimistic } from '@/lib/couponCalculator';
import { DEFAULT_WEBSITE_SETTINGS, normalizeWebsiteSettings, type WebsiteSettings } from '@/lib/websiteSettings';
import type { CartState, Product, ProductVariant, User } from '@/types';

interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface StoreContextValue {
  user: User | null;
  authLoading: boolean;
  cart: CartState;
  cartLoading: boolean;
  compareList: Product[];
  recentlyViewed: Product[];
  refreshAuth: () => Promise<void>;
  refreshCart: () => Promise<void>;
  loginWithTokens: (accessToken: string, user: User) => void;
  logout: () => Promise<void>;
  addToCart: (
    productId: string,
    variantId: string,
    quantity?: number,
    optimistic?: { product: Product; variant: ProductVariant }
  ) => Promise<void>;
  updateCartQty: (variantId: string, quantity: number) => Promise<void>;
  removeFromCart: (variantId: string) => Promise<void>;
  applyCoupon: (code: string) => Promise<void>;
  removeCoupon: () => Promise<void>;
  toggleCompare: (product: Product) => void;
  clearCompare: () => void;
  recordRecentlyViewed: (product: Product) => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  authModalOpen: boolean;
  authModalTab: 'register' | 'login';
  openAuthModal: (tab?: 'register' | 'login') => void;
  closeAuthModal: () => void;
  websiteSettings: WebsiteSettings;
  websiteLoaded: boolean;
  refreshWebsiteSettings: (force?: boolean) => Promise<void>;
}

const emptyCart: CartState = {
  items: [],
  couponCode: '',
  appliedCoupon: null,
  subtotal: 0,
  discountAmount: 0,
  shippingDiscount: 0,
  shippingCharge: 0,
  totalAmount: 0,
  totalWeightGrams: 0
};

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({
  children,
  initialWebsiteSettings
}: {
  children: React.ReactNode;
  initialWebsiteSettings?: Partial<WebsiteSettings>;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [cart, setCart] = useState<CartState>(emptyCart);
  const [cartLoading, setCartLoading] = useState(false);
  const [compareList, setCompareList] = useState<Product[]>([]);
  const [recentlyViewed, setRecentlyViewed] = useState<Product[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'register' | 'login'>('register');
  const [websiteSettings, setWebsiteSettings] = useState<WebsiteSettings>(() =>
    initialWebsiteSettings ? normalizeWebsiteSettings(initialWebsiteSettings) : DEFAULT_WEBSITE_SETTINGS
  );
  const [websiteLoaded, setWebsiteLoaded] = useState(Boolean(initialWebsiteSettings));
  const qtyDebounceRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const qtySeqRef = useRef<Record<string, number>>({});

  const refreshWebsiteSettings = useCallback(async (force = false) => {
    try {
      const res = await apiFetch<{ data: Partial<WebsiteSettings> }>('/ops/settings/public/website', {
        skipAuthRefresh: true,
        cache: 'no-store'
      });
      if (res?.data) {
        setWebsiteSettings(normalizeWebsiteSettings(res.data));
        setWebsiteLoaded(true);
        if (force && typeof window !== 'undefined') {
          try {
            localStorage.setItem('astar_website_updated', String(Date.now()));
          } catch {
            // ignore storage errors
          }
        }
      }
    } catch {
      // keep existing settings when offline
    }
  }, []);

  const openAuthModal = useCallback((tab: 'register' | 'login' = 'login') => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    try {
      sessionStorage.setItem('astar_auth_prompt_dismissed', '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const cleanMessage = String(message || '').trim();
    if (!cleanMessage) return;
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => {
      const withoutDuplicate = prev.filter((t) => t.message !== cleanMessage);
      return [...withoutDuplicate.slice(-1), { id, message: cleanMessage, type }];
    });
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const refreshCart = useCallback(async () => {
    try {
      setCartLoading(true);
      const res = await apiFetch<{ data: CartState }>('/cart', { skipAuthRefresh: true });
      if (res?.data) setCart(res.data);
    } catch {
      // ignore initial cart fetch failures
    } finally {
      setCartLoading(false);
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      setAuthLoading(true);
      const { accessToken, user: refreshedUser } = await refreshCustomerSession();
      if (accessToken && refreshedUser) {
        setAccessToken(accessToken);
        setUser(refreshedUser);
      } else {
        setAccessToken(null);
        setUser(null);
      }
    } catch {
      setAccessToken(null);
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshWebsiteSettings();
    const handleFocus = () => {
      refreshWebsiteSettings();
      if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/astar-portal')) {
        refreshCart();
      }
    };
    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        refreshWebsiteSettings();
        if (!window.location.pathname.startsWith('/astar-portal')) {
          refreshCart();
        }
      }
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'astar_website_updated') {
        refreshWebsiteSettings();
      } else if (e.key === 'astar_coupons_updated') {
        if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/astar-portal')) {
          refreshCart();
        }
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleFocus);
      window.addEventListener('storage', handleStorage);
      document.addEventListener('visibilitychange', handleVisibility);
    }
    const isAdminRoute = typeof window !== 'undefined' && window.location.pathname.startsWith('/astar-portal');
    if (isAdminRoute) {
      setAuthLoading(false);
      return () => {
        if (typeof window !== 'undefined') {
          window.removeEventListener('focus', handleFocus);
          window.removeEventListener('storage', handleStorage);
          document.removeEventListener('visibilitychange', handleVisibility);
        }
      };
    }
    refreshAuth().then(() => refreshCart());
    try {
      const savedRecent = localStorage.getItem('astar_recently_viewed');
      if (savedRecent) {
        const parsed = JSON.parse(savedRecent);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setRecentlyViewed(parsed);
          apiFetch<{ data?: { items?: Product[] } }>('/products?limit=60')
            .then((res) => {
              const liveIds = new Set((res.data?.items || []).map((p) => p._id));
              const filtered = parsed.filter((p: Product) => liveIds.has(p._id));
              if (filtered.length !== parsed.length) {
                setRecentlyViewed(filtered);
                localStorage.setItem('astar_recently_viewed', JSON.stringify(filtered));
              }
            })
            .catch(() => {});
        }
      }
    } catch {
      // ignore storage errors
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleFocus);
        window.removeEventListener('storage', handleStorage);
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, [refreshAuth, refreshCart, refreshWebsiteSettings]);

  const loginWithTokens = useCallback(
    (accessToken: string, loggedUser: User) => {
      setAccessToken(accessToken);
      setUser(loggedUser);
      refreshCart();
    },
    [refreshCart]
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST', skipAuthRefresh: true });
    } catch {
      // ignore
    }
    setAccessToken(null);
    setUser(null);
    setCart(emptyCart);
    try {
      localStorage.removeItem('astar_cart_session');
      sessionStorage.removeItem('astar_auth_prompt_dismissed');
    } catch {
      // ignore storage errors
    }
    showToast('Signed out', 'info');
  }, [showToast]);

  const addToCart = useCallback(
    async (
      productId: string,
      variantId: string,
      quantity = 1,
      optimistic?: { product: Product; variant: ProductVariant }
    ) => {
      const seq = (qtySeqRef.current[variantId] || 0) + 1;
      qtySeqRef.current[variantId] = seq;

      if (optimistic) {
        const availStock = Number(optimistic.variant.stockQuantity ?? 0);
        let stockExceededMsg = '';
        setCart((prev) => {
          const existingIdx = prev.items.findIndex((i) => i.variant._id === variantId);
          const currentQty = existingIdx >= 0 ? Number(prev.items[existingIdx].quantity || 0) : 0;
          if (availStock < quantity || currentQty + quantity > availStock) {
            stockExceededMsg =
              currentQty > 0
                ? `Maximum available stock is ${availStock} for ${optimistic.variant.sizeLabel}`
                : `Only ${availStock} unit(s) available in ${optimistic.variant.sizeLabel}`;
            return prev;
          }
          const nextQty = Math.min(20, currentQty + quantity);
          const lineTotal = Number((optimistic.variant.sellingPrice * nextQty).toFixed(2));
          const nextItems =
            existingIdx >= 0
              ? prev.items.map((item, i) =>
                  i === existingIdx
                    ? { ...item, quantity: nextQty, lineTotal, inStock: availStock >= nextQty }
                    : item
                )
              : [
                  ...prev.items,
                  {
                    product: optimistic.product,
                    variant: optimistic.variant,
                    quantity: nextQty,
                    lineTotal,
                    inStock: availStock >= nextQty
                  }
                ];
          return recomputeCartOptimistic(prev, nextItems);
        });

        if (stockExceededMsg) {
          showToast(stockExceededMsg, 'error');
          throw new Error(stockExceededMsg);
        }

        showToast('Added to your fragrance bag');
      }

      try {
        const res = await apiFetch<{ data: CartState }>('/cart/items', {
          method: 'POST',
          body: JSON.stringify({ productId, variantId, quantity })
        });
        if (qtySeqRef.current[variantId] === seq && res?.data) {
          setCart(res.data);
          if (res.data.couponError) {
            showToast(res.data.couponError, 'info');
          }
        }
        if (!optimistic) {
          showToast('Added to your fragrance bag');
        }
      } catch (err: any) {
        if (qtySeqRef.current[variantId] === seq) {
          showToast(err.message || 'Unable to add item', 'error');
          if (optimistic) {
            refreshCart().catch(() => {});
          }
        }
        throw err;
      }
    },
    [refreshCart, showToast]
  );

  const updateCartQty = useCallback(
    async (variantId: string, quantity: number) => {
      const nextQty = Math.max(0, Math.min(20, Math.floor(Number(quantity) || 0)));

      // Clear any pending debounced sync for this variant so rapid taps coalesce cleanly
      if (qtyDebounceRef.current[variantId]) {
        clearTimeout(qtyDebounceRef.current[variantId]);
      }

      // Immediate optimistic UI update so the counter, coupon discount & eligible offers update instantly
      setCart((prev) => {
        const nextItems =
          nextQty <= 0
            ? prev.items.filter((i) => i.variant._id !== variantId)
            : prev.items.map((i) =>
                i.variant._id === variantId
                  ? {
                      ...i,
                      quantity: nextQty,
                      lineTotal: Number((i.variant.sellingPrice * nextQty).toFixed(2)),
                      inStock: (i.variant.stockQuantity ?? 0) >= nextQty
                    }
                  : i
              );
        return recomputeCartOptimistic(prev, nextItems);
      });

      const seq = (qtySeqRef.current[variantId] || 0) + 1;
      qtySeqRef.current[variantId] = seq;

      return new Promise<void>((resolve) => {
        qtyDebounceRef.current[variantId] = setTimeout(async () => {
          try {
            const res = await apiFetch<{ data: CartState }>(`/cart/items/${variantId}`, {
              method: 'PATCH',
              body: JSON.stringify({ quantity: nextQty })
            });
            if (qtySeqRef.current[variantId] === seq && res?.data) {
              setCart(res.data);
              if (res.data.couponError) {
                showToast(res.data.couponError, 'info');
              }
            }
          } catch (err: any) {
            if (qtySeqRef.current[variantId] === seq) {
              showToast(err.message || 'Could not update quantity', 'error');
              await refreshCart();
            }
          } finally {
            resolve();
          }
        }, 100);
      });
    },
    [refreshCart, showToast]
  );

  const removeFromCart = useCallback(
    async (variantId: string) => {
      if (qtyDebounceRef.current[variantId]) {
        clearTimeout(qtyDebounceRef.current[variantId]);
      }
      qtySeqRef.current[variantId] = (qtySeqRef.current[variantId] || 0) + 1;
      setCart((prev) => recomputeCartOptimistic(prev, prev.items.filter((i) => i.variant._id !== variantId)));
      try {
        const res = await apiFetch<{ data: CartState }>(`/cart/items/${variantId}`, { method: 'DELETE' });
        setCart(res.data);
        showToast(res.data?.couponError || 'Removed from bag', 'info');
      } catch (err: any) {
        showToast(err.message || 'Failed to remove item', 'error');
        refreshCart().catch(() => {});
      }
    },
    [refreshCart, showToast]
  );

  const applyCoupon = useCallback(
    async (code: string) => {
      const res = await apiFetch<{ data: CartState }>('/cart/coupon', {
        method: 'POST',
        body: JSON.stringify({ code })
      });
      setCart(res.data);
      showToast(`Coupon ${code.toUpperCase()} applied`);
    },
    [showToast]
  );

  const removeCoupon = useCallback(async () => {
    const res = await apiFetch<{ data: CartState }>('/cart/coupon', { method: 'DELETE' });
    setCart(res.data);
    showToast('Coupon removed', 'info');
  }, [showToast]);

  const toggleCompare = useCallback(
    (product: Product) => {
      setCompareList((prev) => {
        const exists = prev.some((p) => p._id === product._id);
        if (exists) return prev.filter((p) => p._id !== product._id);
        if (prev.length >= 3) {
          showToast('You can compare up to 3 fragrances at a time', 'info');
          return prev;
        }
        showToast(`${product.name} added to comparison`);
        return [...prev, product];
      });
    },
    [showToast]
  );

  const clearCompare = useCallback(() => setCompareList([]), []);

  const recordRecentlyViewed = useCallback((product: Product) => {
    setRecentlyViewed((prev) => {
      const next = [product, ...prev.filter((p) => p._id !== product._id)].slice(0, 6);
      try {
        localStorage.setItem('astar_recently_viewed', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  return (
    <StoreContext.Provider
      value={{
        user,
        authLoading,
        cart,
        cartLoading,
        compareList,
        recentlyViewed,
        refreshAuth,
        refreshCart,
        loginWithTokens,
        logout,
        addToCart,
        updateCartQty,
        removeFromCart,
        applyCoupon,
        removeCoupon,
        toggleCompare,
        clearCompare,
        recordRecentlyViewed,
        showToast,
        authModalOpen,
        authModalTab,
        openAuthModal,
        closeAuthModal,
        websiteSettings,
        websiteLoaded,
        refreshWebsiteSettings
      }}
    >
      {children}
      {/* Toast Notifications (Upper Right, below header) */}
      <div className="fixed top-[76px] right-4 sm:top-[92px] sm:right-6 z-[70] flex flex-col items-end gap-2 max-w-[calc(100vw-2rem)] sm:max-w-sm pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto w-full sm:w-auto px-4 py-3 rounded-xl shadow-xl border text-xs sm:text-sm font-medium transition-all ${
              t.type === 'error'
                ? 'bg-[#111111] text-red-300 border-red-700'
                : t.type === 'info'
                ? 'bg-[#F8F6F1] text-[#111111] border-[#C6A46A]'
                : 'bg-[#111111] text-[#F8F6F1] border-[#C6A46A]'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
