/**
 * Bounded LRU + TTL in-memory cache with in-flight promise coalescing
 * (thundering-herd / cache-stampede protection) and tenant-level tag invalidation.
 */

export interface CacheStats {
  size: number;
  maxEntries: number;
  defaultTtlMs: number;
  hits: number;
  misses: number;
  coalesced: number;
  evictions: number;
  invalidations: number;
  hitRate: number;
}

interface CacheEntry<V> {
  value: V;
  expiresAt: number;
  tag?: string;
}

function readCacheEnvInt(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export class LruTtlCache<V = unknown> {
  private readonly store = new Map<string, CacheEntry<V>>();
  private readonly inflight = new Map<string, Promise<V>>();
  private readonly maxEntries: number;
  private readonly defaultTtlMs: number;
  private hits = 0;
  private misses = 0;
  private coalesced = 0;
  private evictions = 0;
  private invalidations = 0;

  constructor(options: { maxEntries: number; defaultTtlMs: number }) {
    this.maxEntries = Math.max(10, options.maxEntries);
    this.defaultTtlMs = Math.max(0, options.defaultTtlMs);
  }

  public get(key: string): V | undefined {
    const entry = this.store.get(key);
    if (!entry) {
      this.misses += 1;
      return undefined;
    }
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      this.misses += 1;
      return undefined;
    }
    // Refresh LRU order (move to tail)
    this.store.delete(key);
    this.store.set(key, entry);
    this.hits += 1;
    return entry.value;
  }

  public set(key: string, value: V, ttlMs = this.defaultTtlMs, tag?: string): void {
    if (ttlMs <= 0) return;
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      // Evict expired first, otherwise oldest (LRU) entry
      const now = Date.now();
      let freed = false;
      for (const [k, e] of this.store.entries()) {
        if (e.expiresAt <= now) {
          this.store.delete(k);
          this.evictions += 1;
          freed = true;
          if (this.store.size < this.maxEntries) break;
        }
      }
      if (!freed && this.store.size >= this.maxEntries) {
        const oldest = this.store.keys().next().value;
        if (oldest !== undefined) {
          this.store.delete(oldest);
          this.evictions += 1;
        }
      }
    }
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs, tag });
  }

  /**
   * Returns cached value or executes `compute()` once across concurrent callers
   * requesting the exact same key (stampede / thundering-herd protection).
   */
  public async getOrSet(
    key: string,
    compute: () => Promise<V>,
    options?: { ttlMs?: number; tag?: string; bypassCache?: boolean }
  ): Promise<V> {
    const ttlMs = options?.ttlMs ?? this.defaultTtlMs;
    if (ttlMs <= 0 || options?.bypassCache) {
      const value = await compute();
      if (ttlMs > 0) this.set(key, value, ttlMs, options?.tag);
      return value;
    }

    const cached = this.get(key);
    if (cached !== undefined) return cached;

    const existing = this.inflight.get(key);
    if (existing) {
      this.coalesced += 1;
      return existing;
    }

    const p = compute()
      .then((value) => {
        this.set(key, value, ttlMs, options?.tag);
        return value;
      })
      .finally(() => {
        if (this.inflight.get(key) === p) {
          this.inflight.delete(key);
        }
      });

    this.inflight.set(key, p);
    return p;
  }

  public delete(key: string): boolean {
    const removed = this.store.delete(key);
    if (removed) this.invalidations += 1;
    return removed;
  }

  public deleteByPrefix(prefix: string): number {
    let count = 0;
    for (const k of Array.from(this.store.keys())) {
      if (k.startsWith(prefix)) {
        this.store.delete(k);
        count += 1;
      }
    }
    if (count > 0) this.invalidations += count;
    return count;
  }

  public deleteByTag(tag: string): number {
    let count = 0;
    for (const [k, entry] of Array.from(this.store.entries())) {
      if (entry.tag === tag) {
        this.store.delete(k);
        count += 1;
      }
    }
    if (count > 0) this.invalidations += count;
    return count;
  }

  public clear(): void {
    const n = this.store.size;
    this.store.clear();
    this.inflight.clear();
    this.invalidations += n;
  }

  public stats(): CacheStats {
    const total = this.hits + this.misses;
    return {
      size: this.store.size,
      maxEntries: this.maxEntries,
      defaultTtlMs: this.defaultTtlMs,
      hits: this.hits,
      misses: this.misses,
      coalesced: this.coalesced,
      evictions: this.evictions,
      invalidations: this.invalidations,
      hitRate: total > 0 ? Math.round((this.hits / total) * 1000) / 10 : 0,
    };
  }
}

