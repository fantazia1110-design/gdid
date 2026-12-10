import {
  DEFAULT_SETTINGS_SPECS,
  LUXURY_THEMES,
  SETTINGS_ENGINES,
  WORLD_COUNTRIES,
  WORLD_CURRENCIES,
  div,
  generateUuid,
  roundRate,
  toDec,
} from '@bravo/core';
import { getDbManager, type MultiTenantDbManager } from '@bravo/db';
import { DomainError, openVerifiedTenant, recordAudit, requirePerm, type AuthContext } from './context';

export async function getAllSettings(
  ctx: AuthContext,
  sectionScope = 'global',
  manager: MultiTenantDbManager = getDbManager()
) {
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{
    id: string; engine: string; key: string; section_scope: string; value_json: string; default_json: string; enabled: boolean; updated_by: string; updated_at: string;
  }>('SELECT * FROM public.settings WHERE section_scope = $1 ORDER BY engine, key', [sectionScope]);

  const map: Record<string, { value: unknown; defaultValue: unknown; enabled: boolean; updatedBy: string; updatedAt: string }> = {};
  for (const spec of DEFAULT_SETTINGS_SPECS) {
    map[`${spec.engine}.${spec.key}`] = {
      value: spec.defaultValue,
      defaultValue: spec.defaultValue,
      enabled: spec.defaultEnabled,
      updatedBy: 'default',
      updatedAt: '',
    };
  }
  for (const r of rows) {
    map[`${r.engine}.${r.key}`] = {
      value: JSON.parse(r.value_json),
      defaultValue: JSON.parse(r.default_json),
      enabled: r.enabled,
      updatedBy: r.updated_by,
      updatedAt: r.updated_at,
    };
  }

  const changelog = await conn.queryRaw('SELECT * FROM public.settings_changelog ORDER BY changed_at DESC LIMIT 60');
  const currencies = await conn.queryRaw('SELECT * FROM public.currencies ORDER BY is_base DESC, code ASC');
  const fxHistory = await conn.queryRaw('SELECT * FROM public.exchange_rate_history ORDER BY recorded_at DESC LIMIT 40');
  await ensureUnitPackagingColumns(conn);
  const units = await conn.queryRaw(
    `SELECT * FROM public.units_of_measure
     ORDER BY CASE category WHEN 'measure' THEN 0 WHEN 'container' THEN 1 WHEN 'carton' THEN 2 ELSE 3 END,
              dimension, is_custom, code`
  );

  return {
    engines: SETTINGS_ENGINES,
    specs: DEFAULT_SETTINGS_SPECS,
    themes: LUXURY_THEMES,
    countries: WORLD_COUNTRIES,
    values: map,
    changelog,
    currencies,
    fxHistory,
    units,
  };
}

