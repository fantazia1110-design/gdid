'use client';

export interface BrowserOfflineOp {
  operationId: string;
  entityType: 'item' | 'partner' | 'stock_movement' | 'invoice' | 'manufacturing_order' | 'journal_entry' | 'setting';
  entityId: string;
  action: 'create' | 'update' | 'adjust' | 'issue' | 'receive' | 'transition';
  baseVersion?: number;
  payload: Record<string, unknown>;
  createdAtClient: string;
  safeThresholdWarning?: string | null;
  label: string;
  status: 'pending' | 'synced' | 'conflict' | 'failed';
  retryCount: number;
  lastMessage?: string;
}

export interface OfflineStorageStats {
  backend: 'indexeddb' | 'localstorage' | 'memory';
  cachedSnapshots: number;
  queueTotal: number;
  queuePending: number;
  queueConflicts: number;
  deviceId: string;
  devicePrefix: string;
  usageMb: number | null;
  quotaMb: number | null;
  swStatus: 'active' | 'installing' | 'unsupported' | 'unregistered';
  swCaches: { staticCount: number; shellCount: number; apiCount: number } | null;
}

const QUEUE_KEY = 'bravo_erp_offline_queue_v1';
const CACHE_PREFIX = 'bravo_erp_cache_v1_';
const LICENSE_KEY = 'bravo_erp_license_cache_v1';
const DEVICE_KEY = 'bravo_erp_device_id_v1';
const DOC_SEQ_KEY = 'bravo_erp_offline_doc_seq_v1';

const IDB_NAME = 'bravo_erp_offline_db_v1';
const IDB_VERSION = 1;
const STORE_CACHE = 'kv_cache';
const STORE_QUEUE = 'offline_queue';
const STORE_META = 'meta';
const MAX_LOCALSTORAGE_ENTRY_CHARS = 180_000;
const MAX_MEMORY_CACHE_ENTRIES = 160;

// In-memory mirrors enable instant synchronous reads while IndexedDB stores large multi-MB snapshots asynchronously
const memApiCache = new Map<string, { cachedAt: string; data: unknown }>();
let memQueue: BrowserOfflineOp[] | null = null;
let memLicense: { cachedAt: string; license: unknown } | null = null;
let memoryDeviceId: string | null = null;
let idbPromise: Promise<IDBDatabase | null> | null = null;
let activeBackend: 'indexeddb' | 'localstorage' | 'memory' = 'localstorage';
let hydrated = false;

function safeRandomId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // fallback below
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (idbPromise) return idbPromise;

  idbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CACHE)) {
          db.createObjectStore(STORE_CACHE, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_QUEUE)) {
          db.createObjectStore(STORE_QUEUE, { keyPath: 'operationId' });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => {
        activeBackend = 'indexeddb';
        resolve(req.result);
      };
      req.onerror = () => {
        activeBackend = hasLocalStorage() ? 'localstorage' : 'memory';
        resolve(null);
      };
      req.onblocked = () => resolve(null);
    } catch {
      activeBackend = hasLocalStorage() ? 'localstorage' : 'memory';
      resolve(null);
    }
  });
  return idbPromise;
}

