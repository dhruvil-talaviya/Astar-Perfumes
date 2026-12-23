export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001/api/v1';

let accessTokenMemory: string | null = null;
let pendingCustomerRefresh: Promise<{ accessToken: string | null; user: any | null }> | null = null;

export function setAccessToken(token: string | null) {
  accessTokenMemory = token;
}

export function getAccessToken() {
  return accessTokenMemory;
}

export function getCartSessionId(): string {
  if (typeof window === 'undefined') return '';
  let id = localStorage.getItem('astar_cart_session');
  if (!id) {
    id = `guest_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem('astar_cart_session', id);
  }
  return id;
}

export async function refreshCustomerSession(): Promise<{ accessToken: string | null; user: any | null }> {
  if (pendingCustomerRefresh) return pendingCustomerRefresh;
  pendingCustomerRefresh = (async () => {
    try {
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include'
      });
      if (!res.ok) {
        accessTokenMemory = null;
        return { accessToken: null, user: null };
      }
      const json = await res.json().catch(() => ({}));
      const accessToken = json?.data?.accessToken || null;
      const user = json?.data?.user || null;
      accessTokenMemory = accessToken;
      return { accessToken, user };
    } catch {
      accessTokenMemory = null;
      return { accessToken: null, user: null };
    } finally {
      pendingCustomerRefresh = null;
    }
  })();
  return pendingCustomerRefresh;
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit & { skipAuthRefresh?: boolean } = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessTokenMemory) {
    headers.set('Authorization', `Bearer ${accessTokenMemory}`);
  }
  if (typeof window !== 'undefined') {
    headers.set('x-cart-session', getCartSessionId());
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include'
  });

  if (res.status === 401 && !options.skipAuthRefresh && path !== '/auth/refresh') {
    const refreshed = await refreshCustomerSession();
    if (refreshed.accessToken) {
      headers.set('Authorization', `Bearer ${refreshed.accessToken}`);
      const retryRes = await fetch(`${API_URL}${path}`, { ...options, headers, credentials: 'include' });
      const retryJson = await retryRes.json().catch(() => ({}));
      if (!retryRes.ok) {
        throw new Error(retryJson.message || `Request failed (${retryRes.status})`);
      }
      return retryJson;
    }
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json.message || `Request failed (${res.status})`) as Error & {
      status?: number;
      code?: string;
    };
    err.status = res.status;
    err.code = json.code;
    throw err;
  }
  return json;
}