export async function updateSetting(
  ctx: AuthContext,
  input: { engine: string; key: string; value: unknown; enabled?: boolean; sectionScope?: string },
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'settings', 'settings');
  const conn = await openVerifiedTenant(ctx, manager);
  const scope = input.sectionScope || 'global';
  const spec = DEFAULT_SETTINGS_SPECS.find((s) => s.engine === input.engine && s.key === input.key);
  const defaultVal = spec ? spec.defaultValue : input.value;

  const existing = await conn.queryRaw<{ id: string; value_json: string; enabled: boolean }>(
    'SELECT id, value_json, enabled FROM public.settings WHERE engine = $1 AND key = $2 AND section_scope = $3',
    [input.engine, input.key, scope]
  );

  const oldJson = existing[0]?.value_json ?? JSON.stringify(defaultVal);
  const newJson = JSON.stringify(input.value);
  const enabled = input.enabled ?? existing[0]?.enabled ?? true;

  if (existing[0]) {
    await conn.queryRaw(
      `UPDATE public.settings SET value_json = $1, enabled = $2, updated_by = $3, updated_at = NOW() WHERE id = $4`,
      [newJson, enabled, ctx.fullName, existing[0].id]
    );
  } else {
    await conn.queryRaw(
      `INSERT INTO public.settings (id, engine, key, section_scope, value_json, default_json, enabled, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [generateUuid(), input.engine, input.key, scope, newJson, JSON.stringify(defaultVal), enabled, ctx.fullName]
    );
  }

  await conn.queryRaw(
    `INSERT INTO public.settings_changelog (id, engine, key, section_scope, old_value_json, new_value_json, changed_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [generateUuid(), input.engine, input.key, scope, oldJson, newJson, ctx.fullName]
  );

  await recordAudit(conn, ctx, { action: 'SETTING_UPDATED', module: 'settings', entityType: 'setting', entityId: `${input.engine}.${input.key}`, before: JSON.parse(oldJson), after: { value: input.value, enabled, scope } });
  return { engine: input.engine, key: input.key, value: input.value, enabled, sectionScope: scope };
}

export async function resetEngineDefaults(
  ctx: AuthContext,
  engine?: string,
  sectionScope = 'global',
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'settings', 'settings');
  const conn = await openVerifiedTenant(ctx, manager);
  const targets = engine ? DEFAULT_SETTINGS_SPECS.filter((s) => s.engine === engine) : DEFAULT_SETTINGS_SPECS;

  for (const spec of targets) {
    const defJson = JSON.stringify(spec.defaultValue);
    const existing = await conn.queryRaw<{ id: string; value_json: string }>(
      'SELECT id, value_json FROM public.settings WHERE engine = $1 AND key = $2 AND section_scope = $3',
      [spec.engine, spec.key, sectionScope]
    );
    if (existing[0]) {
      await conn.queryRaw(
        `UPDATE public.settings SET value_json = $1, enabled = $2, updated_by = $3, updated_at = NOW() WHERE id = $4`,
        [defJson, spec.defaultEnabled, ctx.fullName, existing[0].id]
      );
      if (existing[0].value_json !== defJson) {
        await conn.queryRaw(
          `INSERT INTO public.settings_changelog (id, engine, key, section_scope, old_value_json, new_value_json, changed_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [generateUuid(), spec.engine, spec.key, sectionScope, existing[0].value_json, defJson, `${ctx.fullName} (Reset)`]
        );
      }
    }
  }
  await recordAudit(conn, ctx, {
    action: 'SETTINGS_RESET_DEFAULTS',
    module: 'settings',
    entityType: 'setting',
    entityId: engine ?? 'all',
    after: { resetCount: targets.length, sectionScope },
  });
  return { resetCount: targets.length, engine: engine ?? 'all' };
}

export async function getUserViewPreferences(ctx: AuthContext, manager: MultiTenantDbManager = getDbManager()) {
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{
    section_code: string; view_mode: string; visible_columns_json: string; sort_field: string; sort_dir: string; page_size: number;
  }>('SELECT * FROM public.user_view_preferences WHERE user_id = $1', [ctx.userId]);
  const map: Record<string, { viewMode: 'table' | 'grid'; visibleColumns: string[]; sortField: string; sortDir: string; pageSize: number }> = {};
  for (const r of rows) {
    map[r.section_code] = {
      viewMode: r.view_mode === 'grid' ? 'grid' : 'table',
      visibleColumns: JSON.parse(r.visible_columns_json || '[]'),
      sortField: r.sort_field,
      sortDir: r.sort_dir,
      pageSize: r.page_size,
    };
  }
  return map;
}

export async function saveUserViewPreference(
  ctx: AuthContext,
  input: { sectionCode: string; viewMode: 'table' | 'grid'; visibleColumns?: string[]; sortField?: string; sortDir?: string; pageSize?: number },
  manager: MultiTenantDbManager = getDbManager()
) {
  const conn = await openVerifiedTenant(ctx, manager);
  const existing = await conn.queryRaw<{ id: string }>(
    'SELECT id FROM public.user_view_preferences WHERE user_id = $1 AND section_code = $2',
    [ctx.userId, input.sectionCode]
  );
  if (existing[0]) {
    await conn.queryRaw(
      `UPDATE public.user_view_preferences
       SET view_mode = $1, visible_columns_json = COALESCE($2, visible_columns_json),
           sort_field = COALESCE($3, sort_field), sort_dir = COALESCE($4, sort_dir),
           page_size = COALESCE($5, page_size), updated_at = NOW()
       WHERE id = $6`,
      [input.viewMode, input.visibleColumns ? JSON.stringify(input.visibleColumns) : null, input.sortField ?? null, input.sortDir ?? null, input.pageSize ?? null, existing[0].id]
    );
  } else {
    await conn.queryRaw(
      `INSERT INTO public.user_view_preferences (id, user_id, section_code, view_mode, visible_columns_json, sort_field, sort_dir, page_size)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [generateUuid(), ctx.userId, input.sectionCode, input.viewMode, JSON.stringify(input.visibleColumns ?? []), input.sortField ?? '', input.sortDir ?? 'desc', input.pageSize ?? 20]
    );
  }
  return input;
}

export async function updateCurrencyRate(
  ctx: AuthContext,
  input: { code: string; rateToBase: number | string; source?: string },
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'settings', 'settings');
  const conn = await openVerifiedTenant(ctx, manager);
  const rate = roundRate(input.rateToBase, 6);
  const code = input.code.trim().toUpperCase();
  await conn.queryRaw('UPDATE public.currencies SET rate_to_base = $1, updated_at = NOW() WHERE code = $2', [rate, code]);
  await conn.queryRaw(
    `INSERT INTO public.exchange_rate_history (id, currency_code, rate_to_base, source, recorded_by) VALUES ($1,$2,$3,$4,$5)`,
    [generateUuid(), code, rate, input.source || 'manual', ctx.fullName]
  );
  await recordAudit(conn, ctx, {
    action: 'CURRENCY_RATE_UPDATED',
    module: 'settings',
    entityType: 'currency',
    entityId: code,
    after: { code, rateToBase: rate, source: input.source || 'manual' },
  });
  return { code, rateToBase: rate };
}

export async function syncUsdPeggedRates(
  ctx: AuthContext,
  input: { usdRates: Record<string, number | string>; source?: string },
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'settings', 'settings');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ code: string; is_base: boolean; rate_to_base: string }>(
    'SELECT code, is_base, rate_to_base FROM public.currencies'
  );
  const baseCode = rows.find((r) => r.is_base)?.code || 'EGP';

  const normalizedUsd: Record<string, string> = { USD: '1.000000' };
  for (const c of WORLD_CURRENCIES) {
    const raw = input.usdRates?.[c.code];
    const num = Number(raw);
    if (c.code === 'USD') {
      normalizedUsd.USD = '1.000000';
    } else if (Number.isFinite(num) && num > 0 && num < 1_000_000) {
      normalizedUsd[c.code] = roundRate(num, 6);
    } else {
      normalizedUsd[c.code] = c.defaultRateToUsd;
    }
  }

  const basePerUsd = toDec(normalizedUsd[baseCode] || '1');
  const source = (input.source || 'usd_auto_sync').slice(0, 64);
  const updatedCodes: string[] = [];

  for (const r of rows) {
    const currPerUsdStr = normalizedUsd[r.code];
    if (!currPerUsdStr) continue;
    const isBase = r.code === baseCode;
    const nextRateToBase = isBase ? '1.000000' : roundRate(div(basePerUsd, toDec(currPerUsdStr)), 6);
    await conn.queryRaw(
      'UPDATE public.currencies SET rate_to_base = $1, updated_at = NOW() WHERE code = $2',
      [nextRateToBase, r.code]
    );
    if (nextRateToBase !== roundRate(r.rate_to_base || '1', 6)) {
      updatedCodes.push(r.code);
      await conn.queryRaw(
        `INSERT INTO public.exchange_rate_history (id, currency_code, rate_to_base, source, recorded_by)
         VALUES ($1,$2,$3,$4,$5)`,
        [generateUuid(), r.code, nextRateToBase, source, ctx.fullName]
      );
    }
  }

  if (updatedCodes.length > 0 || source.startsWith('manual')) {
    await recordAudit(conn, ctx, {
      action: 'FX_USD_RATES_SYNCED',
      module: 'settings',
      entityType: 'currency',
      entityId: `USD:${baseCode}`,
      after: {
        anchor: 'USD',
        baseCurrency: baseCode,
        source,
        updatedCount: updatedCodes.length,
        sampleRates: {
          EGP: normalizedUsd.EGP,
          SAR: normalizedUsd.SAR,
          AED: normalizedUsd.AED,
          EUR: normalizedUsd.EUR,
          GBP: normalizedUsd.GBP,
        },
      },
    });
  }

  const freshCurrencies = await conn.queryRaw('SELECT * FROM public.currencies ORDER BY is_base DESC, code ASC');
  return {
    anchor: 'USD',
    baseCurrency: baseCode,
    source,
    updatedCodes,
    usdRates: normalizedUsd,
    currencies: freshCurrencies,
    syncedAt: new Date().toISOString(),
  };
}

