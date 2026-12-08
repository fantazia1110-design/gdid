'use client';

import { buildSafeUtf8Csv, buildXlsxWorkbook, convertUnit as coreConvertUnit, type ExcelSheetDef, type UnitDefinition } from '@bravo/core/client';

export const IS_STATIC_PREVIEW = process.env.NEXT_PUBLIC_STATIC_PREVIEW === '1';
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || '';

export function assetUrl(src: string | null | undefined): string {
  if (!src) return '';
  if (!BASE_PATH) return src;
  if (src.startsWith('http://') || src.startsWith('https://') || src.startsWith('data:') || src.startsWith('blob:')) {
    return src;
  }
  if (src.startsWith(BASE_PATH + '/')) return src;
  if (src.startsWith('/')) return `${BASE_PATH}${src}`;
  return `${BASE_PATH}/${src}`;
}

interface PreviewSnapshot {
  generatedAt: string;
  auths: Record<
    string,
    {
      login: {
        token: string;
        user: {
          id: string;
          email: string;
          fullName: string;
          roleCode: string;
          isSuperAdmin: boolean;
          tenantId: string;
          tenantSlug: string;
          companyName: string;
          baseCurrency: string;
        };
        license: unknown;
        availableTenants: { id: string; slug: string; company_name: string; base_currency: string }[];
      };
      me: {
        authenticated: boolean;
        user: {
          id: string;
          email: string;
          fullName: string;
          roleCode: string;
          isSuperAdmin: boolean;
          tenantId: string;
          tenantSlug: string;
          companyName: string;
          baseCurrency: string;
        };
        license: unknown;
        availableTenants: { id: string; slug: string; company_name: string; base_currency: string }[];
      };
    }
  >;
  tenants: Record<
    string,
    {
      all: { dashboard: Record<string, unknown> };
      worlds: Record<string, Record<string, Record<string, unknown>>>;
      global: Record<string, Record<string, unknown>>;
      formulaDetails: Record<string, Record<string, unknown>>;
      moDetails: Record<string, Record<string, unknown>>;
    }
  >;
}

const PREVIEW_SESSION_KEY = 'bravo_static_preview_session_v1';
const PREVIEW_VISUAL_KEY = 'bravo_static_preview_visual_v1';
const PREVIEW_CENTRAL_LOGS_KEY = 'bravo_static_preview_central_logs_v1';
const PREVIEW_CENTRAL_PATCH_KEY = 'bravo_static_preview_central_patch_v1';
let snapshotCache: PreviewSnapshot | null = null;
let snapshotPromise: Promise<PreviewSnapshot> | null = null;

interface PreviewAuditLogEntry {
  id: string;
  actor: string;
  action: string;
  target_type: string;
  target_id: string;
  created_at: string;
  source: 'central' | 'tenant' | 'platform_update' | 'ui_policy';
  module: string;
  tenantSlug: string | null;
  department: string | null;
  titleAr: string | null;
  summary: string | null;
  version: string | null;
  commitRef: string | null;
  details: Record<string, unknown>;
}

function readPreviewCentralLogs(): PreviewAuditLogEntry[] {
  try {
    const raw = window.localStorage.getItem(PREVIEW_CENTRAL_LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PreviewAuditLogEntry[]) : [];
  } catch {
    return [];
  }
}

