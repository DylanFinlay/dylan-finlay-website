/**
 * Simple in-memory TTL + LRU cache that survives across requests within a
 * warm serverless instance. Prevents duplicate upstream API calls when
 * refreshing, toggling stores, or re-running recent searches.
 */

interface CacheEntry<T> {
  value: T;
  createdAt: number;
  expiresAt: number;
}

export class TtlCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();
  private readonly maxEntries: number;
  private readonly ttlMs: number;

  constructor(maxEntries = 100, ttlMs = 45 * 60 * 1000) {
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
  }

  get(key: string): { value: T; createdAt: number } | null {
    const entry = this.store.get(key);
    if (!entry) return null;

    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }

    // Refresh LRU order
    this.store.delete(key);
    this.store.set(key, entry);
    return { value: entry.value, createdAt: entry.createdAt };
  }

  set(key: string, value: T, customTtlMs?: number): number {
    const now = Date.now();
    const ttl = customTtlMs ?? this.ttlMs;

    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }

    this.store.set(key, {
      value,
      createdAt: now,
      expiresAt: now + ttl,
    });

    return now;
  }
}