export interface CustomUnitPayload {
  code: string;
  nameAr: string;
  nameEn?: string;
  nameFr?: string;
  dimension: 'mass' | 'volume' | 'count' | 'length' | 'area';
  category?: 'measure' | 'container' | 'carton';
  factorToBase: string | number;
  netWeightG?: string | number | null;
  netVolumeMl?: string | number | null;
  unitsPerPack?: string | number | null;
  innerUnitCode?: string | null;
  tareWeightG?: string | number | null;
  dimensionsCm?: string | null;
  defaultCost?: string | number | null;
  notes?: string | null;
  isActive?: boolean;
}

export interface UnitDbRow {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  name_fr: string;
  dimension: 'mass' | 'volume' | 'count' | 'length' | 'area';
  category: 'measure' | 'container' | 'carton';
  factor_to_base: string;
  net_weight_g: string | null;
  net_volume_ml: string | null;
  units_per_pack: string | null;
  inner_unit_code: string | null;
  tare_weight_g: string | null;
  dimensions_cm: string | null;
  default_cost: string | null;
  notes: string | null;
  is_active: boolean;
  is_custom: boolean;
}

const VALID_DIMENSIONS = new Set(['mass', 'volume', 'count', 'length', 'area']);
const VALID_CATEGORIES = new Set(['measure', 'container', 'carton']);

