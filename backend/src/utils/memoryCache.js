const cacheStore = new Map();

/**
 * Lightweight bounded in-memory TTL cache strictly for public, non-user data.
 * Never store user-specific, cart, checkout, or admin-private data here.
 */
export function getCached(key) {
  const entry = cacheStore.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    cacheStore.delete(key);
    return undefined;
  }
  return entry.value;
}

export function setCached(key, value, ttlMs = 30000) {
  if (cacheStore.size > 500) {
    // Evict oldest entry to keep memory bounded
    const oldestKey = cacheStore.keys().next().value;
    if (oldestKey !== undefined) cacheStore.delete(oldestKey);
  }
  cacheStore.set(key, {
    value,
    expiresAt: Date.now() + ttlMs
  });
  return value;
}

export function invalidateCachePrefix(prefix) {
  for (const key of cacheStore.keys()) {
    if (key.startsWith(prefix)) {
      cacheStore.delete(key);
    }
  }
}

export function clearAllCache() {
  cacheStore.clear();
}
