'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { apiFetch } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { getHdImageUrl, PRODUCT_IMAGE_FALLBACK } from '@/lib/imageUrl';

interface SuggestionResult {
  brands: Array<{ _id: string; name: string; slug: string }>;
  products: Array<{
    _id: string;
    name: string;
    slug: string;
    minPrice: number;
    concentration?: string;
    brand?: { name: string };
    images?: Array<{ url: string }>;
  }>;
}

const NAV_LINKS = [
  { href: '/shop', label: 'Collection' },
  { href: '/men', label: 'Men' },
  { href: '/women', label: 'Women' },
  { href: '/unisex', label: 'Unisex' },
  { href: '/brands', label: 'Brands' },
  { href: '/best-sellers', label: 'Signature' }
];

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, cart, openAuthModal, websiteSettings } = useStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<SuggestionResult>({ brands: [], products: [] });
  const [searching, setSearching] = useState(false);

  const itemCount = cart.items.reduce((sum, i) => sum + i.quantity, 0);
  const isHome = pathname === '/';
  const transparentHero = isHome && !isScrolled && !searchOpen && !mobileOpen;

  useEffect(() => {
    const onScroll = () => {
      if (pathname === '/') {
        const threshold = window.innerWidth < 640 ? 68 : 84;
        const heroEl = document.getElementById('hero-banner');
        if (heroEl) {
          setIsScrolled(heroEl.getBoundingClientRect().bottom <= threshold);
          return;
        }
        setIsScrolled(window.scrollY >= Math.max(window.innerHeight - threshold, 260));
        return;
      }
      setIsScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [pathname]);

  useEffect(() => {
    if (!searchOpen) return;
    const controller = new AbortController();
    const trimmed = query.trim();
    const delay = trimmed ? 120 : 0;

    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<{ data: SuggestionResult }>(
          `/products/suggestions?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (!controller.signal.aborted) {
          setSuggestions(res.data || { brands: [], products: [] });
        }
      } catch {
        // ignore aborted or transient suggestion errors
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, delay);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, searchOpen]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    setSearchOpen(false);
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/shop');
  };

  return (
    <>
      {/* Animated Header: Transparent over Home Hero -> Solid White on Scroll */}
      <header
        className={`${isHome ? 'fixed top-0 left-0 right-0' : 'sticky top-0'} z-40 transition-all duration-500 ease-out ${
          transparentHero
            ? 'bg-[#FAF8F4]/78 backdrop-blur-md border-b border-black/[0.06] shadow-[0_4px_20px_-14px_rgba(17,17,17,0.15)]'
            : isScrolled
            ? 'bg-white/95 backdrop-blur-lg border-b border-[#E8E3DA] shadow-[0_12px_34px_-18px_rgba(17,17,17,0.18)]'
            : 'bg-white/95 backdrop-blur-md border-b border-[#E8E3DA]'
        }`}
      >
        <div className="w-full px-4 sm:px-8 lg:px-12 h-16 sm:h-20 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 text-[#111111] hover:text-[#9E7E49] transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <Link href="/" className="flex items-center gap-2.5 group shrink-0">
              <img
                src={websiteSettings.logoDarkUrl || '/brand/astar-logo.svg'}
                alt={websiteSettings.storeName || 'ASTAR PERFUME'}
                width={120}
                height={48}
                className="h-9 sm:h-12 w-auto transition-opacity duration-300"
              />
            </Link>
          </div>

          <nav className="hidden lg:flex items-center gap-8 font-label text-[11px] tracking-[0.16em] uppercase font-medium text-[#111111]">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="relative py-1 whitespace-nowrap hover:text-[#9E7E49] transition-colors after:content-[''] after:absolute after:left-0 after:bottom-0 after:h-[1px] after:w-0 hover:after:w-full after:bg-[#C6A46A] after:transition-all after:duration-300"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search fragrances"
              className="p-2 text-[#111111] hover:text-[#9E7E49] transition-colors cursor-pointer"
            >
              <Search className="w-[18px] h-[18px]" />
            </button>

            {user ? (
              <Link
                href="/account"
                aria-label="My Account"
                className="p-2 text-[#111111] hover:text-[#9E7E49] transition-colors flex items-center gap-1.5"
              >
                <User className="w-[18px] h-[18px]" />
                <span className="hidden md:inline font-label text-[11px] tracking-[0.12em] uppercase">
                  {user.name.split(' ')[0]}
                </span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                aria-label="Sign In"
                className="p-2 text-[#111111] hover:text-[#9E7E49] transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <User className="w-[18px] h-[18px]" />
                <span className="hidden md:inline font-label text-[11px] tracking-[0.12em] uppercase">
                  Account
                </span>
              </button>
            )}

            <Link
              href="/cart"
              aria-label="Shopping Bag"
              className="relative p-2 text-[#111111] hover:text-[#9E7E49] transition-colors flex items-center gap-1.5"
            >
              <ShoppingBag className="w-[18px] h-[18px]" />
              {itemCount > 0 && (
                <span className="w-5 h-5 rounded-full bg-[#111111] text-white font-label text-[10px] font-medium flex items-center justify-center transition-colors">
                  {itemCount}
                </span>
              )}
            </Link>
          </div>
        </div>

        {/* Expandable Dynamic Search Bar */}
        {searchOpen && (
          <div className="border-t border-[#E8E3DA] bg-white px-4 py-4 shadow-lg">
            <div className="max-w-3xl mx-auto relative">
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <button
                    type="submit"
                    aria-label="Search fragrances"
                    title="Search"
                    className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[#5E5E5E] hover:text-[#111111] hover:bg-[#E8E3DA]/50 transition-colors absolute left-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    <Search className="w-4 h-4" />
                  </button>
                  <input
                    type="text"
                    autoFocus
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search perfumes, notes, or brands..."
                    className="w-full pl-11 pr-10 py-2.5 bg-[#F8F6F1] border border-[#E8E3DA] rounded-full text-sm text-[#111111] placeholder-[#777777] focus:outline-none focus:border-[#C6A46A]"
                  />
                  {query.trim() && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Clear search query"
                      className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[#777777] hover:text-[#111111] hover:bg-[#E8E3DA]/60 transition-colors absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  aria-label="Close search"
                  className="p-2.5 rounded-full text-[#777777] hover:text-[#111111] hover:bg-[#F8F6F1] transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </form>

              {(searching || suggestions.brands.length > 0 || suggestions.products.length > 0 || query.trim().length > 0) && (
                <div className="mt-2.5 bg-white border border-[#E8E3DA] rounded-2xl shadow-xl p-4">
                  {searching && suggestions.brands.length === 0 && suggestions.products.length === 0 ? (
                    <p className="text-xs text-[#777777] py-2">Searching fragrances...</p>
                  ) : suggestions.brands.length === 0 && suggestions.products.length === 0 ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 py-1 text-xs text-[#6F675C]">
                      <span>No matching perfumes found for &ldquo;{query.trim()}&rdquo;.</span>
                      <button
                        type="button"
                        onClick={handleSearchSubmit}
                        className="font-semibold text-[#8A6A34] hover:underline cursor-pointer"
                      >
                        Browse all fragrances →
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="grid sm:grid-cols-2 gap-4">
                        {suggestions.brands.length > 0 && (
                          <div>
                            <p className="font-label text-[10px] uppercase tracking-[0.2em] text-[#777777] mb-2">
                              {query.trim() ? 'Matching Brands' : 'Featured Houses'}
                            </p>
                            <div className="space-y-1">
                              {suggestions.brands.map((b) => (
                                <Link
                                  key={b._id}
                                  href={`/brands/${b.slug}`}
                                  onClick={() => setSearchOpen(false)}
                                  className="block px-3 py-2 rounded-xl hover:bg-[#F8F6F1] text-sm font-medium text-[#111111] transition-colors"
                                >
                                  {b.name}
                                </Link>
                              ))}
                            </div>
                          </div>
                        )}
                        {suggestions.products.length > 0 && (
                          <div className={suggestions.brands.length === 0 ? 'sm:col-span-2' : ''}>
                            <p className="font-label text-[10px] uppercase tracking-[0.2em] text-[#777777] mb-2">
                              {query.trim() ? 'Matching Perfumes' : 'Popular Fragrances'}
                            </p>
                            <div className="space-y-1">
                              {suggestions.products.map((p) => (
                                <Link
                                  key={p._id}
                                  href={`/product/${p.slug}`}
                                  onClick={() => setSearchOpen(false)}
                                  className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-xl hover:bg-[#F8F6F1] transition-colors"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <img
                                      src={getHdImageUrl(p.images?.[0]?.url, PRODUCT_IMAGE_FALLBACK)}
                                      alt={p.name}
                                      width={36}
                                      height={44}
                                      className="w-9 h-11 rounded-lg object-contain bg-[#F8F6F1] border border-[#E8E3DA] p-0.5 shrink-0"
                                    />
                                    <div className="min-w-0">
                                      <p className="font-display text-sm sm:text-base text-[#111111] truncate">{p.name}</p>
                                      <p className="text-[11px] text-[#777777] truncate">
                                        {[p.brand?.name, p.concentration].filter(Boolean).join(' • ')}
                                      </p>
                                    </div>
                                  </div>
                                  <span className="text-xs font-medium text-[#111111] whitespace-nowrap">
                                    From {formatINR(p.minPrice)}
                                  </span>
                                </Link>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {query.trim() && (
                        <div className="pt-2.5 border-t border-[#F0ECE4] flex justify-end">
                          <Link
                            href={`/search?q=${encodeURIComponent(query.trim())}`}
                            onClick={() => setSearchOpen(false)}
                            className="inline-flex items-center gap-1.5 font-label text-[11px] uppercase tracking-[0.16em] font-semibold text-[#8A6A34] hover:text-[#111111] transition-colors"
                          >
                            <Search className="w-3.5 h-3.5" /> View all results for &ldquo;{query.trim()}&rdquo;
                          </Link>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 lg:hidden" onClick={() => setMobileOpen(false)}>
          <div
            className="w-[85vw] max-w-xs h-full bg-[#F8F6F1] p-6 sm:p-7 flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between mb-8">
                <span className="font-brand text-lg tracking-[0.24em] text-[#111111]">ASTAR PERFUME</span>
                <button type="button" onClick={() => setMobileOpen(false)} aria-label="Close menu">
                  <X className="w-5 h-5 text-[#111111]" />
                </button>
              </div>
              <div className="space-y-1">
                {NAV_LINKS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className="block py-3 font-label text-xs uppercase tracking-[0.18em] text-[#111111] border-b border-[#E8E3DA] hover:text-[#C6A46A]"
                  >
                    {item.label}
                  </Link>
                ))}
                <Link
                  href="/track-order"
                  onClick={() => setMobileOpen(false)}
                  className="block py-3 font-label text-xs uppercase tracking-[0.18em] text-[#111111] border-b border-[#E8E3DA] hover:text-[#C6A46A]"
                >
                  Track Order
                </Link>
                {user ? (
                  <Link
                    href="/account"
                    onClick={() => setMobileOpen(false)}
                    className="block py-3 font-label text-xs uppercase tracking-[0.18em] text-[#111111] border-b border-[#E8E3DA] hover:text-[#C6A46A]"
                  >
                    My Account
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      openAuthModal('login');
                    }}
                    className="w-full text-left py-3 font-label text-xs uppercase tracking-[0.18em] text-[#111111] border-b border-[#E8E3DA] hover:text-[#C6A46A] cursor-pointer"
                  >
                    Sign In / Create Account
                  </button>
                )}
              </div>
            </div>
            <p className="font-display italic text-base text-[#777777]">Discover Your Signature Scent.</p>
          </div>
        </div>
      )}
    </>
  );
}