function toNullableDecimalStr(v: string | number | null | undefined, maxScale = 4): string | null {
  if (v === null || v === undefined || String(v).trim() === '') return null;
  const d = toDec(v);
  if (d.lt(0)) throw new DomainError('UNIT_VALUE_INVALID', 'القيمة الرقمية يجب أن تكون أكبر من أو تساوي صفر', 400);
  return d.toFixed(maxScale);
}

async function ensureUnitPackagingColumns(conn: Awaited<ReturnType<typeof openVerifiedTenant>>): Promise<void> {
  const cols: [string, string][] = [
    ['category', "TEXT NOT NULL DEFAULT 'measure'"],
    ['net_weight_g', 'NUMERIC(18,4)'],
    ['net_volume_ml', 'NUMERIC(18,4)'],
    ['units_per_pack', 'NUMERIC(18,4)'],
    ['inner_unit_code', 'TEXT'],
    ['tare_weight_g', 'NUMERIC(18,4)'],
    ['dimensions_cm', 'TEXT'],
    ['default_cost', 'NUMERIC(18,4)'],
    ['notes', 'TEXT'],
    ['is_active', 'BOOLEAN NOT NULL DEFAULT TRUE'],
  ];
  for (const [col, def] of cols) {
    await conn.queryRaw(`ALTER TABLE public.units_of_measure ADD COLUMN IF NOT EXISTS ${col} ${def}`).catch(() => {});
  }
}

export async function listTenantUnits(
  ctx: AuthContext,
  manager: MultiTenantDbManager = getDbManager()
): Promise<UnitDbRow[]> {
  const conn = await openVerifiedTenant(ctx, manager);
  await ensureUnitPackagingColumns(conn);
  return conn.queryRaw<UnitDbRow>(
    `SELECT * FROM public.units_of_measure
     ORDER BY CASE category WHEN 'measure' THEN 0 WHEN 'container' THEN 1 WHEN 'carton' THEN 2 ELSE 3 END,
              dimension, is_custom, code`
  );
}