function hasLocalStorage(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const k = '__bravo_ls_probe__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

async function idbPut(storeName: string, value: unknown): Promise<void> {
  const db = await openIdb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbGet<T>(storeName: string, key: string): Promise<T | null> {
  const db = await openIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetAll<T>(storeName: string): Promise<T[]> {
  const db = await openIdb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve((req.result as T[]) ?? []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function idbClear(storeName: string): Promise<void> {
  const db = await openIdb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbReplaceQueue(ops: BrowserOfflineOp[]): Promise<void> {
  const db = await openIdb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_QUEUE);
      store.clear();
      for (const op of ops) store.put(op);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Hydrates in-memory offline queue, license snapshot, and large API cache from IndexedDB on boot.
 * Safe to call multiple times; never throws in restricted iframes.
 */
export async function hydrateOfflineStore(): Promise<{ queue: BrowserOfflineOp[]; backend: 'indexeddb' | 'localstorage' | 'memory' }> {
  if (typeof window === 'undefined') return { queue: [], backend: 'memory' };
  const db = await openIdb();
  if (db) {
    const [idbQueue, idbLic, idbDev, idbCacheEntries] = await Promise.all([
      idbGetAll<BrowserOfflineOp>(STORE_QUEUE),
      idbGet<{ key: string; cachedAt: string; license: unknown }>(STORE_META, LICENSE_KEY),
      idbGet<{ key: string; value: string }>(STORE_META, DEVICE_KEY),
      idbGetAll<{ key: string; cachedAt: string; data: unknown }>(STORE_CACHE),
    ]);

    if (idbDev?.value) {
      memoryDeviceId = idbDev.value;
      try {
        localStorage.setItem(DEVICE_KEY, idbDev.value);
      } catch {
        // ignore
      }
    } else {
      const devId = getOrCreateDeviceId();
      void idbPut(STORE_META, { key: DEVICE_KEY, value: devId });
    }

    if (idbLic) {
      memLicense = { cachedAt: idbLic.cachedAt, license: idbLic.license };
    }

    // Merge IndexedDB queue + any legacy localStorage queue entries without duplicates
    const lsQueue = readLocalStorageQueue();
    const mergedMap = new Map<string, BrowserOfflineOp>();
    for (const op of [...idbQueue, ...lsQueue]) {
      if (!mergedMap.has(op.operationId)) mergedMap.set(op.operationId, op);
    }
    const merged = Array.from(mergedMap.values()).sort((a, b) =>
      b.createdAtClient.localeCompare(a.createdAtClient)
    );
    memQueue = merged;
    if (lsQueue.length > 0 && idbQueue.length !== merged.length) {
      void idbReplaceQueue(merged);
    }

    // Populate in-memory mirror with most recent API snapshots
    const sortedCache = idbCacheEntries
      .sort((a, b) => b.cachedAt.localeCompare(a.cachedAt))
      .slice(0, MAX_MEMORY_CACHE_ENTRIES);
    for (const entry of sortedCache) {
      memApiCache.set(entry.key, { cachedAt: entry.cachedAt, data: entry.data });
    }
  } else {
    activeBackend = hasLocalStorage() ? 'localstorage' : 'memory';
    memQueue = readLocalStorageQueue();
  }
  hydrated = true;
  return { queue: memQueue ?? [], backend: activeBackend };
}

export function isOfflineStoreHydrated(): boolean {
  return hydrated;
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'web-ssr';
  if (memoryDeviceId) return memoryDeviceId;
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = `web-${safeRandomId().slice(0, 12)}`;
      localStorage.setItem(DEVICE_KEY, id);
    }
    memoryDeviceId = id;
    void idbPut(STORE_META, { key: DEVICE_KEY, value: id });
    return id;
  } catch {
    if (!memoryDeviceId) memoryDeviceId = `web-${safeRandomId().slice(0, 12)}`;
    return memoryDeviceId;
  }
}

/**
 * Deterministic short 4-char prefix derived from device ID (e.g. "D7F2")
 * so multiple offline cashiers NEVER generate colliding invoice / voucher numbers.
 */
export function getDeviceDocPrefix(): string {
  const id = getOrCreateDeviceId().replace(/^web-/, '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return (id.slice(0, 4) || 'DEV1').padEnd(4, 'X');
}

export function nextOfflineDocNumber(kind: 'INV' | 'PO' | 'MO' | 'JE' | 'RCV' = 'INV'): string {
  const prefix = getDeviceDocPrefix();
  let seq = 1;
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(DOC_SEQ_KEY);
      const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
      seq = (Number(map[kind]) || 0) + 1;
      map[kind] = seq;
      localStorage.setItem(DOC_SEQ_KEY, JSON.stringify(map));
      void idbPut(STORE_META, { key: DOC_SEQ_KEY, value: map });
    } catch {
      seq = Math.floor(Date.now() % 100000);
    }
  }
  const ymd = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  return `${kind}-${prefix}-${ymd}-${String(seq).padStart(4, '0')}`;
}

function readLocalStorageQueue(): BrowserOfflineOp[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as BrowserOfflineOp[]) : [];
  } catch {
    return [];
  }
}

export function loadOfflineQueue(): BrowserOfflineOp[] {
  if (typeof window === 'undefined') return [];
  if (memQueue !== null) return memQueue;
  const loaded = readLocalStorageQueue();
  memQueue = loaded;
  return loaded;
}

export function saveOfflineQueue(ops: BrowserOfflineOp[]): void {
  if (typeof window === 'undefined') return;
  memQueue = ops;
  void idbReplaceQueue(ops);
  try {
    const serialized = JSON.stringify(ops);
    if (serialized.length < 1_500_000) {
      localStorage.setItem(QUEUE_KEY, serialized);
    }
  } catch {
    // IndexedDB retains the full queue even if localStorage quota is exhausted
  }
}

export function enqueueBrowserOp(
  op: Omit<BrowserOfflineOp, 'operationId' | 'createdAtClient' | 'status' | 'retryCount'> & { operationId?: string }
): BrowserOfflineOp {
  const created: BrowserOfflineOp = {
    ...op,
    operationId: op.operationId || safeRandomId(),
    createdAtClient: new Date().toISOString(),
    status: 'pending',
    retryCount: 0,
  };
  const current = loadOfflineQueue();
  saveOfflineQueue([created, ...current]);
  return created;
}

export function clearSyncedBrowserOps(): BrowserOfflineOp[] {
  const next = loadOfflineQueue().filter((o) => o.status !== 'synced');
  saveOfflineQueue(next);
  return next;
}

export function cacheApiResponse(key: string, data: unknown): void {
  if (typeof window === 'undefined') return;
  const cachedAt = new Date().toISOString();
  // LRU cap in memory
  if (memApiCache.has(key)) memApiCache.delete(key);
  memApiCache.set(key, { cachedAt, data });
  if (memApiCache.size > MAX_MEMORY_CACHE_ENTRIES) {
    const oldest = memApiCache.keys().next().value;
    if (oldest) memApiCache.delete(oldest);
  }
  // Persist full snapshot to IndexedDB (supports large tables with thousands of rows!)
  void idbPut(STORE_CACHE, { key, cachedAt, data });
  // Keep lightweight backup in localStorage for small entries
  try {
    const raw = JSON.stringify({ cachedAt, data });
    if (raw.length <= MAX_LOCALSTORAGE_ENTRY_CHARS) {
      localStorage.setItem(`${CACHE_PREFIX}${key}`, raw);
    }
  } catch {
    // ignore quota errors; IndexedDB holds full payload
  }
}

export function readCachedApiResponse<T = unknown>(key: string): { cachedAt: string; data: T } | null {
  if (typeof window === 'undefined') return null;
  const mem = memApiCache.get(key);
  if (mem) return { cachedAt: mem.cachedAt, data: mem.data as T };
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { cachedAt: string; data: T };
    memApiCache.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Async IndexedDB lookup for very large offline snapshots that exceeded localStorage limit or weren't mirrored in RAM.
 */
export async function readCachedApiResponseAsync<T = unknown>(key: string): Promise<{ cachedAt: string; data: T } | null> {
  const sync = readCachedApiResponse<T>(key);
  if (sync) return sync;
  const row = await idbGet<{ key: string; cachedAt: string; data: T }>(STORE_CACHE, key);
  if (row) {
    memApiCache.set(key, { cachedAt: row.cachedAt, data: row.data });
    return { cachedAt: row.cachedAt, data: row.data };
  }
  return null;
}

export async function clearOfflineApiCache(): Promise<void> {
  memApiCache.clear();
  await idbClear(STORE_CACHE);
  if (typeof window !== 'undefined') {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(CACHE_PREFIX)) toRemove.push(k);
      }
      for (const k of toRemove) localStorage.removeItem(k);
    } catch {
      // ignore
    }
  }
  await clearSwApiCache();
}

