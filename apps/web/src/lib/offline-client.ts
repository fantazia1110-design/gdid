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

const QUEUE_KEY = 'bravo_erp_offline_queue_v1';
const CACHE_PREFIX = 'bravo_erp_cache_v1_';
const LICENSE_KEY = 'bravo_erp_license_cache_v1';
const DEVICE_KEY = 'bravo_erp_device_id_v1';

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

let memoryDeviceId: string | null = null;

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'web-ssr';
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = `web-${safeRandomId().slice(0, 12)}`;
      localStorage.setItem(DEVICE_KEY, id);
    }
    memoryDeviceId = id;
    return id;
  } catch {
    if (!memoryDeviceId) memoryDeviceId = `web-${safeRandomId().slice(0, 12)}`;
    return memoryDeviceId;
  }
}

export function loadOfflineQueue(): BrowserOfflineOp[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as BrowserOfflineOp[]) : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(ops: BrowserOfflineOp[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(ops));
  } catch {
    // ignore restricted iframe storage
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
  try {
    localStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify({ cachedAt: new Date().toISOString(), data }));
  } catch {
    // ignore storage quota errors
  }
}

export function readCachedApiResponse<T = unknown>(key: string): { cachedAt: string; data: T } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${key}`);
    return raw ? (JSON.parse(raw) as { cachedAt: string; data: T }) : null;
  } catch {
    return null;
  }
}

export function cacheLicenseSnapshot(license: unknown): void {
  if (typeof window === 'undefined' || !license) return;
  try {
    localStorage.setItem(LICENSE_KEY, JSON.stringify({ cachedAt: new Date().toISOString(), license }));
  } catch {
    // ignore
  }
}

export function readCachedLicenseSnapshot(): { cachedAt: string; license: unknown } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LICENSE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
