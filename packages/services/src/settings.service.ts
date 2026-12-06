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
import { openVerifiedTenant, recordAudit, requirePerm, type AuthContext } from './context';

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
  const units = await conn.queryRaw('SELECT * FROM public.units_of_measure ORDER BY dimension, is_custom, code');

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

export async function addCustomUnit(
  ctx: AuthContext,
  input: { code: string; nameAr: string; nameEn: string; dimension: 'mass' | 'volume' | 'count' | 'length' | 'area'; factorToBase: string | number },
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'settings', 'settings');
  const conn = await openVerifiedTenant(ctx, manager);
  const id = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.units_of_measure (id, code, name_ar, name_en, dimension, factor_to_base, is_custom)
     VALUES ($1,$2,$3,$4,$5,$6,TRUE)`,
    [id, input.code.trim().toLowerCase(), input.nameAr, input.nameEn, input.dimension, String(input.factorToBase)]
  );
  await recordAudit(conn, ctx, {
    action: 'CUSTOM_UNIT_CREATED',
    module: 'settings',
    entityType: 'unit_of_measure',
    entityId: id,
    after: { code: input.code.trim().toLowerCase(), nameAr: input.nameAr, dimension: input.dimension, factorToBase: input.factorToBase },
  });
  return { id, ...input };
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
