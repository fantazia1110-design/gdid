'use client';

// Raw dynamic import loaders for all 17 ERP module views.
// Kept in one map so both `next/dynamic` and hover/idle prefetch share the exact same webpack chunk promises.
export const SECTION_LOADERS = {
  dashboard: () => import('../components/modules/DashboardView').then((m) => m.DashboardView),
  formulations: () => import('../components/modules/FormulationsView').then((m) => m.FormulationsView),
  costing: () => import('../components/modules/CostingView').then((m) => m.CostingView),
  inventory: () => import('../components/modules/InventoryView').then((m) => m.InventoryView),
  manufacturing: () => import('../components/modules/ManufacturingView').then((m) => m.ManufacturingView),
  qc: () => import('../components/modules/QcView').then((m) => m.QcView),
  purchasing: () => import('../components/modules/PurchasingView').then((m) => m.PurchasingView),
  sales: () => import('../components/modules/SalesView').then((m) => m.SalesView),
  pos: () => import('../components/modules/PosView').then((m) => m.PosView),
  partners: () => import('../components/modules/PartnersView').then((m) => m.PartnersView),
  accounting: () => import('../components/modules/AccountingView').then((m) => m.AccountingView),
  reports: () => import('../components/modules/ReportsView').then((m) => m.ReportsView),
  courses: () => import('../components/modules/CoursesView').then((m) => m.CoursesView),
  control_plane: () => import('../components/modules/ControlPlaneView').then((m) => m.ControlPlaneView),
  sync_center: () => import('../components/modules/SyncCenterView').then((m) => m.SyncCenterView),
  update_center: () => import('../components/modules/UpdateCenterView').then((m) => m.UpdateCenterView),
  settings: () => import('../components/modules/SettingsView').then((m) => m.SettingsView),
} as const;

const prefetched = new Set<string>();

/** Preloads a section's JS chunk immediately (e.g., on sidebar hover/focus) with deduplication. */
export function prefetchSectionChunk(id: string): void {
  if (typeof window === 'undefined' || prefetched.has(id)) return;
  const loader = SECTION_LOADERS[id as keyof typeof SECTION_LOADERS];
  if (!loader) return;
  prefetched.add(id);
  void loader().catch(() => {
    prefetched.delete(id);
  });
}

let idlePrefetchStarted = false;

/** Gently preloads the most frequently visited module chunks during browser idle time without dropping frames. */
export function scheduleIdleSectionPrefetch(isSuperAdmin: boolean): () => void {
  if (typeof window === 'undefined' || idlePrefetchStarted) return () => {};
  idlePrefetchStarted = true;

  const queue: (keyof typeof SECTION_LOADERS)[] = [
    'pos',
    'sales',
    'inventory',
    'formulations',
    'costing',
    'partners',
    'manufacturing',
    'purchasing',
    'accounting',
    'qc',
    'reports',
    'settings',
    'courses',
    'sync_center',
    ...(isSuperAdmin ? (['control_plane', 'update_center'] as const) : []),
  ];

  let cancelled = false;
  let timerId = 0;
  let idx = 0;

  const ric = (
    window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    }
  ).requestIdleCallback;

  const step = () => {
    if (cancelled || idx >= queue.length) return;
    const nextId = queue[idx++];
    prefetchSectionChunk(nextId);
    if (idx < queue.length) {
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        if (ric) ric(step, { timeout: 1800 });
        else step();
      }, 280);
    }
  };

  timerId = window.setTimeout(() => {
    if (cancelled) return;
    if (ric) ric(step, { timeout: 2000 });
    else step();
  }, 900);

  return () => {
    cancelled = true;
    if (timerId) window.clearTimeout(timerId);
  };
}
