import type { Brand, Product } from '@/types';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001/api/v1';

export interface ServerCatalogParams {
  gender?: string;
  fragranceFamily?: string;
  size?: string;
  minPrice?: string;
  maxPrice?: string;
  inStock?: boolean;
  hasDiscount?: boolean;
  isBestSeller?: boolean;
  isNewArrival?: boolean;
  brand?: string;
  search?: string;
  sort?: string;
  page?: number;
  limit?: number;
}

export interface ServerCatalogResult {
  products: Product[];
  brands: Brand[];
  total: number;
  totalPages: number;
  unavailable?: boolean;
}

export async function fetchInitialCatalog(params: ServerCatalogParams = {}): Promise<ServerCatalogResult> {
  try {
    const query = new URLSearchParams();
    query.set('limit', String(params.limit || 12));
    query.set('page', String(params.page || 1));
    query.set('sort', params.sort || 'popular');
    if (params.gender) query.set('gender', params.gender);
    if (params.fragranceFamily) query.set('fragranceFamily', params.fragranceFamily);
    if (params.size) query.set('size', params.size);
    if (params.minPrice) query.set('minPrice', params.minPrice);
    if (params.maxPrice) query.set('maxPrice', params.maxPrice);
    if (params.inStock) query.set('inStock', 'true');
    if (params.hasDiscount) query.set('hasDiscount', 'true');
    if (params.isBestSeller) query.set('isBestSeller', 'true');
    if (params.isNewArrival) query.set('isNewArrival', 'true');
    if (params.brand) query.set('brand', params.brand);
    if (params.search) query.set('search', params.search);

    const [prodRes, brandRes] = await Promise.all([
      fetch(`${API_URL}/products?${query.toString()}`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(4500)
      }),
      fetch(`${API_URL}/brands`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(4500)
      })
    ]);

    if (!prodRes.ok) {
      return {
        products: [],
        brands: [],
        total: 0,
        totalPages: 1,
        unavailable: true
      };
    }

    const prodJson = await prodRes.json();
    const brandJson = brandRes.ok ? await brandRes.json() : { data: [] };

    return {
      products: (prodJson?.data?.items || []) as Product[],
      brands: (brandJson?.data || []) as Brand[],
      total: Number(prodJson?.data?.pagination?.total ?? prodJson?.data?.items?.length ?? 0),
      totalPages: Number(prodJson?.data?.pagination?.totalPages || 1),
      unavailable: false
    };
  } catch {
    return {
      products: [],
      brands: [],
      total: 0,
      totalPages: 1,
      unavailable: true
    };
  }
}