export async function addCustomUnit(
  ctx: AuthContext,
  input: CustomUnitPayload,
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'settings', 'settings');
  const conn = await openVerifiedTenant(ctx, manager);
  await ensureUnitPackagingColumns(conn);

  const code = String(input.code || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_.-]/g, '');
  if (!code || code.length < 1 || code.length > 32) {
    throw new DomainError('UNIT_CODE_INVALID', 'يرجى إدخال كود وحدة صالح بالإنجليزية (1 إلى 32 حرفًا)', 400);
  }
  const nameAr = String(input.nameAr || '').trim();
  if (!nameAr) {
    throw new DomainError('UNIT_NAME_REQUIRED', 'يرجى إدخال الاسم العربي للوحدة أو العبوة', 400);
  }
  const nameEn = String(input.nameEn || '').trim() || nameAr;
  const nameFr = String(input.nameFr || '').trim() || nameEn;
  const dimension = VALID_DIMENSIONS.has(String(input.dimension)) ? input.dimension : 'count';
  const category = VALID_CATEGORIES.has(String(input.category)) ? input.category! : 'measure';
  const factorDec = toDec(input.factorToBase ?? 1);
  if (factorDec.lte(0)) {
    throw new DomainError('UNIT_FACTOR_INVALID', 'معامل التحويل يجب أن يكون أكبر من صفر', 400);
  }

  const existing = await conn.queryRaw<{ id: string }>(
    'SELECT id FROM public.units_of_measure WHERE LOWER(code) = $1',
    [code]
  );
  if (existing.length > 0) {
    throw new DomainError('UNIT_CODE_EXISTS', `الكود (${code}) موجود بالفعل، اختر كودًا آخر أو عدّل الوحدة الحالية`, 409);
  }

  const id = generateUuid();
  const netWeightG = toNullableDecimalStr(input.netWeightG);
  const netVolumeMl = toNullableDecimalStr(input.netVolumeMl);
  const unitsPerPack = toNullableDecimalStr(input.unitsPerPack);
  const tareWeightG = toNullableDecimalStr(input.tareWeightG);
  const defaultCost = toNullableDecimalStr(input.defaultCost);
  const innerUnitCode = input.innerUnitCode ? String(input.innerUnitCode).trim().toLowerCase() : null;
  const dimensionsCm = input.dimensionsCm ? String(input.dimensionsCm).trim().slice(0, 80) : null;
  const notes = input.notes ? String(input.notes).trim().slice(0, 240) : null;
  const isActive = input.isActive !== false;

  await conn.queryRaw(
    `INSERT INTO public.units_of_measure (
       id, code, name_ar, name_en, name_fr, dimension, category, factor_to_base,
       net_weight_g, net_volume_ml, units_per_pack, inner_unit_code, tare_weight_g,
       dimensions_cm, default_cost, notes, is_active, is_custom
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,TRUE)`,
    [
      id, code, nameAr, nameEn, nameFr, dimension, category, factorDec.toFixed(8),
      netWeightG, netVolumeMl, unitsPerPack, innerUnitCode, tareWeightG,
      dimensionsCm, defaultCost, notes, isActive,
    ]
  );

  const [created] = await conn.queryRaw<UnitDbRow>('SELECT * FROM public.units_of_measure WHERE id = $1', [id]);
  await recordAudit(conn, ctx, {
    action: 'CUSTOM_UNIT_CREATED',
    module: 'settings',
    entityType: 'unit_of_measure',
    entityId: id,
    after: {
      code,
      nameAr,
      category,
      dimension,
      factorToBase: factorDec.toString(),
      netWeightG,
      netVolumeMl,
      unitsPerPack,
      defaultCost,
    },
  });
  return { id, unit: created };
}