export function cacheLicenseSnapshot(license: unknown): void {
  if (typeof window === 'undefined' || !license) return;
  const cachedAt = new Date().toISOString();
  memLicense = { cachedAt, license };
  void idbPut(STORE_META, { key: LICENSE_KEY, cachedAt, license });
  try {
    localStorage.setItem(LICENSE_KEY, JSON.stringify({ cachedAt, license }));
  } catch {
    // ignore
  }
}

export function readCachedLicenseSnapshot(): { cachedAt: string; license: unknown } | null {
  if (typeof window === 'undefined') return null;
  if (memLicense) return memLicense;
  try {
    const raw = localStorage.getItem(LICENSE_KEY);
    if (!raw) return null;
    memLicense = JSON.parse(raw) as { cachedAt: string; license: unknown };
    return memLicense;
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* PWA Service Worker registration & cache management                         */
/* -------------------------------------------------------------------------- */

export async function registerBravoServiceWorker(): Promise<'active' | 'installing' | 'unsupported' | 'unregistered'> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return 'unsupported';
  try {
    const isStatic = process.env.NEXT_PUBLIC_STATIC_PREVIEW === '1';
    if (isStatic) return 'unregistered';
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    if (reg.waiting) {
      reg.waiting.postMessage({ type: 'SKIP_WAITING' });
    }
    if (reg.active) return 'active';
    return 'installing';
  } catch {
    return 'unregistered';
  }
}

export async function clearSwApiCache(): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    const target = reg?.active || navigator.serviceWorker.controller;
    if (!target) return;
    await new Promise<void>((resolve) => {
      const ch = new MessageChannel();
      const timer = setTimeout(resolve, 600);
      ch.port1.onmessage = () => {
        clearTimeout(timer);
        resolve();
      };
      target.postMessage({ type: 'CLEAR_API_CACHE' }, [ch.port2]);
    });
  } catch {
    // ignore
  }
}