function appendPreviewCentralLog(entry: Omit<PreviewAuditLogEntry, 'id' | 'created_at'>): PreviewAuditLogEntry {
  const full: PreviewAuditLogEntry = {
    ...entry,
    id: `pv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    created_at: new Date().toISOString(),
  };
  try {
    const next = [full, ...readPreviewCentralLogs()].slice(0, 120);
    window.localStorage.setItem(PREVIEW_CENTRAL_LOGS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return full;
}

interface PreviewCentralPatch {
  tenants?: Record<string, Record<string, unknown>>;
  devices?: Record<string, { is_blocked: boolean }>;
  tickets?: Record<string, { status: string; notes?: string }>;
  addedTickets?: Array<Record<string, unknown>>;
}

function readPreviewCentralPatch(): PreviewCentralPatch {
  try {
    const raw = window.localStorage.getItem(PREVIEW_CENTRAL_PATCH_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as PreviewCentralPatch) : {};
  } catch {
    return {};
  }
}

function writePreviewCentralPatch(patch: PreviewCentralPatch) {
  try {
    window.localStorage.setItem(PREVIEW_CENTRAL_PATCH_KEY, JSON.stringify(patch));
  } catch {
    // ignore
  }
}

function prefixImageFields<T>(val: T): T {
  if (!BASE_PATH || val == null) return val;
  if (typeof val === 'string') {
    return (val.startsWith('/images/') ? `${BASE_PATH}${val}` : val) as unknown as T;
  }
  if (Array.isArray(val)) {
    return val.map((item) => prefixImageFields(item)) as unknown as T;
  }
  if (typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = prefixImageFields(v);
    }
    return out as T;
  }
  return val;
}

async function loadSnapshot(): Promise<PreviewSnapshot> {
  if (snapshotCache) return snapshotCache;
  if (!snapshotPromise) {
    snapshotPromise = fetch(`${BASE_PATH}/preview-data.json`)
      .then((r) => {
        if (!r.ok) throw new Error('Failed to load preview snapshot');
        return r.json() as Promise<PreviewSnapshot>;
      })
      .then((raw) => {
        snapshotCache = prefixImageFields(raw);
        return snapshotCache;
      });
  }
  return snapshotPromise;
}

function getStoredSession(): { email: string; tenantSlug: string } | null {
  try {
    const raw = window.sessionStorage.getItem(PREVIEW_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { email?: string; tenantSlug?: string };
    if (parsed.email && parsed.tenantSlug) return { email: parsed.email, tenantSlug: parsed.tenantSlug };
  } catch {
    // ignore storage failures
  }
  return null;
}

function setStoredSession(sess: { email: string; tenantSlug: string } | null) {
  try {
    if (!sess) window.sessionStorage.removeItem(PREVIEW_SESSION_KEY);
    else window.sessionStorage.setItem(PREVIEW_SESSION_KEY, JSON.stringify(sess));
  } catch {
    // ignore
  }
}

function jsonResp(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function getHeader(headers: HeadersInit | undefined, name: string): string | null {
  if (!headers) return null;
  const lower = name.toLowerCase();
  if (headers instanceof Headers) return headers.get(name);
  if (Array.isArray(headers)) {
    const hit = headers.find(([k]) => k.toLowerCase() === lower);
    return hit ? hit[1] : null;
  }
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return String(v);
  }
  return null;
}

function buildCsv(headers: string[], rows: (string | number)[][]): string {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\uFEFF' + [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\r\n');
}

function convertSimpleUnit(value: number, fromUnit: string, toUnit: string, density?: number) {
  const massToG: Record<string, number> = { mg: 0.001, g: 1, kg: 1000, ton: 1_000_000 };
  const volToMl: Record<string, number> = { ml: 1, l: 1000 };
  const f = fromUnit.toLowerCase();
  const t = toUnit.toLowerCase();
  if (f === t) return { value, usedDensity: false };
  if (massToG[f] && massToG[t]) return { value: (value * massToG[f]) / massToG[t], usedDensity: false };
  if (volToMl[f] && volToMl[t]) return { value: (value * volToMl[f]) / volToMl[t], usedDensity: false };
  const d = density && density > 0 ? density : 1;
  if (massToG[f] && volToMl[t]) return { value: (value * massToG[f]) / d / volToMl[t], usedDensity: true };
  if (volToMl[f] && massToG[t]) return { value: (value * volToMl[f] * d) / massToG[t], usedDensity: true };
  return { value, usedDensity: false };
}

async function handleStaticPreviewFetch(inputUrl: string, init?: RequestInit): Promise<Response> {
  const snap = await loadSnapshot();
  const u = new URL(inputUrl, window.location.origin);
  const path = u.pathname.startsWith(BASE_PATH) ? u.pathname.slice(BASE_PATH.length) : u.pathname;
  const method = (init?.method || 'GET').toUpperCase();
  const body = init?.body && typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {};

  // Health
  if (path === '/api/v1/health') {
    return jsonResp(snap.tenants['bravo-elite']?.global?.health || { status: 'ok', mode: 'static-preview' });
  }

  // Auth
  if (path === '/api/v1/auth') {
    if (method === 'GET') {
      const stored = getStoredSession();
      if (!stored) return jsonResp({ authenticated: false }, 401);
      const acct = snap.auths[stored.email];
      if (!acct) return jsonResp({ authenticated: false }, 401);
      const tMeta = acct.me.availableTenants?.find((t) => t.slug === stored.tenantSlug);
      const user = tMeta
        ? { ...acct.me.user, tenantSlug: tMeta.slug, tenantId: tMeta.id, companyName: tMeta.company_name, baseCurrency: tMeta.base_currency }
        : acct.me.user;
      return jsonResp({ ...acct.me, authenticated: true, user });
    }
    if (method === 'POST') {
      const action = String(body.action || '');
      if (action === 'logout') {
        setStoredSession(null);
        return jsonResp({ ok: true });
      }
      if (!action || action === 'login') {
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const acct = snap.auths[email];
        if (!acct || password !== 'Bravo@2027!') {
          return jsonResp({ error: { code: 'INVALID_CREDENTIALS', message: 'بيانات الدخول غير صحيحة (كلمة مرور التجربة: Bravo@2027!)' } }, 401);
        }
        setStoredSession({ email, tenantSlug: acct.login.user.tenantSlug });
        return jsonResp(acct.login);
      }
      if (action === 'switch_tenant') {
        const stored = getStoredSession();
        if (!stored) return jsonResp({ error: 'Unauthorized' }, 401);
        const slug = String(body.tenantSlug || 'bravo-elite');
        if (!snap.tenants[slug]) return jsonResp({ error: 'Tenant not found' }, 404);
        setStoredSession({ email: stored.email, tenantSlug: slug });
        const acct = snap.auths[stored.email];
        const tMeta = acct?.me.availableTenants?.find((t) => t.slug === slug);
        const user = tMeta
          ? { ...acct.me.user, tenantSlug: tMeta.slug, tenantId: tMeta.id, companyName: tMeta.company_name, baseCurrency: tMeta.base_currency }
          : acct?.me.user;
        return jsonResp({ ok: true, user, license: acct?.me.license, availableTenants: acct?.me.availableTenants });
      }
    }
  }

  const stored = getStoredSession();
  const tenantSlug = stored?.tenantSlug || 'bravo-elite';
  const tenant = snap.tenants[tenantSlug] || snap.tenants['bravo-elite'];

  const scopeAll = u.searchParams.get('scope') === 'all';
  const hWorld = getHeader(init?.headers, 'x-bravo-world')?.toLowerCase();
  const qWorld = u.searchParams.get('department')?.toLowerCase();
  const validWorlds = new Set(['detergents', 'cosmetics', 'perfumes']);
  const world = scopeAll
    ? null
    : hWorld && validWorlds.has(hWorld)
      ? hWorld
      : qWorld && validWorlds.has(qWorld)
        ? qWorld
        : null;

  // Settings (persist theme/visual & custom units/packaging changes in localStorage!)
  const previewUnitsKey = `bravo_preview_units_v1_${tenantSlug}`;
  const loadPreviewUnits = (): Record<string, unknown>[] => {
    const seeded = Array.isArray((tenant.global.settings as Record<string, unknown> | undefined)?.units)
      ? ((tenant.global.settings as Record<string, unknown>).units as Record<string, unknown>[])
      : [];
    try {
      const saved = window.localStorage.getItem(previewUnitsKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return seeded.map((u) => ({
      category: u.category ?? (u.code === 'carton' ? 'carton' : u.code === 'pack' ? 'container' : 'measure'),
      is_active: u.is_active !== false,
      ...u,
    }));
  };

  if (path === '/api/v1/settings') {
    const baseSettings = { ...(tenant.global.settings || {}) } as Record<string, unknown>;
    baseSettings.units = loadPreviewUnits();
    try {
      const saved = window.localStorage.getItem(PREVIEW_VISUAL_KEY);
      if (saved) baseSettings.visual = { ...(baseSettings.visual as object), ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    if (method === 'POST') {
      try {
        if (body.visual && typeof body.visual === 'object') {
          window.localStorage.setItem(PREVIEW_VISUAL_KEY, JSON.stringify(body.visual));
        }
      } catch {
        // ignore
      }
      const actor = stored?.email || 'owner@bravo-erp.com';
      if (body.action === 'add_unit') {
        const list = loadPreviewUnits();
        const code = String(body.code || '').trim().toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_.-]/g, '');
        if (!code || !String(body.nameAr || '').trim()) {
          return jsonResp({ error: { code: 'UNIT_INVALID', message: 'يرجى إدخال كود واسم الوحدة' } }, 400);
        }
        if (list.some((u) => String(u.code).toLowerCase() === code)) {
          return jsonResp({ error: { code: 'UNIT_EXISTS', message: `الكود (${code}) موجود بالفعل` } }, 400);
        }
        const created = {
          id: `unit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          code,
          name_ar: String(body.nameAr).trim(),
          name_en: String(body.nameEn || body.nameAr).trim(),
          name_fr: String(body.nameFr || body.nameEn || body.nameAr).trim(),
          dimension: String(body.dimension || 'count'),
          category: String(body.category || 'measure'),
          factor_to_base: String(body.factorToBase || '1'),
          net_weight_g: body.netWeightG ?? null,
          net_volume_ml: body.netVolumeMl ?? null,
          units_per_pack: body.unitsPerPack ?? null,
          inner_unit_code: body.innerUnitCode || null,
          tare_weight_g: body.tareWeightG ?? null,
          dimensions_cm: body.dimensionsCm || null,
          default_cost: body.defaultCost ?? null,
          notes: body.notes || null,
          is_active: body.isActive !== false,
          is_custom: true,
        };
        const next = [...list, created];
        try { window.localStorage.setItem(previewUnitsKey, JSON.stringify(next)); } catch { /* ignore */ }
        appendPreviewCentralLog({
          actor,
          action: 'CUSTOM_UNIT_CREATED',
          target_type: 'unit_of_measure',
          target_id: created.id,
          source: 'tenant',
          module: 'settings',
          tenantSlug,
          department: world,
          titleAr: `إضافة وحدة/عبوة جديدة: ${created.name_ar} (${created.code})`,
          summary: `النوع: ${created.category} · البعد: ${created.dimension} · المعامل: ${created.factor_to_base}`,
          version: null,
          commitRef: null,
          details: { after: created },
        });
        return jsonResp({ id: created.id, unit: created }, 201);
      }
      if (body.action === 'update_unit') {
        const list = loadPreviewUnits();
        const idx = list.findIndex((u) => String(u.id) === String(body.id));
        if (idx === -1) return jsonResp({ error: { code: 'UNIT_NOT_FOUND', message: 'الوحدة غير موجودة' } }, 404);
        const prev = list[idx];
        const updated: Record<string, unknown> = {
          ...prev,
          ...(body.nameAr !== undefined ? { name_ar: String(body.nameAr).trim() } : {}),
          ...(body.nameEn !== undefined ? { name_en: String(body.nameEn).trim() } : {}),
          ...(body.nameFr !== undefined ? { name_fr: String(body.nameFr).trim() } : {}),
          ...(body.category !== undefined ? { category: String(body.category) } : {}),
          ...(prev.is_custom && body.dimension !== undefined ? { dimension: String(body.dimension) } : {}),
          ...(prev.is_custom && body.factorToBase !== undefined ? { factor_to_base: String(body.factorToBase) } : {}),
          ...(body.netWeightG !== undefined ? { net_weight_g: body.netWeightG === '' ? null : body.netWeightG } : {}),
          ...(body.netVolumeMl !== undefined ? { net_volume_ml: body.netVolumeMl === '' ? null : body.netVolumeMl } : {}),
          ...(body.unitsPerPack !== undefined ? { units_per_pack: body.unitsPerPack === '' ? null : body.unitsPerPack } : {}),
          ...(body.innerUnitCode !== undefined ? { inner_unit_code: body.innerUnitCode || null } : {}),
          ...(body.tareWeightG !== undefined ? { tare_weight_g: body.tareWeightG === '' ? null : body.tareWeightG } : {}),
          ...(body.dimensionsCm !== undefined ? { dimensions_cm: body.dimensionsCm || null } : {}),
          ...(body.defaultCost !== undefined ? { default_cost: body.defaultCost === '' ? null : body.defaultCost } : {}),
          ...(body.notes !== undefined ? { notes: body.notes || null } : {}),
          ...(body.isActive !== undefined ? { is_active: Boolean(body.isActive) } : {}),
        };
        list[idx] = updated;
        try { window.localStorage.setItem(previewUnitsKey, JSON.stringify(list)); } catch { /* ignore */ }
        appendPreviewCentralLog({
          actor,
          action: 'CUSTOM_UNIT_UPDATED',
          target_type: 'unit_of_measure',
          target_id: String(updated.id),
          source: 'tenant',
          module: 'settings',
          tenantSlug,
          department: world,
          titleAr: `تعديل وحدة/عبوة: ${String(updated.name_ar)} (${String(updated.code)})`,
          summary: `المعامل: ${String(updated.factor_to_base)}`,
          version: null,
          commitRef: null,
          details: { after: updated },
        });
        return jsonResp({ id: updated.id, unit: updated });
      }
      if (body.action === 'delete_unit') {
        const list = loadPreviewUnits();
        const target = list.find((u) => String(u.id) === String(body.id || body.unitId));
        if (!target) return jsonResp({ error: { code: 'UNIT_NOT_FOUND', message: 'الوحدة غير موجودة' } }, 404);
        if (!target.is_custom) {
          return jsonResp({ error: { code: 'UNIT_BUILTIN_LOCKED', message: 'لا يمكن حذف وحدة أساسية للنظام' } }, 400);
        }
        const next = list.filter((u) => String(u.id) !== String(target.id));
        try { window.localStorage.setItem(previewUnitsKey, JSON.stringify(next)); } catch { /* ignore */ }
        appendPreviewCentralLog({
          actor,
          action: 'CUSTOM_UNIT_DELETED',
          target_type: 'unit_of_measure',
          target_id: String(target.id),
          source: 'tenant',
          module: 'settings',
          tenantSlug,
          department: world,
          titleAr: `حذف وحدة/عبوة: ${String(target.name_ar)} (${String(target.code)})`,
          summary: 'حذف من سجل الوحدات والعبوات',
          version: null,
          commitRef: null,
          details: { before: target },
        });
        return jsonResp({ ok: true, id: target.id, code: target.code });
      }
      if (body.action === 'sync_fx_usd') {
        appendPreviewCentralLog({
          actor,
          action: 'FX_USD_RATES_SYNCED',
          target_type: 'currency',
          target_id: 'USD',
          source: 'tenant',
          module: 'settings',
          tenantSlug,
          department: world,
          titleAr: `تحديث أسعار الصرف المربوطة بالدولار (${String(body.source || 'auto')})`,
          summary: 'إعادة حساب جميع أسعار الصرف المتقاطعة بناءً على الدولار الأمريكي',
          version: null,
          commitRef: null,
          details: { after: { source: body.source || 'auto', usdRates: body.usdRates } },
        });
        return jsonResp({
          anchor: 'USD',
          source: body.source || 'auto',
          usdRates: body.usdRates || {},
          syncedAt: new Date().toISOString(),
          updatedCodes: Object.keys((body.usdRates as object) || {}),
        });
      }
      const engineKey = body.engine && body.key ? `${String(body.engine)}.${String(body.key)}` : 'settings';
      appendPreviewCentralLog({
        actor,
        action: body.action === 'reset' ? 'SETTINGS_RESET_DEFAULTS' : 'SETTING_UPDATED',
        target_type: 'setting',
        target_id: engineKey,
        source: /^(theme|animation|visual_effects|layout)\./i.test(engineKey) ? 'ui_policy' : 'tenant',
        module: 'settings',
        tenantSlug,
        department: world,
        titleAr:
          body.action === 'reset'
            ? `إعادة ضبط الإعدادات الافتراضية (${String(body.engine || 'الكل')})`
            : `تعديل إعداد النظام: ${engineKey}`,
        summary: body.value !== undefined ? `القيمة الجديدة: ${JSON.stringify(body.value)}` : 'تم التحديث في وضع المعاينة',
        version: null,
        commitRef: null,
        details: { after: body },
      });
      return jsonResp({ ok: true, previewOnly: true });
    }
    return jsonResp(baseSettings);
  }

  // Control Plane (supports live audit log & in-browser edits on GitHub Pages!)
  if (path === '/api/v1/control-plane') {
    const actor = stored?.email || 'owner@bravo-erp.com';
    const baseCp = (snap.tenants['bravo-elite']?.global?.['control-plane'] || tenant.global['control-plane'] || {}) as Record<string, unknown>;
    const patch = readPreviewCentralPatch();

    if (method === 'GET') {
      const baseTenants = Array.isArray(baseCp.tenants) ? (baseCp.tenants as Array<Record<string, unknown>>) : [];
      const tenants = baseTenants.map((t) => {
        const p = patch.tenants?.[String(t.id)];
        return p ? { ...t, ...p } : t;
      });
      const baseDevices = Array.isArray(baseCp.devices) ? (baseCp.devices as Array<Record<string, unknown>>) : [];
      const devices = baseDevices.map((d) => {
        const p = patch.devices?.[String(d.id)];
        return p ? { ...d, ...p } : d;
      });
      const baseTickets = Array.isArray(baseCp.tickets) ? (baseCp.tickets as Array<Record<string, unknown>>) : [];
      const tickets = [
        ...(patch.addedTickets || []),
        ...baseTickets.map((tk) => {
          const p = patch.tickets?.[String(tk.id)];
          return p ? { ...tk, ...p } : tk;
        }),
      ];
      const baseLogs = Array.isArray(baseCp.auditLogs) ? (baseCp.auditLogs as PreviewAuditLogEntry[]) : [];
      const auditLogs = [...readPreviewCentralLogs(), ...baseLogs].slice(0, 200);
      const releases = Array.isArray(baseCp.releases) ? (baseCp.releases as Array<Record<string, unknown>>) : [];
      const dayAgo = Date.now() - 86400000;
      const byModule: Record<string, number> = {};
      const actors = new Set<string>();
      let last24hChanges = 0;
      let centralChanges = 0;
      let tenantChanges = 0;
      let systemUpdates = 0;
      let uiChanges = 0;
      for (const l of auditLogs) {
        byModule[l.module] = (byModule[l.module] || 0) + 1;
        if (l.actor) actors.add(l.actor);
        if (Date.parse(l.created_at) >= dayAgo) last24hChanges += 1;
        if (l.source === 'central') centralChanges += 1;
        else if (l.source === 'tenant') tenantChanges += 1;
        else if (l.source === 'platform_update') systemUpdates += 1;
        else if (l.source === 'ui_policy') uiChanges += 1;
      }
      const baseKpis = (baseCp.kpis || {}) as Record<string, unknown>;
      return jsonResp({
        ...baseCp,
        tenants,
        devices,
        tickets,
        auditLogs,
        releases,
        changeStats: {
          totalChanges: auditLogs.length,
          last24hChanges,
          centralChanges,
          tenantChanges,
          systemUpdates,
          uiChanges,
          activeActors: actors.size,
          latestVersion: String(releases[0]?.version || '2027.4.0'),
          byModule,
        },
        kpis: {
          ...baseKpis,
          activeTenants: tenants.filter((t) => t.status === 'active').length,
          totalLicensedSeats: tenants.reduce((a, t) => a + Number(t.seat_limit || 0), 0),
          totalChanges: auditLogs.length,
          openTickets: tickets.filter((tk) => ['open', 'in_progress'].includes(String(tk.status))).length,
        },
      });
    }

    if (method === 'POST') {
      const act = String(body.action || '');
      if (act === 'log_change') {
        const created = appendPreviewCentralLog({
          actor,
          action: String(body.actionCode || (body.source === 'ui_policy' ? 'UI_POLICY_UPDATED' : body.source === 'platform_update' ? 'SYSTEM_CHANGE_LOGGED' : 'MANUAL_CHANGE_RECORDED')).toUpperCase(),
          target_type: String(body.targetType || 'system'),
          target_id: String(body.targetId || 'manual'),
          source: (['central', 'tenant', 'platform_update', 'ui_policy'].includes(String(body.source)) ? String(body.source) : 'central') as PreviewAuditLogEntry['source'],
          module: String(body.module || 'control_plane'),
          tenantSlug: body.tenantSlug ? String(body.tenantSlug) : tenantSlug,
          department: body.department ? String(body.department) : world,
          titleAr: String(body.titleAr || 'تعديل موثّق'),
          summary: body.summary ? String(body.summary) : null,
          version: body.version ? String(body.version) : null,
          commitRef: body.commitRef ? String(body.commitRef) : null,
          details: { ...(body.before !== undefined ? { before: body.before } : {}), ...(body.after !== undefined ? { after: body.after } : {}) },
        });
        return jsonResp({ id: created.id, action: created.action, createdAt: created.created_at, previewOnly: true }, 201);
      }

      const baseTenants = Array.isArray(baseCp.tenants) ? (baseCp.tenants as Array<Record<string, unknown>>) : [];
      const tid = String(body.tenantId || '');
      const tOrig = baseTenants.find((x) => String(x.id) === tid);
      const tCur = tOrig ? { ...tOrig, ...(patch.tenants?.[tid] || {}) } : null;

      if (act === 'update_tenant' && tCur) {
        const updated = {
          company_name: String(body.companyName || tCur.company_name),
          country_code: String(body.countryCode || tCur.country_code || 'EG').toUpperCase(),
          base_currency: String(body.baseCurrency || tCur.base_currency || 'EGP').toUpperCase(),
          contact_email: String(body.contactEmail ?? tCur.contact_email ?? ''),
          phone: String(body.phone ?? tCur.phone ?? ''),
          tax_id: String(body.taxId ?? tCur.tax_id ?? ''),
          notes: String(body.notes ?? tCur.notes ?? ''),
          is_beta_canary: body.isBetaCanary !== undefined ? Boolean(body.isBetaCanary) : Boolean(tCur.is_beta_canary),
        };
        patch.tenants = { ...(patch.tenants || {}), [tid]: { ...(patch.tenants?.[tid] || {}), ...updated } };
        writePreviewCentralPatch(patch);
        appendPreviewCentralLog({
          actor,
          action: 'TENANT_UPDATED',
          target_type: 'tenant',
          target_id: tid,
          source: 'central',
          module: 'control_plane',
          tenantSlug: String(tCur.slug),
          department: null,
          titleAr: `تحديث بيانات الشركة: ${updated.company_name}`,
          summary: `العملة ${updated.base_currency} · الدولة ${updated.country_code}`,
          version: null,
          commitRef: null,
          details: { before: { companyName: tCur.company_name, baseCurrency: tCur.base_currency, countryCode: tCur.country_code }, after: updated },
        });
        return jsonResp({ ok: true, tenantId: tid, ...updated });
      }

      if (act === 'toggle_canary' && tCur) {
        const nextVal = !Boolean(tCur.is_beta_canary);
        patch.tenants = { ...(patch.tenants || {}), [tid]: { ...(patch.tenants?.[tid] || {}), is_beta_canary: nextVal } };
        writePreviewCentralPatch(patch);
        appendPreviewCentralLog({
          actor,
          action: 'TENANT_CANARY_TOGGLED',
          target_type: 'tenant',
          target_id: tid,
          source: 'central',
          module: 'control_plane',
          tenantSlug: String(tCur.slug),
          department: null,
          titleAr: nextVal ? `تفعيل قناة Canary لشركة ${String(tCur.company_name)}` : `إيقاف قناة Canary لشركة ${String(tCur.company_name)}`,
          summary: `القناة: ${nextVal ? 'Beta Canary' : 'Stable'}`,
          version: null,
          commitRef: null,
          details: { before: { isBetaCanary: Boolean(tCur.is_beta_canary) }, after: { isBetaCanary: nextVal } },
        });
        return jsonResp({ tenantId: tid, isBetaCanary: nextVal });
      }

      if (['add_seats', 'renew', 'suspend', 'activate'].includes(act) && tCur) {
        const prevSeats = Number(tCur.seat_limit || 5);
        const nextSeats = act === 'add_seats' ? Math.max(1, prevSeats + Number(body.deltaSeats ?? 2)) : prevSeats;
        const nextStatus = act === 'suspend' ? 'suspended' : act === 'activate' || act === 'renew' ? 'active' : String(tCur.status);
        const nextEnds =
          act === 'renew' && tCur.sale_type !== 'lifetime'
            ? new Date(Math.max(Date.now(), Date.parse(String(tCur.ends_at || '')) || Date.now()) + Number(body.durationMonths ?? 12) * 30 * 86400000).toISOString()
            : tCur.ends_at;
        patch.tenants = { ...(patch.tenants || {}), [tid]: { ...(patch.tenants?.[tid] || {}), seat_limit: nextSeats, status: nextStatus, ends_at: nextEnds } };
        writePreviewCentralPatch(patch);
        appendPreviewCentralLog({
          actor,
          action: `SUB_${act.toUpperCase()}`,
          target_type: 'subscription',
          target_id: tid,
          source: 'central',
          module: 'control_plane',
          tenantSlug: String(tCur.slug),
          department: null,
          titleAr: null,
          summary: `${String(tCur.company_name)} · المقاعد: ${nextSeats} · الحالة: ${nextStatus}`,
          version: null,
          commitRef: null,
          details: { before: { seatLimit: prevSeats, status: tCur.status }, after: { newSeatLimit: nextSeats, newStatus: nextStatus } },
        });
        return jsonResp({ tenantId: tid, seatLimit: nextSeats, status: nextStatus, endsAt: nextEnds });
      }

      if (act === 'toggle_device') {
        const did = String(body.deviceId || '');
        const blocked = Boolean(body.block);
        patch.devices = { ...(patch.devices || {}), [did]: { is_blocked: blocked } };
        writePreviewCentralPatch(patch);
        appendPreviewCentralLog({
          actor,
          action: blocked ? 'DEVICE_BLOCKED' : 'DEVICE_UNBLOCKED',
          target_type: 'device',
          target_id: did,
          source: 'central',
          module: 'control_plane',
          tenantSlug: null,
          department: null,
          titleAr: blocked ? 'حظر جهاز مرخّص' : 'فك حظر جهاز مرخّص',
          summary: `الجهاز: ${did.slice(0, 12)}`,
          version: null,
          commitRef: null,
          details: { after: { isBlocked: blocked } },
        });
        return jsonResp({ deviceId: did, isBlocked: blocked });
      }

      if (act === 'create_ticket' && tCur) {
        const id = `tk-${Date.now()}`;
        const newTk = {
          id,
          tenant_id: tid,
          tenant_slug: String(tCur.slug),
          company_name: String(tCur.company_name),
          subject: String(body.subject || ''),
          priority: String(body.priority || 'normal'),
          status: 'open',
          notes: String(body.notes || ''),
          created_at: new Date().toISOString(),
        };
        patch.addedTickets = [newTk, ...(patch.addedTickets || [])];
        writePreviewCentralPatch(patch);
        appendPreviewCentralLog({
          actor,
          action: 'SUPPORT_TICKET_CREATED',
          target_type: 'support_ticket',
          target_id: id,
          source: 'central',
          module: 'control_plane',
          tenantSlug: String(tCur.slug),
          department: null,
          titleAr: `فتح تذكرة دعم: ${newTk.subject}`,
          summary: `${newTk.company_name} · أولوية ${newTk.priority}`,
          version: null,
          commitRef: null,
          details: { after: newTk },
        });
        return jsonResp({ id }, 201);
      }

      if (act === 'update_ticket') {
        const tkId = String(body.ticketId || '');
        const nextSt = String(body.status || 'resolved');
        patch.tickets = { ...(patch.tickets || {}), [tkId]: { status: nextSt } };
        if (patch.addedTickets) {
          patch.addedTickets = patch.addedTickets.map((x) => (String(x.id) === tkId ? { ...x, status: nextSt } : x));
        }
        writePreviewCentralPatch(patch);
        appendPreviewCentralLog({
          actor,
          action: 'SUPPORT_TICKET_UPDATED',
          target_type: 'support_ticket',
          target_id: tkId,
          source: 'central',
          module: 'control_plane',
          tenantSlug: null,
          department: null,
          titleAr: 'تحديث حالة تذكرة دعم',
          summary: `الحالة الجديدة: ${nextSt}`,
          version: null,
          commitRef: null,
          details: { after: { status: nextSt } },
        });
        return jsonResp({ ticketId: tkId, status: nextSt });
      }
    }
  }

  // Export CSV / Genuine Excel (.xlsx)
  if (path === '/api/v1/reports/export') {
    const dataset = (u.searchParams.get('dataset') || 'products').toLowerCase();
    const rawFmt = (u.searchParams.get('format') || 'xlsx').toLowerCase();
    const format = rawFmt === 'csv' ? 'csv' : 'xlsx';
    const wKey = world || 'detergents';
    const wData = tenant.worlds[wKey] || {};
    const rep = (wData.reports || {}) as Record<string, Array<Record<string, string | number>>>;
    const inv = (wData.inventory || {}) as { items?: Array<Record<string, string | number>> };
    const sales = (wData.sales || {}) as { invoices?: Array<Record<string, string | number>> };
    const purch = (wData.purchasing || {}) as { orders?: Array<Record<string, string | number>> };
    const mfg = (wData.manufacturing || {}) as { orders?: Array<Record<string, string | number>> };
    const qcD = (wData.qc || {}) as { inspections?: Array<Record<string, string | number>> };
    const num = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
    const sub = `${tenantSlug} · ${wKey} · ${new Date().toISOString().slice(0, 10)}`;

    const sheets: ExcelSheetDef[] = [];
    const addInv = () => sheets.push({
      name: 'تقييم المخزون',
      title: 'تقرير تقييم المخزون والأصناف',
      subtitle: sub,
      accentHex: '#0284c7',
      columns: [
        { header: 'الكود', format: 'center', total: 'الإجمالي' },
        { header: 'الصنف', format: 'text', minWidth: 26 },
        { header: 'القسم', format: 'center' },
        { header: 'النوع', format: 'center' },
        { header: 'الوحدة', format: 'center' },
        { header: 'المتاح', format: 'qty', total: 'sum' },
        { header: 'التكلفة', format: 'currency' },
        { header: 'سعر البيع', format: 'currency' },
      ],
      rows: (inv.items || []).map((i) => [
        String(i.code || ''), String(i.name_ar || ''), String(i.department || ''), String(i.item_type || ''),
        String(i.uom_code || ''), num(i.qty_available ?? i.available_qty), num(i.avg_cost ?? i.purchase_price), num(i.sale_price),
      ]),
    });
    const addFormulas = () => sheets.push({
      name: 'تكلفة التركيبات',
      title: 'دليل التركيبات والأسعار',
      subtitle: sub,
      accentHex: '#0284c7',
      columns: [
        { header: 'الكود', format: 'center' },
        { header: 'التركيبة', format: 'text', minWidth: 26 },
        { header: 'القسم', format: 'center' },
        { header: 'الإصدار', format: 'integer' },
        { header: 'حجم التشغيلة (كجم)', format: 'qty' },
        { header: 'تكلفة الكيلو', format: 'currency' },
      ],
      rows: (rep.formulaCosts || []).map((f) => [
        String(f.code || ''), String(f.name_ar || ''), String(f.department || ''),
        num(f.current_version), num(f.base_batch_size_kg), num(f.cost_per_kg),
      ]),
    });
    const addProducts = () => sheets.push({
      name: 'ربحية المنتجات',
      title: 'ربحية المنتجات والأقسام',
      subtitle: sub,
      accentHex: '#059669',
      columns: [
        { header: 'الكود', format: 'center', total: 'الإجمالي' },
        { header: 'المنتج', format: 'text', minWidth: 26 },
        { header: 'القسم', format: 'center' },
        { header: 'الكمية المباعة', format: 'qty', total: 'sum' },
        { header: 'الإيراد', format: 'currency', total: 'sum' },
        { header: 'الربح', format: 'currency', total: 'sum' },
        { header: 'الهامش %', format: 'percent' },
      ],
      rows: (rep.productProfit || []).map((p) => [
        String(p.code || ''), String(p.name_ar || ''), String(p.department || ''),
        num(p.qty_sold), num(p.total_revenue), num(p.total_profit), num(p.margin_pct),
      ]),
    });
    const addVariance = () => sheets.push({
      name: 'انحراف التصنيع',
      title: 'انحراف تكاليف التصنيع',
      subtitle: sub,
      accentHex: '#2563eb',
      columns: [
        { header: 'رقم الأمر', format: 'center', total: 'الإجمالي' },
        { header: 'التركيبة', format: 'text', minWidth: 24 },
        { header: 'المخطط', format: 'currency', total: 'sum' },
        { header: 'الفعلي', format: 'currency', total: 'sum' },
        { header: 'الانحراف', format: 'currency', total: 'sum' },
        { header: 'النسبة %', format: 'percent' },
        { header: 'الحالة', format: 'center' },
      ],
      rows: (rep.moVariance || []).map((m) => [
        String(m.order_no || ''), String(m.formula_name_ar || ''), num(m.plannedTotal),
        num(m.actualTotal), num(m.varianceAmount), num(m.variancePct), String(m.status || ''),
      ]),
    });
    const addCustomers = () => sheets.push({
      name: 'ربحية العملاء',
      title: 'تقرير العملاء والربحية',
      subtitle: sub,
      accentHex: '#7c3aed',
      columns: [
        { header: 'الكود', format: 'center', total: 'الإجمالي' },
        { header: 'العميل', format: 'text', minWidth: 24 },
        { header: 'الدولة', format: 'center' },
        { header: 'الفواتير', format: 'integer', total: 'sum' },
        { header: 'الإيراد', format: 'currency', total: 'sum' },
        { header: 'الربح', format: 'currency', total: 'sum' },
      ],
      rows: (rep.customerProfit || []).map((c) => [
        String(c.code || ''), String(c.name || ''), String(c.country_code || ''),
        num(c.invoice_count), num(c.revenue), num(c.profit),
      ]),
    });
    const addRaw = () => sheets.push({
      name: 'استهلاك الخامات',
      title: 'استهلاك المواد الخام',
      subtitle: sub,
      accentHex: '#d97706',
      columns: [
        { header: 'الكود', format: 'center', total: 'الإجمالي' },
        { header: 'المادة', format: 'text', minWidth: 24 },
        { header: 'الوحدة', format: 'center' },
        { header: 'المستهلك', format: 'qty', total: 'sum' },
        { header: 'التكلفة', format: 'currency', total: 'sum' },
      ],
      rows: (rep.rawConsumed || []).map((r) => [
        String(r.code || ''), String(r.name_ar || ''), String(r.uom_code || ''),
        num(r.total_qty), num(r.total_cost),
      ]),
    });

    if (dataset === 'all') {
      addProducts(); addInv(); addFormulas(); addVariance(); addRaw(); addCustomers();
    } else if (dataset === 'inventory') addInv();
    else if (dataset === 'formulas') addFormulas();
    else if (dataset === 'variance') addVariance();
    else if (dataset === 'customers') addCustomers();
    else if (dataset === 'raw_consumed') addRaw();
    else if (dataset === 'sales') {
      sheets.push({
        name: 'الفواتير',
        title: 'سجل المبيعات والفواتير',
        subtitle: sub,
        accentHex: '#059669',
        columns: [
          { header: 'الرقم', format: 'center', total: 'الإجمالي' },
          { header: 'النوع', format: 'center' },
          { header: 'العميل', format: 'text', minWidth: 24 },
          { header: 'الإجمالي', format: 'currency', total: 'sum' },
          { header: 'المدفوع', format: 'currency', total: 'sum' },
          { header: 'الحالة', format: 'center' },
          { header: 'التاريخ', format: 'date' },
        ],
        rows: (sales.invoices || []).map((i) => [
          String(i.invoice_no || ''), String(i.invoice_type || ''), String(i.partner_name || ''),
          num(i.total), num(i.paid_amount), String(i.status || ''), String(i.issued_at || '').slice(0, 10),
        ]),
      });
    } else if (dataset === 'purchasing') {
      sheets.push({
        name: 'أوامر الشراء',
        title: 'سجل أوامر الشراء',
        subtitle: sub,
        accentHex: '#0d9488',
        columns: [
          { header: 'رقم PO', format: 'center', total: 'الإجمالي' },
          { header: 'المورد', format: 'text', minWidth: 24 },
          { header: 'المستودع', format: 'text' },
          { header: 'الإجمالي', format: 'currency', total: 'sum' },
          { header: 'الحالة', format: 'center' },
        ],
        rows: (purch.orders || []).map((o) => [
          String(o.po_no || ''), String(o.supplier_name || ''), String(o.warehouse_name_ar || ''), num(o.total), String(o.status || ''),
        ]),
      });
    } else if (dataset === 'manufacturing') {
      sheets.push({
        name: 'أوامر التصنيع',
        title: 'سجل أوامر التصنيع',
        subtitle: sub,
        accentHex: '#2563eb',
        columns: [
          { header: 'رقم الأمر', format: 'center' },
          { header: 'التركيبة', format: 'text', minWidth: 24 },
          { header: 'الوزن (كجم)', format: 'qty', total: 'sum' },
          { header: 'الحالة', format: 'center' },
        ],
        rows: (mfg.orders || []).map((o) => [
          String(o.order_no || ''), String(o.formula_name_ar || ''), num(o.planned_weight_kg), String(o.status || ''),
        ]),
      });
    } else if (dataset === 'qc') {
      sheets.push({
        name: 'فحوصات الجودة',
        title: 'سجل مراقبة الجودة QC',
        subtitle: sub,
        accentHex: '#0d9488',
        columns: [
          { header: 'رقم الفحص', format: 'center' },
          { header: 'الصنف', format: 'text', minWidth: 24 },
          { header: 'التشغيلة', format: 'center' },
          { header: 'الحالة', format: 'center' },
        ],
        rows: (qcD.inspections || []).map((q) => [
          String(q.inspection_no || ''), String(q.item_name_ar || ''), String(q.lot_number || ''), String(q.status || ''),
        ]),
      });
    } else {
      addProducts();
    }

    const suffix = world ? `_${world}` : '';
    if (format === 'csv') {
      const s0 = sheets[0];
      const hdrs = s0.columns.map((c) => (typeof c === 'string' ? c : c.header));
      const flat = s0.rows.map((r) => r.map((c) => (typeof c === 'object' && c !== null && 'value' in c ? c.value : c)));
      const csv = buildSafeUtf8Csv(hdrs, flat);
      return new Response(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="BRAVO_${dataset}${suffix}_${tenantSlug}.csv"`,
        },
      });
    }

    const bytes = buildXlsxWorkbook({ title: sheets[0].title || dataset, company: tenantSlug, sheets });
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    return new Response(copy, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="BRAVO_${dataset}${suffix}_${tenantSlug}.xlsx"`,
      },
    });
  }

  // Detail endpoints (with strict world isolation + dynamic auto-scaling on ?scaleKg=)
  const fMatch = path.match(/^\/api\/v1\/formulations\/([^/]+)$/);
  if (fMatch) {
    const detail = tenant.formulaDetails?.[fMatch[1]];
    if ((method === 'PATCH' || method === 'POST') && detail) {
      let body: Record<string, unknown> = {};
      try {
        body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      } catch {
        body = {};
      }
      if (method === 'PATCH' || body.action === 'update_quality_tier') {
        const tier = String(body.qualityTier || 'medium');
        const nextTier = tier === 'vip' || tier === 'economy' ? tier : 'medium';
        if (detail.formula && typeof detail.formula === 'object') {
          (detail.formula as Record<string, unknown>).quality_tier = nextTier;
        }
        for (const wObj of Object.values(tenant.worlds || {})) {
          const fmList = ((wObj?.formulations as Record<string, unknown> | undefined)?.formulations as Array<Record<string, unknown>> | undefined) || [];
          const hit = fmList.find((x) => x.id === fMatch[1]);
          if (hit) hit.quality_tier = nextTier;
        }
        return jsonResp({ id: fMatch[1], quality_tier: nextTier, qualityTier: nextTier });
      }
    }
    if (method === 'GET' && detail) {
      const fDept = String(((detail.formula as Record<string, unknown>)?.department) || '');
      if (!scopeAll && world && fDept && fDept !== world) {
        return jsonResp(
          { error: { code: 'DEPARTMENT_ISOLATION_VIOLATION', message: 'ممنوع التداخل بين الأقسام: هذه التركيبة تنتمي لقسم آخر.' } },
          403
        );
      }
      const qScale = Number(u.searchParams.get('scaleKg'));
      const baseScaled = detail.scaled as {
        targetWeightKg: string;
        formulaDensityGPerMl: string | null;
        totalPercentage: string;
        costPerKg: string;
        costPerLiter: string | null;
        ingredients: Array<{
          itemId: string;
          itemCode: string;
          itemName: string;
          additionOrder: number;
          phase: string;
          percentage: string;
          densityGPerMl: string | null;
          unitCostPerKg: string;
        }>;
      } | undefined;
      if (baseScaled && Number.isFinite(qScale) && qScale > 0) {
        const targetKg = qScale;
        const targetGrams = targetKg * 1000;
        const fDensity = baseScaled.formulaDensityGPerMl ? Number(baseScaled.formulaDensityGPerMl) : null;
        const targetLiters = fDensity && fDensity > 0 ? targetKg / fDensity : null;
        let totalCost = 0;
        const scaledIngs = baseScaled.ingredients.map((ing) => {
          const pct = Number(ing.percentage);
          const qtyKg = (targetKg * pct) / 100;
          const qtyGrams = qtyKg * 1000;
          const d = ing.densityGPerMl ? Number(ing.densityGPerMl) : null;
          const qtyMl = d && d > 0 ? qtyGrams / d : null;
          const qtyLiters = qtyMl !== null ? qtyMl / 1000 : null;
          const lineCost = qtyKg * Number(ing.unitCostPerKg);
          totalCost += lineCost;
          return {
            ...ing,
            qtyGrams: qtyGrams.toFixed(4),
            qtyKg: qtyKg.toFixed(6),
            qtyMl: qtyMl !== null ? qtyMl.toFixed(4) : null,
            qtyLiters: qtyLiters !== null ? qtyLiters.toFixed(6) : null,
            lineCost: lineCost.toFixed(4),
          };
        });
        const costPerKg = targetKg > 0 ? totalCost / targetKg : 0;
        const costPerLiter = targetLiters && targetLiters > 0 ? totalCost / targetLiters : null;
        return jsonResp({
          ...detail,
          scaled: {
            ...baseScaled,
            targetWeightKg: targetKg.toFixed(4),
            targetWeightGrams: targetGrams.toFixed(2),
            targetVolumeLiters: targetLiters !== null ? targetLiters.toFixed(4) : null,
            totalIngredientCost: totalCost.toFixed(4),
            costPerKg: costPerKg.toFixed(4),
            costPerLiter: costPerLiter !== null ? costPerLiter.toFixed(4) : null,
            ingredients: scaledIngs,
          },
        });
      }
      return jsonResp(detail);
    }
  }
  const mMatch = path.match(/^\/api\/v1\/manufacturing\/([^/]+)$/);
  if (mMatch) {
    const detail = tenant.moDetails?.[mMatch[1]];
    if (method === 'GET' && detail) {
      const mDept = String(((detail.order as Record<string, unknown>)?.department) || '');
      if (!scopeAll && world && mDept && mDept !== world) {
        return jsonResp(
          { error: { code: 'DEPARTMENT_ISOLATION_VIOLATION', message: 'ممنوع التداخل بين الأقسام: أمر التصنيع ينتمي لقسم آخر.' } },
          403
        );
      }
      return jsonResp(detail);
    }
  }

  // Unit converter interactive preview (supports all custom containers, bottles & cartons!)
  if (path === '/api/v1/inventory' && method === 'POST' && body.action === 'convert_unit') {
    const customUnits: UnitDefinition[] = loadPreviewUnits().map((u) => ({
      code: String(u.code || ''),
      nameAr: String(u.name_ar || u.code || ''),
      nameEn: String(u.name_en || u.code || ''),
      nameFr: String(u.name_fr || u.name_en || u.code || ''),
      dimension: (String(u.dimension || 'count') as UnitDefinition['dimension']),
      category: (String(u.category || 'measure') as UnitDefinition['category']),
      factorToBase: String(u.factor_to_base || '1'),
      netWeightG: u.net_weight_g as string | number | null,
      netVolumeMl: u.net_volume_ml as string | number | null,
      unitsPerPack: u.units_per_pack as string | number | null,
      innerUnitCode: (u.inner_unit_code as string | null) ?? null,
      tareWeightG: u.tare_weight_g as string | number | null,
      dimensionsCm: (u.dimensions_cm as string | null) ?? null,
      defaultCost: u.default_cost as string | number | null,
      notes: (u.notes as string | null) ?? null,
      isActive: u.is_active !== false,
      isCustom: Boolean(u.is_custom),
    }));
    try {
      const res = coreConvertUnit(
        String(body.value ?? '0'),
        String(body.fromUnit || 'g'),
        String(body.toUnit || 'ml'),
        { densityGPerMl: body.densityGPerMl as string | number | null, customUnits }
      );
      return jsonResp({
        formatted: res.formatted,
        value: res.value.toString(),
        usedDensity: res.usedDensity,
      });
    } catch (err) {
      return jsonResp(
        { error: { code: 'UNIT_CONVERT_ERROR', message: err instanceof Error ? err.message : 'تعذر التحويل' } },
        400
      );
    }
  }

  // Dashboard
  if (path === '/api/v1/dashboard' && method === 'GET') {
    if (scopeAll || !world) return jsonResp(tenant.all.dashboard);
    return jsonResp(tenant.worlds[world]?.dashboard || tenant.all.dashboard);
  }

  // Media & Audit Log endpoint in static preview
  if (path === '/api/v1/media' && method === 'GET') {
    const kind = u.searchParams.get('kind');
    if (kind === 'audit') {
      const cp = (tenant.global['control-plane'] || {}) as Record<string, unknown>;
      const logs = Array.isArray(cp.auditLogs) ? cp.auditLogs : [];
      return jsonResp({
        logs: logs.slice(0, 60).map((l: Record<string, unknown>) => ({
          id: l.id,
          user_email: l.actor || 'owner@bravo-erp.com',
          action: l.action || 'AUDIT_EVENT',
          module: l.module || 'settings',
          entity_type: l.target_type || 'record',
          entity_id: l.target_id || '',
          created_at: l.created_at || new Date().toISOString(),
        })),
      });
    }
    return jsonResp({ assets: [] });
  }

  // Real-time status, Network Hub, and Offline Ed25519 License preview stubs
  if (path === '/api/v1/realtime' && method === 'GET') {
    return jsonResp({
      tenantSlug,
      presence: { peersCount: 1, uniqueUsers: 1, peers: [], recentEvents: [] },
      bus: { activeTenants: 1, activeConnections: 1, totalPublished: 0, totalDelivered: 0, redisPubSubEnabled: false, redisBridgeActive: false },
      timestamp: new Date().toISOString(),
    });
  }
  if (path === '/api/v1/network' && method === 'GET') {
    const origin =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname && window.location.pathname !== '/' ? window.location.pathname : ''}`
        : 'http://localhost:3000';
    return jsonResp({
      tenantSlug,
      hostname: 'static-preview',
      platform: 'browser/pwa',
      port: 3000,
      dbDriver: 'pglite',
      requestOrigin: origin,
      primaryUrl: origin,
      lanAddresses: [],
      config: {
        mode: 'lan_only',
        branchCode: 'MAIN',
        branchName: 'الفرع الرئيسي',
        remoteTunnelUrl: '',
        byoDbProvider: 'none',
        byoDbHostHint: '',
        autoRealtimeRefresh: true,
        updatedAt: null,
        updatedBy: null,
      },
      commands: {
        cloudflareQuick: 'cloudflared tunnel --url http://localhost:3000',
        cloudflareNamed: `cloudflared tunnel login && cloudflared tunnel create bravo-${tenantSlug}`,
        tailscaleServe: 'tailscale up && tailscale serve --bg http://localhost:3000',
        tailscaleFunnel: 'tailscale funnel --bg 3000',
        lanStart: 'npm --workspace=@bravo/web run start',
        byoEnvTemplate: 'BRAVO_DB_DRIVER=postgres\nBRAVO_CENTRAL_DATABASE_URL="postgresql://USER:PASSWORD@HOST/bravo_central?sslmode=require"',
      },
      presence: { peersCount: 1, uniqueUsers: 1, peers: [], recentEvents: [] },
      realtimeStats: { activeConnections: 1, redisPubSubEnabled: false, redisBridgeActive: false },
      automation: {
        cloudflare: { installed: false, binaryPath: null, running: false, starting: false, autoRestart: true, publicUrl: null, pid: null, startedAt: null, restartCount: 0, lastError: null, recentLogs: [], installSupported: true, downloadUrl: null },
        tailscale: { installed: false, binaryPath: null, backendState: 'NotInstalled', ip: null, dnsName: null, publicUrl: null, authUrl: null, peersOnline: 0, servingActive: false, lastError: null },
        byoDb: { configured: false, provider: 'none', hostHint: '', configFilePath: 'data/config/byo-db.env', activeDriver: 'pglite', restartRequired: false, appliedAt: null, appliedBy: null, lastTestOk: null, lastTestLatencyMs: null, lastServerVersion: null },
        folderSync: { enabled: false, folderPath: `data/sync-share/${tenantSlug}`, intervalMinutes: 5, branchCode: 'MAIN', autoExport: true, autoImport: true, hasPassphrase: false, lastExportAt: null, lastImportAt: null, lastCheckAt: null, lastError: null, filesExported: 0, filesImported: 0, watcherActive: false, recentLogs: [] },
        suggestedFolders: [{ id: 'local_default', labelAr: 'مجلد المزامنة الافتراضي', provider: 'local', path: `data/sync-share/${tenantSlug}`, exists: false }],
      },
    });
  }
  if (path === '/api/v1/licenses/offline' && method === 'GET') {
    return jsonResp({
      tenantSlug,
      canGenerate: true,
      deviceId: u.searchParams.get('deviceId') || 'preview-device',
      algorithm: 'Ed25519',
      publicKeyPem: '-----BEGIN PUBLIC KEY-----\nPREVIEW-MODE-RUN-LOCAL-SERVER-FOR-KEYRING\n-----END PUBLIC KEY-----',
      publicKeyFingerprint: 'PREVIEW00000000000000000',
      activatedOffline: null,
    });
  }

  // Scoped GET modules
  const epMatch = path.match(/^\/api\/v1\/([a-z-]+)$/);
  if (epMatch && method === 'GET') {
    const ep = epMatch[1];
    if (tenant.global[ep] !== undefined) return jsonResp(tenant.global[ep]);
    const wKey = world || 'detergents';
    const payload = tenant.worlds[wKey]?.[ep];
    if (payload !== undefined) {
      const search = (u.searchParams.get('q') || u.searchParams.get('search') || '').trim().toLowerCase();
      const itemType = u.searchParams.get('itemType') || 'all';
      if (ep === 'partners') {
        const allPartners = (payload.partners as Array<Record<string, unknown>>) || [];
        const statementFor = u.searchParams.get('statementFor');
        if (statementFor) {
          const partner = allPartners.find((p) => String(p.id) === statementFor);
          if (!partner) return jsonResp({ error: { code: 'NOT_FOUND', message: 'Partner not found' } }, 404);
          const salesPayload = (tenant.worlds[wKey]?.sales || {}) as Record<string, unknown>;
          const invs = ((salesPayload.invoices as Array<Record<string, unknown>>) || []).filter(
            (i) => String(i.partner_id) === statementFor
          );
          const pays = ((salesPayload.payments as Array<Record<string, unknown>>) || []).filter(
            (p) => String(p.partner_id) === statementFor
          );
          return jsonResp({ partner, invoices: invs, payments: pays, statement: [] });
        }
        const pType = (u.searchParams.get('type') || 'all').toLowerCase();
        const filtered = allPartners.filter((p) => {
          const pt = String(p.partner_type || '');
          const okType = pType === 'all' || pt === pType || pt === 'both';
          const okSearch =
            !search ||
            `${p.code || ''} ${p.name || ''} ${p.phone || ''} ${p.email || ''}`.toLowerCase().includes(search);
          return okType && okSearch;
        });
        const page = Math.max(1, Number.parseInt(u.searchParams.get('page') || '1', 10) || 1);
        const limit = Math.min(500, Math.max(1, Number.parseInt(u.searchParams.get('limit') || '50', 10) || 50));
        const sliced = filtered.slice((page - 1) * limit, page * limit);
        const totalPages = Math.max(1, Math.ceil(filtered.length / limit));
        return jsonResp({
          partners: sliced,
          total: filtered.length,
          pagination: { page, limit, total: filtered.length, totalPages, hasMore: page < totalPages, hasPrev: page > 1 },
          counts: {
            all: allPartners.length,
            customer: allPartners.filter((p) => p.partner_type === 'customer' || p.partner_type === 'both').length,
            supplier: allPartners.filter((p) => p.partner_type === 'supplier' || p.partner_type === 'both').length,
            both: allPartners.filter((p) => p.partner_type === 'both').length,
          },
        });
      }
      if (ep === 'formulations') {
        const qualityTier = (u.searchParams.get('qualityTier') || 'all').toLowerCase();
        const allList: Array<Record<string, string>> = ((payload.formulations as Array<Record<string, string>>) || []).map((f) => ({
          ...f,
          quality_tier: f.quality_tier || 'vip',
        }));
        const tierCounts = {
          all: allList.length,
          vip: allList.filter((f) => f.quality_tier === 'vip').length,
          medium: allList.filter((f) => f.quality_tier === 'medium').length,
          economy: allList.filter((f) => f.quality_tier === 'economy').length,
        };
        const list = allList.filter((f) => {
          const okTier = !qualityTier || qualityTier === 'all' || f.quality_tier === qualityTier;
          const okSearch =
            !search ||
            (f.code || '').toLowerCase().includes(search) ||
            (f.name_ar || '').toLowerCase().includes(search) ||
            (f.name_en || '').toLowerCase().includes(search) ||
            (f.quality_tier || '').toLowerCase().includes(search);
          return okTier && okSearch;
        });
        return jsonResp({ ...payload, tierCounts, formulations: list });
      }
      if (ep === 'inventory' && (search || (itemType && itemType !== 'all'))) {
        const list = ((payload.items as Array<Record<string, string>>) || []).filter((i) => {
          const okType = !itemType || itemType === 'all' || i.item_type === itemType;
          const okSearch =
            !search ||
            (i.code || '').toLowerCase().includes(search) ||
            (i.name_ar || '').toLowerCase().includes(search) ||
            (i.name_en || '').toLowerCase().includes(search);
          return okType && okSearch;
        });
        return jsonResp({ ...payload, items: list });
      }
      return jsonResp(payload);
    }
  }

  // Other write mutations in static GitHub Pages preview
  if (method !== 'GET') {
    return jsonResp(
      {
        error: {
          code: 'STATIC_PREVIEW_READ_ONLY',
          message:
            'وضع المعاينة التفاعلية (GitHub Pages) — لعرض جميع العوالم والتقارير. للحفظ الدائم شغّل النسخة الكاملة على خادم Node.js.',
        },
      },
      400
    );
  }

  return jsonResp({ error: 'Not found in preview snapshot' }, 404);
}

/**
 * Drop-in replacement for `fetch` — delegates to live API in normal server mode,
 * or to the isolated 3-world snapshot engine when compiled for static GitHub Pages preview.
 */
export function bravoFetch(input: string, init?: RequestInit): Promise<Response> {
  if (IS_STATIC_PREVIEW && input.includes('/api/v1/')) {
    return handleStaticPreviewFetch(input, init);
  }
  return fetch(input, init);
}
