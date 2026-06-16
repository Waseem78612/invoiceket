// PURPOSE: In-memory data cache to eliminate redundant API calls when navigating
//
// Strategy: Stale-While-Revalidate (SWR) + Per-Page Caching
//   1. Cache key includes page + filters → each unique page is cached separately
//   2. If cached data exists → return it IMMEDIATELY (no skeleton, no wait)
//   3. Always revalidate in background if data is older than STALE_MS
//   4. If no cache → fetch fresh, show skeleton once, then cache it
//
// Result:
//   - Page 1 of invoices cached separately from Page 2
//   - Switching filters (paid/unpaid) hits different cache keys
//   - Going back to a previously visited page = instant, no API call
//   - After a mutation (create/edit/delete), only affected keys are invalidated

import { createContext, useContext, useRef, useCallback } from "react";

const DataCacheContext = createContext(null);

// How long before cached data is considered stale and needs background refresh
// 30s = good balance: fresh enough for business data, avoids hammering the API
const STALE_MS = 30_000;

// Max number of cache entries to keep in memory (LRU eviction)
// Prevents unbounded memory growth when navigating many pages
const MAX_CACHE_ENTRIES = 100;

export const DataCacheProvider = ({ children }) => {
  // useRef stores cache without triggering re-renders
  // Shape: Map<key, { data, fetchedAt }>
  // Using Map (vs plain object) to preserve insertion order for LRU eviction
  const cache = useRef(new Map());

  // ── getCache ─────────────────────────────────────────────────────────────
  // Returns { data, isFresh } if cached, or null if not
  const getCache = useCallback((key) => {
    const entry = cache.current.get(key);
    if (!entry) return null;
    const isFresh = Date.now() - entry.fetchedAt < STALE_MS;
    return { data: entry.data, isFresh };
  }, []);

  // ── setCache ─────────────────────────────────────────────────────────────
  // Stores data with current timestamp + LRU eviction when over limit
  const setCache = useCallback((key, data) => {
    const c = cache.current;

    // If key already exists, delete it first so re-insertion puts it at end (LRU)
    if (c.has(key)) c.delete(key);

    // Evict oldest entry if over limit
    if (c.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = c.keys().next().value;
      c.delete(oldestKey);
    }

    c.set(key, { data, fetchedAt: Date.now() });
  }, []);

  // ── invalidate ───────────────────────────────────────────────────────────
  // Remove entries matching a key prefix — e.g. invalidate("invoices")
  // removes "invoices:page=1:...", "invoices:page=2:...", etc.
  const invalidate = useCallback((prefix) => {
    const c = cache.current;
    for (const key of c.keys()) {
      if (key === prefix || key.startsWith(prefix + ":") || key.startsWith(prefix)) {
        c.delete(key);
      }
    }
  }, []);

  // ── invalidateAll ─────────────────────────────────────────────────────────
  const invalidateAll = useCallback(() => {
    cache.current = new Map();
  }, []);

  // ── buildKey ──────────────────────────────────────────────────────────────
  // Build a consistent, unique cache key from a base name + params object
  // Example: buildKey("invoices", { page:2, status:"paid" })
  //        → "invoices:page=2:status=paid"
  // This means page 1 and page 2 are stored separately in cache
  const buildKey = useCallback((base, params = {}) => {
    const parts = Object.entries(params)
      .filter(([, v]) => v !== "" && v !== null && v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b)) // Sort for consistency
      .map(([k, v]) => `${k}=${v}`)
      .join(":");
    return parts ? `${base}:${parts}` : base;
  }, []);

  // ── smartFetch ────────────────────────────────────────────────────────────
  // Core caching function. Use this instead of raw api.get() everywhere.
  //
  // Parameters:
  //   key     = unique string (use buildKey for paginated data)
  //   fetcher = async function that calls the API
  //   options = { onData(data), onError(err) }
  //
  // Flow:
  //   FRESH CACHE  → onData immediately, skip fetch
  //   STALE CACHE  → onData immediately, then refresh silently in background
  //   CACHE MISS   → fetch fresh, onData, save to cache
  const smartFetch = useCallback(
    async (key, fetcher, { onData, onError } = {}) => {
      const cached = getCache(key);

      if (cached) {
        onData?.(cached.data); // Instant — no skeleton, no wait

        if (!cached.isFresh) {
          // Stale: show cached data now, refresh silently in background
          try {
            const fresh = await fetcher();
            setCache(key, fresh);
            onData?.(fresh); // Update UI with fresh data
          } catch (err) {
            console.warn("Background revalidation failed for", key, err);
          }
        }
        return cached.data;
      }

      // No cache — must fetch (skeleton shows during this wait)
      try {
        const data = await fetcher();
        setCache(key, data);
        onData?.(data);
        return data;
      } catch (err) {
        onError?.(err);
        throw err;
      }
    },
    [getCache, setCache],
  );

  return (
    <DataCacheContext.Provider
      value={{ smartFetch, getCache, setCache, buildKey, invalidate, invalidateAll }}
    >
      {children}
    </DataCacheContext.Provider>
  );
};

export const useDataCache = () => useContext(DataCacheContext);
