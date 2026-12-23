import { API_URL } from '@/lib/api';

let adminAccessTokenMemory: string | null = null;
let pendingAdminRefresh: Promise<{ accessToken: string | null; admin: any | null }> | null = null;

export function setAdminAccessToken(token: string | null) {
  adminAccessTokenMemory = token;
}

export function getAdminAccessToken() {
  return adminAccessTokenMemory;
}

export async function refreshAdminSession(): Promise<{ accessToken: string | null; admin: any | null }> {
  if (pendingAdminRefresh) return pendingAdminRefresh;
  pendingAdminRefresh = (async () => {
    try {
      const res = await fetch(`${API_URL}/admin-auth/refresh`, {
        method: 'POST',
        credentials: 'include'
      });
      if (!res.ok) {
        adminAccessTokenMemory = null;
        return { accessToken: null, admin: null };
      }
      const json = await res.json().catch(() => ({}));
      const accessToken = json?.data?.accessToken || null;
      const admin = json?.data?.admin || null;
      adminAccessTokenMemory = accessToken;
      return { accessToken, admin };
    } catch {
      adminAccessTokenMemory = null;
      return { accessToken: null, admin: null };
    } finally {
      pendingAdminRefresh = null;
    }
  })();
  return pendingAdminRefresh;
}

export async function adminFetch<T = any>(
  path: string,
  options: RequestInit & { skipAuthRefresh?: boolean } = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (adminAccessTokenMemory) {
    headers.set('Authorization', `Bearer ${adminAccessTokenMemory}`);
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include'
  });

  if (res.status === 401 && !options.skipAuthRefresh && path !== '/admin-auth/refresh') {
    const refreshed = await refreshAdminSession();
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