export async function updateCustomUnit(
  ctx: AuthContext,
  input: Partial<CustomUnitPayload> & { id: string },
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'settings', 'settings');
  const conn = await openVerifiedTenant(ctx, manager);
  await ensureUnitPackagingColumns(conn);

  const rows = await conn.queryRaw<UnitDbRow>('SELECT * FROM public.units_of_measure WHERE id = $1', [String(input.id)]);
  if (rows.length === 0) {
    throw new DomainError('UNIT_NOT_FOUND', 'الوحدة المطلوبة غير موجودة', 404);
  }
  const prev = rows[0];
  const nameAr = input.nameAr !== undefined ? String(input.nameAr).trim() || prev.name_ar : prev.name_ar;
  const nameEn = input.nameEn !== undefined ? String(input.nameEn).trim() || prev.name_en : prev.name_en;
  const nameFr = input.nameFr !== undefined ? String(input.nameFr).trim() : prev.name_fr;
  const dimension =
    prev.is_custom && input.dimension && VALID_DIMENSIONS.has(String(input.dimension))
      ? input.dimension
      : prev.dimension;
  const category =
    input.category && VALID_CATEGORIES.has(String(input.category))
      ? input.category
      : prev.category;
  const factorStr =
    prev.is_custom && input.factorToBase !== undefined && String(input.factorToBase).trim() !== ''
      ? (() => {
          const d = toDec(input.factorToBase);
          if (d.lte(0)) throw new DomainError('UNIT_FACTOR_INVALID', 'معامل التحويل يجب أن يكون أكبر من صفر', 400);
          return d.toFixed(8);
        })()
      : prev.factor_to_base;

  const netWeightG = input.netWeightG !== undefined ? toNullableDecimalStr(input.netWeightG) : prev.net_weight_g;
  const netVolumeMl = input.netVolumeMl !== undefined ? toNullableDecimalStr(input.netVolumeMl) : prev.net_volume_ml;
  const unitsPerPack = input.unitsPerPack !== undefined ? toNullableDecimalStr(input.unitsPerPack) : prev.units_per_pack;
  const tareWeightG = input.tareWeightG !== undefined ? toNullableDecimalStr(input.tareWeightG) : prev.tare_weight_g;
  const defaultCost = input.defaultCost !== undefined ? toNullableDecimalStr(input.defaultCost) : prev.default_cost;
  const innerUnitCode =
    input.innerUnitCode !== undefined
      ? input.innerUnitCode
        ? String(input.innerUnitCode).trim().toLowerCase()
        : null
      : prev.inner_unit_code;
  const dimensionsCm =
    input.dimensionsCm !== undefined
      ? input.dimensionsCm
        ? String(input.dimensionsCm).trim().slice(0, 80)
        : null
      : prev.dimensions_cm;
  const notes =
    input.notes !== undefined
      ? input.notes
        ? String(input.notes).trim().slice(0, 240)
        : null
      : prev.notes;
  const isActive = input.isActive !== undefined ? Boolean(input.isActive) : prev.is_active;

  await conn.queryRaw(
    `UPDATE public.units_of_measure
     SET name_ar = $2, name_en = $3, name_fr = $4, dimension = $5, category = $6,
         factor_to_base = $7, net_weight_g = $8, net_volume_ml = $9, units_per_pack = $10,
         inner_unit_code = $11, tare_weight_g = $12, dimensions_cm = $13, default_cost = $14,
         notes = $15, is_active = $16
     WHERE id = $1`,
    [
      prev.id, nameAr, nameEn, nameFr, dimension, category,
      factorStr, netWeightG, netVolumeMl, unitsPerPack,
      innerUnitCode, tareWeightG, dimensionsCm, defaultCost,
      notes, isActive,
    ]
  );

  const [updated] = await conn.queryRaw<UnitDbRow>('SELECT * FROM public.units_of_measure WHERE id = $1', [prev.id]);
  await recordAudit(conn, ctx, {
    action: 'CUSTOM_UNIT_UPDATED',
    module: 'settings',
    entityType: 'unit_of_measure',
    entityId: prev.id,
    before: { code: prev.code, nameAr: prev.name_ar, category: prev.category, factorToBase: prev.factor_to_base, isActive: prev.is_active },
    after: { code: prev.code, nameAr, category, factorToBase: factorStr, netWeightG, netVolumeMl, unitsPerPack, defaultCost, isActive },
  });
  return { id: prev.id, unit: updated };
}