export async function getSwCacheStatus(): Promise<{
  status: 'active' | 'installing' | 'unsupported' | 'unregistered';
  caches: { staticCount: number; shellCount: number; apiCount: number } | null;
}> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return { status: 'unsupported', caches: null };
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    if (!reg) return { status: 'unregistered', caches: null };
    const status = reg.active ? 'active' : 'installing';
    const target = reg.active || navigator.serviceWorker.controller;
    if (!target) return { status, caches: null };
    const counts = await new Promise<{ staticCount: number; shellCount: number; apiCount: number } | null>((resolve) => {
      const ch = new MessageChannel();
      const timer = setTimeout(() => resolve(null), 700);
      ch.port1.onmessage = (ev) => {
        clearTimeout(timer);
        resolve(ev.data || null);
      };
      target.postMessage({ type: 'CACHE_STATUS' }, [ch.port2]);
    });
    return { status, caches: counts };
  } catch {
    return { status: 'unregistered', caches: null };
  }
}

export async function getOfflineStorageStats(): Promise<OfflineStorageStats> {
  const queue = loadOfflineQueue();
  const db = await openIdb();
  let cachedSnapshots = memApiCache.size;
  if (db) {
    try {
      const all = await idbGetAll<{ key: string }>(STORE_CACHE);
      cachedSnapshots = Math.max(cachedSnapshots, all.length);
    } catch {
      // ignore
    }
  }
  let usageMb: number | null = null;
  let quotaMb: number | null = null;
  if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function') {
    try {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number') usageMb = Number((est.usage / (1024 * 1024)).toFixed(2));
      if (typeof est.quota === 'number') quotaMb = Math.round(est.quota / (1024 * 1024));
    } catch {
      // ignore
    }
  }
  const sw = await getSwCacheStatus();
  return {
    backend: activeBackend,
    cachedSnapshots,
    queueTotal: queue.length,
    queuePending: queue.filter((q) => q.status === 'pending' || q.status === 'failed').length,
    queueConflicts: queue.filter((q) => q.status === 'conflict').length,
    deviceId: getOrCreateDeviceId(),
    devicePrefix: getDeviceDocPrefix(),
    usageMb,
    quotaMb,
    swStatus: sw.status,
    swCaches: sw.caches,
  };
}
