'use client';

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
let snapshotCache: PreviewSnapshot | null = null;
let snapshotPromise: Promise<PreviewSnapshot> | null = null;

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

  // Settings (persist theme/visual changes in localStorage!)
  if (path === '/api/v1/settings') {
    const baseSettings = { ...(tenant.global.settings || {}) } as Record<string, unknown>;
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
      return jsonResp({ ok: true, previewOnly: true });
    }
    return jsonResp(baseSettings);
  }

  // Export CSV / Excel
  if (path === '/api/v1/reports/export') {
    const dataset = u.searchParams.get('dataset') || 'products';
    const wKey = world || 'detergents';
    const rep = (tenant.worlds[wKey]?.reports || {}) as Record<string, Array<Record<string, string | number>>>;
    const inv = (tenant.worlds[wKey]?.inventory || {}) as { items?: Array<Record<string, string | number>> };
    let headers: string[] = [];
    let rows: (string | number)[][] = [];
    if (dataset === 'inventory') {
      headers = ['الكود', 'الصنف', 'القسم', 'النوع', 'الوحدة', 'المتاح', 'التكلفة', 'سعر البيع'];
      rows = (inv.items || []).map((i) => [
        i.code, i.name_ar, i.department, i.item_type, i.uom_code, i.available_qty, i.purchase_price, i.sale_price,
      ]);
    } else if (dataset === 'formulas') {
      headers = ['الكود', 'التركيبة', 'القسم', 'الإصدار', 'حجم التشغيلة', 'تكلفة الكيلو'];
      rows = (rep.formulaCosts || []).map((f) => [
        f.code, f.name_ar, f.department, f.current_version, f.base_batch_size_kg, f.cost_per_kg,
      ]);
    } else {
      headers = ['الكود', 'المنتج', 'القسم', 'الكمية المباعة', 'الإيراد', 'الربح', 'الهامش %'];
      rows = (rep.productProfit || []).map((p) => [
        p.code, p.name_ar, p.department, p.qty_sold, p.total_revenue, p.total_profit, p.margin_pct,
      ]);
    }
    const suffix = world ? `_${world}` : '';
    const csv = buildCsv(headers, rows);
    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="BRAVO_${dataset}${suffix}_${tenantSlug}.csv"`,
      },
    });
  }

  // Detail endpoints (with strict world isolation + dynamic auto-scaling on ?scaleKg=)
  const fMatch = path.match(/^\/api\/v1\/formulations\/([^/]+)$/);
  if (fMatch) {
    const detail = tenant.formulaDetails?.[fMatch[1]];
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

  // Unit converter interactive preview
  if (path === '/api/v1/inventory' && method === 'POST' && body.action === 'convert_unit') {
    const res = convertSimpleUnit(
      Number(body.value || 0),
      String(body.fromUnit || 'g'),
      String(body.toUnit || 'ml'),
      body.densityGPerMl ? Number(body.densityGPerMl) : undefined
    );
    return jsonResp({
      formatted: `${res.value.toFixed(4)} ${body.toUnit}`,
      value: res.value.toFixed(4),
      usedDensity: res.usedDensity,
    });
  }

  // Dashboard
  if (path === '/api/v1/dashboard' && method === 'GET') {
    if (scopeAll || !world) return jsonResp(tenant.all.dashboard);
    return jsonResp(tenant.worlds[world]?.dashboard || tenant.all.dashboard);
  }

  // Scoped GET modules
  const epMatch = path.match(/^\/api\/v1\/([a-z-]+)$/);
  if (epMatch && method === 'GET') {
    const ep = epMatch[1];
    if (tenant.global[ep] !== undefined) return jsonResp(tenant.global[ep]);
    const wKey = world || 'detergents';
    const payload = tenant.worlds[wKey]?.[ep];
    if (payload !== undefined) {
      const search = (u.searchParams.get('search') || '').trim().toLowerCase();
      const itemType = u.searchParams.get('itemType') || 'all';
      if (ep === 'formulations' && search) {
        const list = ((payload.formulations as Array<Record<string, string>>) || []).filter(
          (f) =>
            (f.code || '').toLowerCase().includes(search) ||
            (f.name_ar || '').toLowerCase().includes(search) ||
            (f.name_en || '').toLowerCase().includes(search)
        );
        return jsonResp({ ...payload, formulations: list });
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