export async function deleteCustomUnit(
  ctx: AuthContext,
  unitId: string,
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'settings', 'settings');
  const conn = await openVerifiedTenant(ctx, manager);
  await ensureUnitPackagingColumns(conn);

  const rows = await conn.queryRaw<UnitDbRow>('SELECT * FROM public.units_of_measure WHERE id = $1', [String(unitId)]);
  if (rows.length === 0) {
    throw new DomainError('UNIT_NOT_FOUND', 'الوحدة المطلوبة غير موجودة', 404);
  }
  const unit = rows[0];
  if (!unit.is_custom) {
    throw new DomainError('UNIT_BUILTIN_LOCKED', 'لا يمكن حذف وحدة أساسية للنظام — يمكنك تعديل اسمها أو تعطيلها بدلًا من ذلك', 400);
  }
  const usedItems = await conn.queryRaw<{ cnt: string }>(
    'SELECT COUNT(*)::text AS cnt FROM public.items WHERE LOWER(uom_code) = LOWER($1)',
    [unit.code]
  );
  if (Number(usedItems[0]?.cnt || 0) > 0) {
    throw new DomainError('UNIT_IN_USE', `الوحدة (${unit.name_ar}) مستخدمة في ${usedItems[0].cnt} صنف — يمكنك تعطيلها بدلًا من حذفها`, 409);
  }

  await conn.queryRaw('DELETE FROM public.units_of_measure WHERE id = $1', [unit.id]);
  await recordAudit(conn, ctx, {
    action: 'CUSTOM_UNIT_DELETED',
    module: 'settings',
    entityType: 'unit_of_measure',
    entityId: unit.id,
    before: { code: unit.code, nameAr: unit.name_ar, category: unit.category, dimension: unit.dimension },
  });
  return { ok: true, id: unit.id, code: unit.code };
}

export async function uploadMediaAsset(
  ctx: AuthContext,
  input: { entityType: string; entityId: string; fileName: string; mimeType: string; dataUrl: string; caption?: string; isPrimary?: boolean },
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'media', 'create');
  const conn = await openVerifiedTenant(ctx, manager);
  if (input.isPrimary) {
    await conn.queryRaw('UPDATE public.media_assets SET is_primary = FALSE WHERE entity_type = $1 AND entity_id = $2', [input.entityType, input.entityId]);
  }
  const id = generateUuid();
  const sizeBytes = Buffer.byteLength(input.dataUrl, 'utf8');
  await conn.queryRaw(
    `INSERT INTO public.media_assets (id, entity_type, entity_id, file_name, mime_type, size_bytes, data_url, caption, is_primary, uploaded_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [id, input.entityType, input.entityId, input.fileName, input.mimeType, sizeBytes, input.dataUrl, input.caption ?? '', Boolean(input.isPrimary), ctx.fullName]
  );
  if (input.isPrimary && input.entityType === 'item') {
    await conn.queryRaw('UPDATE public.items SET image_url = $1, version = version + 1 WHERE id = $2', [input.dataUrl, input.entityId]);
  }
  if (input.isPrimary && input.entityType === 'formulation') {
    await conn.queryRaw('UPDATE public.formulations SET image_url = $1, version = version + 1 WHERE id = $2', [input.dataUrl, input.entityId]);
  }
  await recordAudit(conn, ctx, {
    action: 'MEDIA_UPLOADED',
    module: 'media',
    entityType: input.entityType,
    entityId: input.entityId,
    after: { mediaId: id, fileName: input.fileName, mimeType: input.mimeType, sizeBytes, isPrimary: Boolean(input.isPrimary) },
  });
  return { id, fileName: input.fileName, sizeBytes };
}

export async function listMediaAssets(ctx: AuthContext, entityType?: string, entityId?: string, manager: MultiTenantDbManager = getDbManager()) {
  const conn = await openVerifiedTenant(ctx, manager);
  if (entityType && entityId) {
    return conn.queryRaw('SELECT * FROM public.media_assets WHERE entity_type = $1 AND entity_id = $2 ORDER BY is_primary DESC, created_at DESC', [entityType, entityId]);
  }
  return conn.queryRaw('SELECT * FROM public.media_assets ORDER BY created_at DESC LIMIT 60');
}

export async function listAuditLogs(ctx: AuthContext, limit = 100, manager: MultiTenantDbManager = getDbManager()) {
  requirePerm(ctx, 'audit', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  return conn.queryRaw('SELECT * FROM public.audit_logs ORDER BY created_at DESC LIMIT $1', [Math.min(500, limit)]);
}