interface GlobalCaches {
  dashboard: LruTtlCache<unknown>;
  session: LruTtlCache<unknown>;
  license: LruTtlCache<unknown>;
}

const gc = globalThis as unknown as { __bravoServiceCaches?: GlobalCaches };

function getCaches(): GlobalCaches {
  if (!gc.__bravoServiceCaches) {
    gc.__bravoServiceCaches = {
      dashboard: new LruTtlCache({
        maxEntries: readCacheEnvInt('BRAVO_DASHBOARD_CACHE_MAX', 1000, 50, 20_000),
        defaultTtlMs: readCacheEnvInt('BRAVO_DASHBOARD_CACHE_TTL_MS', 20_000, 0, 300_000),
      }),
      session: new LruTtlCache({
        maxEntries: readCacheEnvInt('BRAVO_SESSION_CACHE_MAX', 10_000, 100, 100_000),
        defaultTtlMs: readCacheEnvInt('BRAVO_SESSION_CACHE_TTL_MS', 5_000, 0, 60_000),
      }),
      license: new LruTtlCache({
        maxEntries: readCacheEnvInt('BRAVO_LICENSE_CACHE_MAX', 2_000, 50, 50_000),
        defaultTtlMs: readCacheEnvInt('BRAVO_LICENSE_CACHE_TTL_MS', 15_000, 0, 300_000),
      }),
    };
  }
  return gc.__bravoServiceCaches;
}

export function getDashboardCache() {
  return getCaches().dashboard;
}

export function getSessionCache() {
  return getCaches().session;
}

export function getLicenseCache() {
  return getCaches().license;
}

export function invalidateTenantDashboardCache(tenantSlug: string, dataDir?: string): number {
  const c = getCaches().dashboard;
  if (dataDir) {
    return c.deleteByPrefix(`${dataDir}:${tenantSlug}:`);
  }
  return c.deleteByTag(`tenant:${tenantSlug}`);
}

export function invalidateSessionByTokenHash(tokenHash: string, dataDir?: string): number {
  const c = getCaches().session;
  if (dataDir) {
    return c.delete(`${dataDir}:${tokenHash}`) ? 1 : 0;
  }
  let removed = 0;
  // Clear matching token hash regardless of dataDir
  c.deleteByTag(`tok:${tokenHash}`);
  removed += 1;
  return removed;
}

export function invalidateTenantSessionCache(tenantSlug: string): number {
  return getCaches().session.deleteByTag(`tenant:${tenantSlug}`);
}

export function invalidateLicenseCache(tenantSlug: string, dataDir?: string): number {
  const c = getCaches().license;
  if (dataDir) {
    return c.delete(`${dataDir}:${tenantSlug}`) ? 1 : 0;
  }
  return c.deleteByTag(`tenant:${tenantSlug}`);
}

export function invalidateAllTenantCaches(tenantSlug: string, dataDir?: string): void {
  invalidateTenantDashboardCache(tenantSlug, dataDir);
  invalidateTenantSessionCache(tenantSlug);
  invalidateLicenseCache(tenantSlug, dataDir);
}

export function clearAllServiceCaches(): void {
  const caches = getCaches();
  caches.dashboard.clear();
  caches.session.clear();
  caches.license.clear();
}

export function getServiceCacheStats() {
  const caches = getCaches();
  return {
    dashboard: caches.dashboard.stats(),
    session: caches.session.stats(),
    license: caches.license.stats(),
  };
}
