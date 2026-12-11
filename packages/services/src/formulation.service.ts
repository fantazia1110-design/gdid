import {
  FORMULATION_QUALITY_TIERS,
  INDUSTRIAL_DEPARTMENTS,
  createFormulationSchema,
  diffFormulationVersions,
  formulationTierVariantInputSchema,
  generateUuid,
  normalizeQualityTier,
  roundQty,
  scaleFormulation,
  toDec,
  type UnitDefinition,
  updateFormulationQualitySchema,
  validatePercentagesSum,
  type FormulationQualityTier,
} from '@bravo/core';
import { getDbManager, type MultiTenantDbManager } from '@bravo/db';
import { assertSameDepartment, DomainError, normalizeDepartment, openVerifiedTenant, recordAudit, requirePerm, type AuthContext } from './context';
import { buildPaginationMeta, normalizePagination, type PaginationInput } from './pagination';
import { inventoryCostPerKg, loadTenantUnitDefinitions } from './unit-costing';

export interface SavedTierVariantInput {
  qualityTier: string;
  notes?: string;
  ingredients: {
    itemId: string;
    additionOrder: number;
    phase?: string;
    percentage: string | number;
    notes?: string;
  }[];
}

interface StoredTierIngredient {
  itemId: string;
  additionOrder: number;
  phase: string;
  percentage: string;
  notes: string;
}

const ensuredTierVariantConns = new WeakSet<object>();

async function ensureTierVariantsTable(conn: { queryRaw: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]> }) {
  if (ensuredTierVariantConns.has(conn)) return;
  await conn.queryRaw(`
    CREATE TABLE IF NOT EXISTS public.formulation_tier_variants (
      id TEXT PRIMARY KEY,
      formulation_id TEXT NOT NULL REFERENCES public.formulations(id) ON DELETE CASCADE,
      quality_tier TEXT NOT NULL CHECK (quality_tier IN ('vip', 'medium', 'economy')),
      ingredients_json TEXT NOT NULL DEFAULT '[]',
      notes TEXT NOT NULL DEFAULT '',
      updated_by TEXT NOT NULL DEFAULT 'system',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (formulation_id, quality_tier)
    )
  `);
  await conn.queryRaw(`CREATE INDEX IF NOT EXISTS idx_ftv_formula ON public.formulation_tier_variants(formulation_id)`);
  ensuredTierVariantConns.add(conn);
}

async function syncFormulationTierVariants(
  conn: { queryRaw: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]> },
  formulationId: string,
  department: string,
  nativeTier: FormulationQualityTier,
  baseBatchKg: string | number,
  tierVariants: SavedTierVariantInput[],
  updatedBy: string,
  units: UnitDefinition[]
) {
  await ensureTierVariantsTable(conn);

  const normalizedMap = new Map<FormulationQualityTier, ReturnType<typeof formulationTierVariantInputSchema.parse>>();
  for (const rawVar of tierVariants) {
    const parsedVar = formulationTierVariantInputSchema.parse({
      ...rawVar,
      qualityTier: normalizeQualityTier(rawVar.qualityTier),
    });
    if (parsedVar.qualityTier !== nativeTier) normalizedMap.set(parsedVar.qualityTier, parsedVar);
  }

  const prepared: Array<{
    tier: FormulationQualityTier;
    notes: string;
    storedIngredients: StoredTierIngredient[];
  }> = [];

  for (const [tier, variant] of normalizedMap.entries()) {
    const tierLabel = FORMULATION_QUALITY_TIERS[tier].labelAr;
    const pctCheck = validatePercentagesSum(variant.ingredients);
    if (!pctCheck.isBalanced) {
      throw new DomainError(
        'PERCENTAGES_NOT_100',
        `مجموع نسب مكوّنات (${tierLabel}) يجب أن يساوي 100.00%. المجموع الحالي: ${pctCheck.totalPct}% (الفرق ${pctCheck.delta}%).`,
        400,
        { qualityTier: tier, ...pctCheck }
      );
    }

    const enriched = [];
    const storedIngredients: StoredTierIngredient[] = [];
    for (let idx = 0; idx < variant.ingredients.length; idx++) {
      const ing = variant.ingredients[idx];
      const rows = await conn.queryRaw<{ id: string; code: string; name_ar: string; department: string; avg_cost: string; uom_code: string }>(
        'SELECT id, code, name_ar, department, avg_cost::text, uom_code FROM public.items WHERE id = $1',
        [ing.itemId]
      );
      const item = rows[0];
      if (!item) throw new DomainError('ITEM_NOT_FOUND', `المكوّن '${ing.itemId}' غير موجود (${tierLabel}).`, 404);
      assertSameDepartment(item.department, department, `المكوّن (${item.code}) في ${tierLabel}`);
      const additionOrder = ing.additionOrder || idx + 1;
      const phase = (ing.phase || 'A').trim() || 'A';
      const percentage = toDec(ing.percentage).toFixed(4);
      enriched.push({
        itemId: item.id,
        itemCode: item.code,
        itemName: item.name_ar,
        additionOrder,
        phase,
        percentage,
        unitCostPerKg: inventoryCostPerKg({ itemId: item.id, itemCode: item.code, avgCost: item.avg_cost, uomCode: item.uom_code }, units),
        notes: ing.notes ?? '',
      });
      storedIngredients.push({ itemId: item.id, additionOrder, phase, percentage, notes: ing.notes ?? '' });
    }

    scaleFormulation(enriched, baseBatchKg);
    prepared.push({ tier, notes: (variant.notes ?? '').trim(), storedIngredients });
  }

  const keepTiers = prepared.map((variant) => variant.tier);
  if (keepTiers.length === 0) {
    await conn.queryRaw('DELETE FROM public.formulation_tier_variants WHERE formulation_id = $1', [formulationId]);
  } else {
    await conn.queryRaw(
      `DELETE FROM public.formulation_tier_variants
       WHERE formulation_id = $1 AND quality_tier <> ALL($2::text[])`,
      [formulationId, keepTiers]
    );
  }

  for (const variant of prepared) {
    await conn.queryRaw(
      `INSERT INTO public.formulation_tier_variants
         (id, formulation_id, quality_tier, ingredients_json, notes, updated_by, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       ON CONFLICT (formulation_id, quality_tier) DO UPDATE SET
         ingredients_json = EXCLUDED.ingredients_json,
         notes = EXCLUDED.notes,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
      [generateUuid(), formulationId, variant.tier, JSON.stringify(variant.storedIngredients), variant.notes, updatedBy]
    );
  }
}

async function loadFormulationTierVariants(
  conn: { queryRaw: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]> },
  formulationId: string,
  nativeTier: FormulationQualityTier,
  scaleKg: number,
  units: UnitDefinition[]
) {
  await ensureTierVariantsTable(conn);
  const rows = await conn.queryRaw<{
    quality_tier: string;
    ingredients_json: string;
    notes: string;
    updated_by: string;
    updated_at: string;
  }>(
    `SELECT quality_tier, ingredients_json, notes, updated_by, updated_at::text
     FROM public.formulation_tier_variants
     WHERE formulation_id = $1`,
    [formulationId]
  );

  const result: Partial<Record<FormulationQualityTier, {
    isCustom: true;
    qualityTier: FormulationQualityTier;
    notes: string;
    updatedBy: string;
    updatedAt: string;
    ingredients: Array<{
      item_id: string;
      addition_order: number;
      phase: string;
      percentage: string;
      notes: string;
      item_code: string;
      item_name_ar: string;
      live_cost_per_kg: string;
    }>;
    scaled: ReturnType<typeof scaleFormulation>;
  }>> = {};

  const parsedRows: Array<{ row: typeof rows[number]; tier: FormulationQualityTier; items: StoredTierIngredient[] }> = [];
  const itemIds = new Set<string>();
  for (const row of rows) {
    const tier = normalizeQualityTier(row.quality_tier);
    if (tier === nativeTier) continue;
    try {
      const items = JSON.parse(row.ingredients_json || '[]') as StoredTierIngredient[];
      if (!Array.isArray(items) || items.length === 0) continue;
      parsedRows.push({ row, tier, items });
      for (const item of items) if (item.itemId) itemIds.add(item.itemId);
    } catch {
      // Skip malformed JSON safely.
    }
  }
  if (itemIds.size === 0) return result;

  const dbItems = await conn.queryRaw<{
    id: string; code: string; name_ar: string; avg_cost: string; uom_code: string;
  }>(
    `SELECT id, code, name_ar, avg_cost::text, uom_code
     FROM public.items WHERE id = ANY($1::text[])`,
    [Array.from(itemIds)]
  );
  const itemMap = new Map(dbItems.map((item) => [item.id, item]));

  for (const { row, tier, items } of parsedRows) {
    const resolved = items
      .map((ing, idx) => {
        const item = itemMap.get(ing.itemId);
        if (!item) return null;
        return {
          item_id: item.id,
          addition_order: Number(ing.additionOrder) || idx + 1,
          phase: ing.phase || 'A',
          percentage: String(ing.percentage ?? 0),
          notes: ing.notes ?? '',
          item_code: item.code,
          item_name_ar: item.name_ar,
          live_cost_per_kg: inventoryCostPerKg({ itemId: item.id, itemCode: item.code, avgCost: item.avg_cost, uomCode: item.uom_code }, units),
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .sort((a, b) => a.addition_order - b.addition_order);

    if (resolved.length === 0) continue;
    const scaled = scaleFormulation(
      resolved.map((item) => ({
        itemId: item.item_id,
        itemCode: item.item_code,
        itemName: item.item_name_ar,
        additionOrder: item.addition_order,
        phase: item.phase,
        percentage: item.percentage,
        unitCostPerKg: item.live_cost_per_kg,
        notes: item.notes,
      })),
      scaleKg
    );
    result[tier] = {
      isCustom: true,
      qualityTier: tier,
      notes: row.notes || '',
      updatedBy: row.updated_by || 'system',
      updatedAt: row.updated_at || '',
      ingredients: resolved,
      scaled,
    };
  }

  return result;
}

export async function listFormulations(
  ctx: AuthContext,
  filters?: { department?: string; qualityTier?: string; search?: string } & PaginationInput,
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'formulations', 'view');
  const conn = await openVerifiedTenant(ctx, manager);

  const dep = filters?.department && filters.department !== 'all' ? filters.department : null;
  const depParams = dep ? [dep] : [];
  const pg = normalizePagination(filters, { limit: 200, maxLimit: 500 });

  const [categories, tierRows, rows] = await Promise.all([
    conn.queryRaw(
      `SELECT * FROM public.categories ${dep ? 'WHERE department = $1' : ''} ORDER BY department, is_custom, code`,
      depParams
    ),
    conn.queryRaw<{ qt: string; c: string }>(
      `SELECT COALESCE(quality_tier, 'medium') AS qt, COUNT(*)::text AS c
       FROM public.formulations ${dep ? 'WHERE department = $1' : ''}
       GROUP BY COALESCE(quality_tier, 'medium')`,
      depParams
    ),
    conn.queryRaw<{
      id: string; code: string; name_ar: string; name_en: string; department: string;
      subcategory: string; quality_tier: string; description: string; image_url: string; base_batch_size_kg: string;
      current_version: number; status: string;
      safety_precautions: string; equipment_required: string; final_specs: string;
      notes: string; finished_item_id: string | null; updated_at: string;
      cost_per_kg: string; version_id: string; ingredient_count: string;
    }>(
      `WITH ing_counts AS (
         SELECT version_id, COUNT(*)::text AS cnt
         FROM public.formulation_ingredients
         GROUP BY version_id
       )
       SELECT f.*,
         COALESCE(f.quality_tier, 'medium') AS quality_tier,
         fv.id AS version_id,
         COALESCE(fv.cost_per_kg, 0)::text AS cost_per_kg,
         COALESCE(ic.cnt, '0') AS ingredient_count
       FROM public.formulations f
       LEFT JOIN public.formulation_versions fv
         ON fv.formulation_id = f.id AND fv.version_no = f.current_version
       LEFT JOIN ing_counts ic ON ic.version_id = fv.id
       ${dep ? 'WHERE f.department = $1' : ''}
       ORDER BY f.department ASC, f.code ASC`,
      depParams
    ),
  ]);

  const tierCounts = { all: 0, vip: 0, medium: 0, economy: 0 };
  for (const tr of tierRows) {
    const k = normalizeQualityTier(tr.qt);
    const n = Number(tr.c ?? 0);
    tierCounts[k] += n;
    tierCounts.all += n;
  }

  const tierFilter =
    filters?.qualityTier && filters.qualityTier !== 'all' ? normalizeQualityTier(filters.qualityTier) : null;
  const q = pg.search.toLowerCase();
  const filtered = rows
    .map((r) => ({ ...r, quality_tier: normalizeQualityTier(r.quality_tier) }))
    .filter((r) => {
      if (tierFilter && r.quality_tier !== tierFilter) return false;
      if (q) {
        const tMeta = FORMULATION_QUALITY_TIERS[r.quality_tier];
        const hay = `${r.code} ${r.name_ar} ${r.name_en} ${r.subcategory} ${r.quality_tier} ${tMeta.labelAr} ${tMeta.labelEn} ${tMeta.labelFr}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  const paged = filtered.slice(pg.offset, pg.offset + pg.limit);

  return {
    departments: INDUSTRIAL_DEPARTMENTS,
    qualityTiers: FORMULATION_QUALITY_TIERS,
    tierCounts,
    categories,
    formulations: paged,
    pagination: buildPaginationMeta(filtered.length, pg.page, pg.limit),
  };
}

export async function getFormulationDetail(
  ctx: AuthContext,
  formulationId: string,
  targetScaleKg?: number,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'formulations', 'view');
  const conn = await openVerifiedTenant(ctx, manager);

  const fRows = await conn.queryRaw<Record<string, unknown>>('SELECT * FROM public.formulations WHERE id = $1', [formulationId]);
  const formula = fRows[0];
  if (!formula) throw new DomainError('NOT_FOUND', 'Formulation not found', 404);
  assertSameDepartment(String(formula.department ?? ''), departmentScope, 'التركيبة');
  const units = await loadTenantUnitDefinitions(ctx, manager);

  const versions = await conn.queryRaw<{
    id: string; version_no: number; change_summary: string; status: string;
    total_pct: string; cost_per_kg: string; approved_by: string | null; approved_at: string | null; created_at: string;
  }>('SELECT * FROM public.formulation_versions WHERE formulation_id = $1 ORDER BY version_no DESC', [formulationId]);

  const activeVersion = versions.find((v) => v.version_no === Number(formula.current_version)) ?? versions[0];
  const ingredients = activeVersion
    ? await conn.queryRaw<{
        id: string; item_id: string; addition_order: number; phase: string; percentage: string;
        qty_grams: string; unit_cost_snapshot: string; notes: string;
        item_code: string; item_name_ar: string; item_name_en: string; live_avg_cost: string; uom_code: string;
      }>(
        `SELECT fi.*, i.code AS item_code, i.name_ar AS item_name_ar, i.name_en AS item_name_en,
                i.avg_cost::text AS live_avg_cost, i.uom_code
         FROM public.formulation_ingredients fi
         JOIN public.items i ON i.id = fi.item_id
         WHERE fi.version_id = $1
         ORDER BY fi.addition_order ASC`,
        [activeVersion.id]
      )
    : [];

  const steps = activeVersion
    ? await conn.queryRaw('SELECT * FROM public.formulation_steps WHERE version_id = $1 ORDER BY step_no ASC', [activeVersion.id])
    : [];

  const scaleKg = targetScaleKg && targetScaleKg > 0 ? targetScaleKg : Number(formula.base_batch_size_kg || 100);
  const scaled = scaleFormulation(
    ingredients.map((i) => ({
      itemId: i.item_id,
      itemCode: i.item_code,
      itemName: i.item_name_ar,
      additionOrder: i.addition_order,
      phase: i.phase,
      percentage: i.percentage,
      unitCostPerKg: inventoryCostPerKg({ itemId: i.item_id, itemCode: i.item_code, avgCost: i.live_avg_cost, uomCode: i.uom_code }, units),
      notes: i.notes,
    })),
    scaleKg
  );

  const nativeTier = normalizeQualityTier(String(formula.quality_tier ?? 'medium'));
  const [media, tierVariants] = await Promise.all([
    conn.queryRaw(
      `SELECT * FROM public.media_assets WHERE entity_type = 'formulation' AND entity_id = $1 ORDER BY is_primary DESC, created_at DESC`,
      [formulationId]
    ),
    loadFormulationTierVariants(conn, formulationId, nativeTier, scaleKg, units),
  ]);

  return {
    formula: { ...formula, quality_tier: nativeTier },
    versions,
    activeVersion,
    ingredients,
    steps,
    scaled,
    tierVariants,
    media,
  };
}

export async function createFormulation(
  ctx: AuthContext,
  rawInput: unknown,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'formulations', 'create');
  const parsed = createFormulationSchema.parse(rawInput);
  const forcedDept = normalizeDepartment(departmentScope) ?? parsed.department;
  const input = { ...parsed, department: forcedDept };
  const conn = await openVerifiedTenant(ctx, manager);
  const units = await loadTenantUnitDefinitions(ctx, manager);

  const pctCheck = validatePercentagesSum(input.ingredients);
  if (!pctCheck.isBalanced) {
    throw new DomainError(
      'PERCENTAGES_NOT_100',
      `Ingredient percentages must sum to 100.00%. Current total: ${pctCheck.totalPct}% (delta ${pctCheck.delta}%).`,
      400,
      pctCheck
    );
  }

  const code = input.code.trim().toUpperCase();
  const dup = await conn.queryRaw('SELECT id FROM public.formulations WHERE code = $1', [code]);
  if (dup.length > 0) throw new DomainError('DUPLICATE_CODE', `Formulation code '${code}' already exists.`, 409);

  // Pull live cost for every ingredient from tenant inventory (strictly same department!)
  const enriched = [];
  for (const ing of input.ingredients) {
    const itRows = await conn.queryRaw<{ id: string; code: string; name_ar: string; department: string; avg_cost: string; uom_code: string }>(
      'SELECT id, code, name_ar, department, avg_cost::text, uom_code FROM public.items WHERE id = $1',
      [ing.itemId]
    );
    const it = itRows[0];
    if (!it) throw new DomainError('ITEM_NOT_FOUND', `Ingredient item '${ing.itemId}' not found.`, 404);
    assertSameDepartment(it.department, forcedDept, `المكوّن (${it.code})`);
    enriched.push({
      itemId: it.id,
      itemCode: it.code,
      itemName: it.name_ar,
      additionOrder: ing.additionOrder,
      phase: ing.phase,
      percentage: ing.percentage,
      unitCostPerKg: inventoryCostPerKg({ itemId: it.id, itemCode: it.code, avgCost: it.avg_cost, uomCode: it.uom_code }, units),
      notes: ing.notes,
    });
  }

  const scaled = scaleFormulation(enriched, input.baseBatchSizeKg);
  const deptImg = INDUSTRIAL_DEPARTMENTS[input.department].heroImage;

  const fId = generateUuid();
  const vId = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.formulations (id, code, name_ar, name_en, department, subcategory, quality_tier, description, image_url, base_batch_size_kg, current_version, status, safety_precautions, equipment_required, final_specs, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,1,'approved',$11,$12,$13,$14)`,
    [
      fId, code, input.nameAr, input.nameEn, input.department, input.subcategory,
      normalizeQualityTier(input.qualityTier),
      input.description, input.imageUrl || deptImg, roundQty(input.baseBatchSizeKg, 4),
      input.safetyPrecautions, input.equipmentRequired,
      input.finalSpecs, input.notes,
    ]
  );

  await conn.queryRaw(
    `INSERT INTO public.formulation_versions (id, formulation_id, version_no, change_summary, status, total_pct, cost_per_kg, approved_by, approved_at)
     VALUES ($1,$2,1,$3,'approved',$4,$5,$6,NOW())`,
    [vId, fId, input.changeSummary || 'الإصدار الأول المعتمد', scaled.totalPercentage, scaled.costPerKg, ctx.fullName]
  );

  for (const ing of scaled.ingredients) {
    await conn.queryRaw(
      `INSERT INTO public.formulation_ingredients (id, version_id, item_id, addition_order, phase, percentage, qty_grams, unit_cost_snapshot, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [generateUuid(), vId, ing.itemId, ing.additionOrder, ing.phase, ing.percentage, ing.qtyGrams, ing.unitCostPerKg, ing.notes ?? '']
    );
  }

  for (const st of input.steps) {
    await conn.queryRaw(
      `INSERT INTO public.formulation_steps (id, version_id, step_no, title, instruction, stirring_minutes, stirring_rpm, temperature_c, equipment)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [generateUuid(), vId, st.stepNo, st.title, st.instruction, st.stirringMinutes, st.stirringRpm, st.temperatureC, st.equipment]
    );
  }

  const nativeTier = normalizeQualityTier(input.qualityTier);
  if (input.tierVariants && input.tierVariants.length > 0) {
    await syncFormulationTierVariants(conn, fId, input.department, nativeTier, input.baseBatchSizeKg, input.tierVariants, ctx.fullName, units);
  }

  await recordAudit(conn, ctx, {
    action: 'FORMULATION_CREATED',
    module: 'formulations',
    entityType: 'formulation',
    entityId: fId,
    after: { code, qualityTier: nativeTier, costPerKg: scaled.costPerKg, customTierCount: input.tierVariants?.length ?? 0 },
  });
  return { id: fId, versionId: vId, code, qualityTier: nativeTier, scaled };
}

export async function updateFormulationQualityTier(
  ctx: AuthContext,
  formulationId: string,
  rawInput: unknown,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'formulations', 'edit');
  const parsed = updateFormulationQualitySchema.parse(rawInput);
  const conn = await openVerifiedTenant(ctx, manager);

  const fRows = await conn.queryRaw<{ id: string; code: string; department: string; quality_tier: string }>(
    `SELECT id, code, department, COALESCE(quality_tier, 'medium') AS quality_tier FROM public.formulations WHERE id = $1`,
    [formulationId]
  );
  const formula = fRows[0];
  if (!formula) throw new DomainError('NOT_FOUND', 'Formulation not found', 404);
  assertSameDepartment(formula.department, departmentScope, 'التركيبة');

  const beforeTier = normalizeQualityTier(formula.quality_tier);
  const afterTier = parsed.qualityTier;
  await conn.queryRaw(
    `UPDATE public.formulations SET quality_tier = $1, version = version + 1, updated_at = NOW() WHERE id = $2`,
    [afterTier, formulationId]
  );

  await recordAudit(conn, ctx, {
    action: 'FORMULATION_QUALITY_UPDATED',
    module: 'formulations',
    entityType: 'formulation',
    entityId: formulationId,
    before: { code: formula.code, qualityTier: beforeTier },
    after: { code: formula.code, qualityTier: afterTier },
  });

  return { id: formulationId, code: formula.code, quality_tier: afterTier, qualityTier: afterTier };
}

export async function createFormulationVersion(
  ctx: AuthContext,
  formulationId: string,
  input: {
    changeSummary: string;
    approveImmediately?: boolean;
    ingredients: { itemId: string; additionOrder: number; phase?: string; percentage: string | number; notes?: string }[];
    steps?: { stepNo: number; title: string; instruction: string; stirringMinutes: number; stirringRpm: number; temperatureC: number; equipment?: string }[];
  },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'formulations', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const units = await loadTenantUnitDefinitions(ctx, manager);

  const fRows = await conn.queryRaw<{ id: string; code: string; department: string; base_batch_size_kg: string; current_version: number }>(
    'SELECT id, code, department, base_batch_size_kg::text, current_version FROM public.formulations WHERE id = $1',
    [formulationId]
  );
  const formula = fRows[0];
  if (!formula) throw new DomainError('NOT_FOUND', 'Formulation not found', 404);
  assertSameDepartment(formula.department, departmentScope, 'التركيبة');

  const pctCheck = validatePercentagesSum(input.ingredients);
  if (!pctCheck.isBalanced) {
    throw new DomainError('PERCENTAGES_NOT_100', `Ingredient percentages must sum to 100%. Got ${pctCheck.totalPct}%.`, 400);
  }

  const maxV = await conn.queryRaw<{ m: number }>(
    'SELECT COALESCE(MAX(version_no), 0) AS m FROM public.formulation_versions WHERE formulation_id = $1',
    [formulationId]
  );
  const nextVer = Number(maxV[0]?.m ?? 0) + 1;

  const enriched = [];
  for (const ing of input.ingredients) {
    const itRows = await conn.queryRaw<{ id: string; code: string; name_ar: string; department: string; avg_cost: string; uom_code: string }>(
      'SELECT id, code, name_ar, department, avg_cost::text, uom_code FROM public.items WHERE id = $1',
      [ing.itemId]
    );
    if (!itRows[0]) throw new DomainError('ITEM_NOT_FOUND', `Item ${ing.itemId} not found`, 404);
    assertSameDepartment(itRows[0].department, formula.department, `المكوّن (${itRows[0].code})`);
    enriched.push({
      itemId: itRows[0].id,
      itemCode: itRows[0].code,
      itemName: itRows[0].name_ar,
      additionOrder: ing.additionOrder,
      phase: ing.phase || 'A',
      percentage: ing.percentage,
      unitCostPerKg: inventoryCostPerKg({ itemId: itRows[0].id, itemCode: itRows[0].code, avgCost: itRows[0].avg_cost, uomCode: itRows[0].uom_code }, units),
      notes: ing.notes,
    });
  }

  const scaled = scaleFormulation(enriched, formula.base_batch_size_kg);
  const approve = Boolean(input.approveImmediately);
  if (approve) {
    requirePerm(ctx, 'formulations', 'approve');
    await conn.queryRaw(
      `UPDATE public.formulation_versions SET status = 'archived' WHERE formulation_id = $1 AND status = 'approved'`,
      [formulationId]
    );
    await conn.queryRaw(
      `UPDATE public.formulations SET current_version = $1, version = version + 1, updated_at = NOW() WHERE id = $2`,
      [nextVer, formulationId]
    );
  }

  const vId = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.formulation_versions (id, formulation_id, version_no, change_summary, status, total_pct, cost_per_kg, approved_by, approved_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [vId, formulationId, nextVer, input.changeSummary, approve ? 'approved' : 'draft', scaled.totalPercentage, scaled.costPerKg, approve ? ctx.fullName : null, approve ? new Date().toISOString() : null]
  );

  for (const ing of scaled.ingredients) {
    await conn.queryRaw(
      `INSERT INTO public.formulation_ingredients (id, version_id, item_id, addition_order, phase, percentage, qty_grams, unit_cost_snapshot, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [generateUuid(), vId, ing.itemId, ing.additionOrder, ing.phase, ing.percentage, ing.qtyGrams, ing.unitCostPerKg, ing.notes ?? '']
    );
  }

  for (const st of input.steps ?? []) {
    await conn.queryRaw(
      `INSERT INTO public.formulation_steps (id, version_id, step_no, title, instruction, stirring_minutes, stirring_rpm, temperature_c, equipment)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [generateUuid(), vId, st.stepNo, st.title, st.instruction, st.stirringMinutes, st.stirringRpm, st.temperatureC, st.equipment ?? '']
    );
  }

  await recordAudit(conn, ctx, {
    action: 'FORMULATION_VERSION_CREATED', module: 'formulations', entityType: 'formulation', entityId: formulationId,
    after: { versionNo: nextVer, approved: approve, costPerKg: scaled.costPerKg, changeSummary: input.changeSummary },
  });

  return { versionId: vId, versionNo: nextVer, status: approve ? 'approved' : 'draft', scaled };
}

export async function compareFormulationVersions(
  ctx: AuthContext,
  formulationId: string,
  fromVersion: number,
  toVersion: number,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'formulations', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  if (departmentScope) {
    const fRows = await conn.queryRaw<{ department: string }>('SELECT department FROM public.formulations WHERE id = $1', [formulationId]);
    if (!fRows[0]) throw new DomainError('NOT_FOUND', 'Formulation not found', 404);
    assertSameDepartment(fRows[0].department, departmentScope, 'التركيبة');
  }

  const loadIngs = async (vNo: number) => {
    return conn.queryRaw<{
      item_id: string; item_name_ar: string; addition_order: number; percentage: string; unit_cost_snapshot: string;
    }>(
      `SELECT fi.item_id, i.name_ar AS item_name_ar, fi.addition_order, fi.percentage::text, fi.unit_cost_snapshot::text
       FROM public.formulation_ingredients fi
       JOIN public.formulation_versions fv ON fv.id = fi.version_id
       JOIN public.items i ON i.id = fi.item_id
       WHERE fv.formulation_id = $1 AND fv.version_no = $2`,
      [formulationId, vNo]
    );
  };

  const a = await loadIngs(fromVersion);
  const b = await loadIngs(toVersion);
  if (a.length === 0 || b.length === 0) {
    throw new DomainError('VERSION_NOT_FOUND', `Could not find both versions v${fromVersion} and v${toVersion}.`, 404);
  }

  return diffFormulationVersions(
    fromVersion,
    a.map((x) => ({ itemId: x.item_id, itemName: x.item_name_ar, additionOrder: x.addition_order, percentage: x.percentage, unitCostPerKg: x.unit_cost_snapshot })),
    toVersion,
    b.map((x) => ({ itemId: x.item_id, itemName: x.item_name_ar, additionOrder: x.addition_order, percentage: x.percentage, unitCostPerKg: x.unit_cost_snapshot }))
  );
}

export async function createCustomCategory(
  ctx: AuthContext,
  input: { code: string; department: 'detergents' | 'cosmetics' | 'perfumes'; nameAr: string; nameEn: string },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'formulations', 'create');
  const conn = await openVerifiedTenant(ctx, manager);
  const dep = normalizeDepartment(departmentScope) ?? input.department;
  const id = generateUuid();
  const color = INDUSTRIAL_DEPARTMENTS[dep].primaryColor;
  await conn.queryRaw(
    `INSERT INTO public.categories (id, code, department, name_ar, name_en, color_hex, is_custom) VALUES ($1,$2,$3,$4,$5,$6,TRUE)`,
    [id, input.code.trim().toLowerCase().replace(/\s+/g, '_'), dep, input.nameAr, input.nameEn, color]
  );
  return { id, ...input, department: dep, colorHex: color };
}

export async function updateFormulation(
  ctx: AuthContext,
  formulationId: string,
  input: {
    code?: string;
    nameAr?: string;
    nameEn?: string;
    subcategory?: string;
    qualityTier?: string;
    status?: string;
    description?: string;
    imageUrl?: string;
    baseBatchSizeKg?: string | number;
    safetyPrecautions?: string;
    equipmentRequired?: string;
    finalSpecs?: string;
    notes?: string;
    changeSummary?: string;
    targetVersionNo?: number;
    ingredients?: {
      itemId: string;
      additionOrder: number;
      phase?: string;
      percentage: string | number;
      notes?: string;
    }[];
    tierVariants?: SavedTierVariantInput[];
    steps?: {
      stepNo: number;
      title: string;
      instruction: string;
      stirringMinutes: number;
      stirringRpm: number;
      temperatureC: number;
      equipment?: string;
    }[];
  },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'formulations', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const units = await loadTenantUnitDefinitions(ctx, manager);

  const fRows = await conn.queryRaw<{
    id: string; code: string; name_ar: string; name_en: string; department: string;
    subcategory: string; quality_tier: string; description: string; image_url: string;
    base_batch_size_kg: string; current_version: number;
    status: string; safety_precautions: string; equipment_required: string; final_specs: string; notes: string;
  }>('SELECT * FROM public.formulations WHERE id = $1', [formulationId]);
  const existing = fRows[0];
  if (!existing) throw new DomainError('NOT_FOUND', 'Formulation not found', 404);
  assertSameDepartment(existing.department, departmentScope, 'التركيبة');

  const nextCode = input.code !== undefined && input.code.trim() ? input.code.trim().toUpperCase() : existing.code;
  if (nextCode !== existing.code) {
    const dup = await conn.queryRaw('SELECT id FROM public.formulations WHERE code = $1 AND id <> $2', [nextCode, formulationId]);
    if (dup.length > 0) throw new DomainError('DUPLICATE_CODE', `Formulation code '${nextCode}' already exists.`, 409);
  }

  const nextBatchKg =
    input.baseBatchSizeKg !== undefined && String(input.baseBatchSizeKg).trim() !== ''
      ? roundQty(toDec(input.baseBatchSizeKg).gt(0) ? input.baseBatchSizeKg : existing.base_batch_size_kg, 4)
      : existing.base_batch_size_kg;

  const nextQuality = input.qualityTier !== undefined ? normalizeQualityTier(input.qualityTier) : normalizeQualityTier(existing.quality_tier);
  const nextStatus = input.status !== undefined && input.status.trim() ? input.status.trim() : existing.status;
  const nextNameAr = input.nameAr !== undefined && input.nameAr.trim() ? input.nameAr.trim() : existing.name_ar;
  const nextNameEn = input.nameEn !== undefined ? input.nameEn.trim() : existing.name_en;
  const nextSubcat = input.subcategory !== undefined ? input.subcategory.trim() : existing.subcategory;
  const nextDesc = input.description !== undefined ? input.description : existing.description;
  const nextSafety = input.safetyPrecautions !== undefined ? input.safetyPrecautions : existing.safety_precautions;
  const nextEquip = input.equipmentRequired !== undefined ? input.equipmentRequired : existing.equipment_required;
  const nextSpecs = input.finalSpecs !== undefined ? input.finalSpecs : existing.final_specs;
  const nextNotes = input.notes !== undefined ? input.notes : existing.notes;
  const deptKey = existing.department as keyof typeof INDUSTRIAL_DEPARTMENTS;
  const defaultImg = INDUSTRIAL_DEPARTMENTS[deptKey]?.heroImage || existing.image_url;
  const nextImage = input.imageUrl !== undefined ? (input.imageUrl.trim() || defaultImg) : existing.image_url;

  const targetVerNo = input.targetVersionNo ?? Number(existing.current_version);
  const verRows = await conn.queryRaw<{ id: string; version_no: number; change_summary: string }>(
    'SELECT id, version_no, change_summary FROM public.formulation_versions WHERE formulation_id = $1 AND version_no = $2',
    [formulationId, targetVerNo]
  );
  const activeVer = verRows[0];

  if (input.ingredients && activeVer) {
    if (input.ingredients.length === 0) {
      throw new DomainError('EMPTY_INGREDIENTS', 'يجب إضافة مكوّن واحد على الأقل للتركيبة.', 400);
    }
    const pctCheck = validatePercentagesSum(input.ingredients);
    if (!pctCheck.isBalanced) {
      throw new DomainError(
        'PERCENTAGES_NOT_100',
        `مجموع نسب المكوّنات يجب أن يساوي 100.00%. المجموع الحالي: ${pctCheck.totalPct}% (الفرق ${pctCheck.delta}%).`,
        400,
        pctCheck
      );
    }

    const enriched = [];
    for (let idx = 0; idx < input.ingredients.length; idx++) {
      const ing = input.ingredients[idx];
      const itRows = await conn.queryRaw<{ id: string; code: string; name_ar: string; department: string; avg_cost: string; uom_code: string }>(
        'SELECT id, code, name_ar, department, avg_cost::text, uom_code FROM public.items WHERE id = $1',
        [ing.itemId]
      );
      const it = itRows[0];
      if (!it) throw new DomainError('ITEM_NOT_FOUND', `Ingredient item '${ing.itemId}' not found.`, 404);
      assertSameDepartment(it.department, existing.department, `المكوّن (${it.code})`);
      enriched.push({
        itemId: it.id,
        itemCode: it.code,
        itemName: it.name_ar,
        additionOrder: ing.additionOrder || idx + 1,
        phase: ing.phase || 'A',
        percentage: ing.percentage,
        unitCostPerKg: inventoryCostPerKg({ itemId: it.id, itemCode: it.code, avgCost: it.avg_cost, uomCode: it.uom_code }, units),
        notes: ing.notes ?? '',
      });
    }

    const scaled = scaleFormulation(enriched, nextBatchKg);

    await conn.queryRaw('DELETE FROM public.formulation_ingredients WHERE version_id = $1', [activeVer.id]);
    for (const ing of scaled.ingredients) {
      await conn.queryRaw(
        `INSERT INTO public.formulation_ingredients (id, version_id, item_id, addition_order, phase, percentage, qty_grams, unit_cost_snapshot, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [generateUuid(), activeVer.id, ing.itemId, ing.additionOrder, ing.phase, ing.percentage, ing.qtyGrams, ing.unitCostPerKg, ing.notes ?? '']
      );
    }

    await conn.queryRaw(
      `UPDATE public.formulation_versions
       SET total_pct = $1, cost_per_kg = $2, change_summary = $3
       WHERE id = $4`,
      [scaled.totalPercentage, scaled.costPerKg, input.changeSummary?.trim() || activeVer.change_summary, activeVer.id]
    );
  } else if (activeVer && (input.baseBatchSizeKg !== undefined || input.changeSummary !== undefined)) {
    const curIngs = await conn.queryRaw<{
      item_id: string; item_code: string; item_name_ar: string; addition_order: number; phase: string;
      percentage: string; avg_cost: string; uom_code: string; notes: string;
    }>(
      `SELECT fi.item_id, i.code AS item_code, i.name_ar AS item_name_ar, fi.addition_order, fi.phase,
              fi.percentage::text, i.avg_cost::text, i.uom_code, fi.notes
       FROM public.formulation_ingredients fi
       JOIN public.items i ON i.id = fi.item_id
       WHERE fi.version_id = $1 ORDER BY fi.addition_order ASC`,
      [activeVer.id]
    );
    if (curIngs.length > 0) {
      const scaled = scaleFormulation(
        curIngs.map((x) => ({
          itemId: x.item_id,
          itemCode: x.item_code,
          itemName: x.item_name_ar,
          additionOrder: x.addition_order,
          phase: x.phase,
          percentage: x.percentage,
          unitCostPerKg: inventoryCostPerKg({ itemId: x.item_id, itemCode: x.item_code, avgCost: x.avg_cost, uomCode: x.uom_code }, units),
          notes: x.notes,
        })),
        nextBatchKg
      );
      await conn.queryRaw(
        `UPDATE public.formulation_versions
         SET cost_per_kg = $1, change_summary = $2
         WHERE id = $3`,
        [scaled.costPerKg, input.changeSummary?.trim() || activeVer.change_summary, activeVer.id]
      );
    } else if (input.changeSummary !== undefined) {
      await conn.queryRaw('UPDATE public.formulation_versions SET change_summary = $1 WHERE id = $2', [input.changeSummary.trim(), activeVer.id]);
    }
  }

  if (input.steps && activeVer) {
    await conn.queryRaw('DELETE FROM public.formulation_steps WHERE version_id = $1', [activeVer.id]);
    for (let idx = 0; idx < input.steps.length; idx++) {
      const st = input.steps[idx];
      if (!st.title?.trim() && !st.instruction?.trim()) continue;
      await conn.queryRaw(
        `INSERT INTO public.formulation_steps (id, version_id, step_no, title, instruction, stirring_minutes, stirring_rpm, temperature_c, equipment)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          generateUuid(),
          activeVer.id,
          st.stepNo || idx + 1,
          st.title?.trim() || `خطوة ${idx + 1}`,
          st.instruction?.trim() || '',
          Math.max(0, Number(st.stirringMinutes) || 0),
          Math.max(0, Number(st.stirringRpm) || 0),
          Number(st.temperatureC) || 25,
          st.equipment?.trim() || '',
        ]
      );
    }
  }

  await conn.queryRaw(
    `UPDATE public.formulations
     SET code = $1, name_ar = $2, name_en = $3, subcategory = $4, quality_tier = $5,
         status = $6, description = $7, image_url = $8, base_batch_size_kg = $9,
         safety_precautions = $10, equipment_required = $11,
         final_specs = $12, notes = $13, version = version + 1, updated_at = NOW()
     WHERE id = $14`,
    [
      nextCode, nextNameAr, nextNameEn, nextSubcat, nextQuality,
      nextStatus, nextDesc, nextImage, nextBatchKg,
      nextSafety, nextEquip,
      nextSpecs, nextNotes, formulationId,
    ]
  );

  if (input.tierVariants !== undefined) {
    await syncFormulationTierVariants(
      conn,
      formulationId,
      existing.department,
      nextQuality,
      nextBatchKg,
      input.tierVariants,
      ctx.fullName,
      units
    );
  } else if (nextQuality !== normalizeQualityTier(existing.quality_tier)) {
    await ensureTierVariantsTable(conn);
    await conn.queryRaw(
      'DELETE FROM public.formulation_tier_variants WHERE formulation_id = $1 AND quality_tier = $2',
      [formulationId, nextQuality]
    );
  }

  await recordAudit(conn, ctx, {
    action: 'FORMULATION_UPDATED',
    module: 'formulations',
    entityType: 'formulation',
    entityId: formulationId,
    before: { code: existing.code, nameAr: existing.name_ar, qualityTier: existing.quality_tier },
    after: {
      code: nextCode,
      nameAr: nextNameAr,
      qualityTier: nextQuality,
      status: nextStatus,
      updatedIngredients: Boolean(input.ingredients),
      updatedTierVariants: input.tierVariants !== undefined,
      updatedSteps: Boolean(input.steps),
    },
  });

  return getFormulationDetail(ctx, formulationId, undefined, manager, departmentScope);
}

export async function deleteFormulation(
  ctx: AuthContext,
  formulationId: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'formulations', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);

  const fRows = await conn.queryRaw<{ id: string; code: string; name_ar: string; department: string }>(
    'SELECT id, code, name_ar, department FROM public.formulations WHERE id = $1',
    [formulationId]
  );
  const existing = fRows[0];
  if (!existing) throw new DomainError('NOT_FOUND', 'Formulation not found', 404);
  assertSameDepartment(existing.department, departmentScope, 'التركيبة');

  // Safely release reservations & delete any linked MOs referencing this formulation (FK has no CASCADE)
  const linkedMos = await conn.queryRaw<{ id: string }>('SELECT id FROM public.manufacturing_orders WHERE formulation_id = $1', [formulationId]);
  for (const mo of linkedMos) {
    const resRows = await conn.queryRaw<{ batch_id: string; qty_reserved: string }>(
      `SELECT batch_id, qty_reserved::text FROM public.stock_reservations WHERE mo_id = $1 AND status = 'active'`,
      [mo.id]
    );
    for (const r of resRows) {
      await conn.queryRaw(
        'UPDATE public.stock_batches SET qty_reserved = GREATEST(0, qty_reserved - $1), version = version + 1 WHERE id = $2',
        [r.qty_reserved, r.batch_id]
      );
    }
    await conn.queryRaw('UPDATE public.qc_inspections SET mo_id = NULL WHERE mo_id = $1', [mo.id]);
    await conn.queryRaw('UPDATE public.purchase_requests SET source_mo_id = NULL WHERE source_mo_id = $1', [mo.id]);
    await conn.queryRaw('DELETE FROM public.manufacturing_orders WHERE id = $1', [mo.id]);
  }

  await conn.queryRaw('UPDATE public.costing_scenarios SET formulation_id = NULL WHERE formulation_id = $1', [formulationId]);
  await conn.queryRaw('UPDATE public.qc_inspections SET formulation_id = NULL WHERE formulation_id = $1', [formulationId]);
  await conn.queryRaw(`DELETE FROM public.media_assets WHERE entity_type = 'formulation' AND entity_id = $1`, [formulationId]);
  await conn.queryRaw('DELETE FROM public.formulations WHERE id = $1', [formulationId]);

  await recordAudit(conn, ctx, {
    action: 'FORMULATION_DELETED',
    module: 'formulations',
    entityType: 'formulation',
    entityId: formulationId,
    before: { code: existing.code, nameAr: existing.name_ar, removedOrders: linkedMos.length },
  });

  return { deleted: true, id: formulationId, code: existing.code, removedOrders: linkedMos.length };
}

export async function activateFormulationVersion(
  ctx: AuthContext,
  formulationId: string,
  versionNo: number,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'formulations', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const fRows = await conn.queryRaw<{ id: string; code: string; department: string }>(
    'SELECT id, code, department FROM public.formulations WHERE id = $1',
    [formulationId]
  );
  if (!fRows[0]) throw new DomainError('NOT_FOUND', 'Formulation not found', 404);
  assertSameDepartment(fRows[0].department, departmentScope, 'التركيبة');

  const vRows = await conn.queryRaw<{ id: string; version_no: number }>(
    'SELECT id, version_no FROM public.formulation_versions WHERE formulation_id = $1 AND version_no = $2',
    [formulationId, versionNo]
  );
  if (!vRows[0]) throw new DomainError('NOT_FOUND', `Version v${versionNo} not found`, 404);

  await conn.queryRaw(`UPDATE public.formulation_versions SET status = 'archived' WHERE formulation_id = $1 AND status = 'approved'`, [formulationId]);
  await conn.queryRaw(`UPDATE public.formulation_versions SET status = 'approved', approved_by = $1, approved_at = NOW() WHERE id = $2`, [ctx.fullName, vRows[0].id]);
  await conn.queryRaw('UPDATE public.formulations SET current_version = $1, version = version + 1, updated_at = NOW() WHERE id = $2', [versionNo, formulationId]);

  await recordAudit(conn, ctx, {
    action: 'FORMULATION_VERSION_ACTIVATED',
    module: 'formulations',
    entityType: 'formulation',
    entityId: formulationId,
    after: { code: fRows[0].code, activeVersion: versionNo },
  });

  return { id: formulationId, activeVersion: versionNo };
}

export async function deleteFormulationVersion(
  ctx: AuthContext,
  formulationId: string,
  versionId: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'formulations', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);
  const fRows = await conn.queryRaw<{ id: string; code: string; department: string; current_version: number }>(
    'SELECT id, code, department, current_version FROM public.formulations WHERE id = $1',
    [formulationId]
  );
  if (!fRows[0]) throw new DomainError('NOT_FOUND', 'Formulation not found', 404);
  assertSameDepartment(fRows[0].department, departmentScope, 'التركيبة');

  const versions = await conn.queryRaw<{ id: string; version_no: number }>(
    'SELECT id, version_no FROM public.formulation_versions WHERE formulation_id = $1 ORDER BY version_no DESC',
    [formulationId]
  );
  if (versions.length <= 1) {
    throw new DomainError('LAST_VERSION', 'لا يمكن حذف الإصدار الوحيد للتركيبة — يمكنك حذف التركيبة بالكامل بدلاً من ذلك.', 400);
  }
  const target = versions.find((v) => v.id === versionId);
  if (!target) throw new DomainError('NOT_FOUND', 'Version not found', 404);

  const fallback = versions.find((v) => v.id !== versionId)!;
  await conn.queryRaw('UPDATE public.manufacturing_orders SET version_id = $1 WHERE version_id = $2', [fallback.id, target.id]);
  await conn.queryRaw('DELETE FROM public.formulation_versions WHERE id = $1', [target.id]);

  if (Number(fRows[0].current_version) === Number(target.version_no)) {
    await conn.queryRaw(`UPDATE public.formulation_versions SET status = 'approved' WHERE id = $1`, [fallback.id]);
    await conn.queryRaw('UPDATE public.formulations SET current_version = $1, version = version + 1, updated_at = NOW() WHERE id = $2', [fallback.version_no, formulationId]);
  }

  await recordAudit(conn, ctx, {
    action: 'FORMULATION_VERSION_DELETED',
    module: 'formulations',
    entityType: 'formulation_version',
    entityId: versionId,
    before: { code: fRows[0].code, versionNo: target.version_no },
  });

  return { deleted: true, versionId, versionNo: target.version_no };
}

export async function updateCustomCategory(
  ctx: AuthContext,
  id: string,
  input: { nameAr?: string; nameEn?: string; code?: string; colorHex?: string },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'formulations', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; code: string; department: string; name_ar: string; name_en: string; color_hex: string }>(
    'SELECT * FROM public.categories WHERE id = $1',
    [id]
  );
  const existing = rows[0];
  if (!existing) throw new DomainError('NOT_FOUND', 'Category not found', 404);
  assertSameDepartment(existing.department, departmentScope, 'التصنيف');

  const nextCode = input.code?.trim() ? input.code.trim().toLowerCase().replace(/\s+/g, '_') : existing.code;
  const nextAr = input.nameAr?.trim() || existing.name_ar;
  const nextEn = input.nameEn !== undefined ? input.nameEn.trim() : existing.name_en;
  const nextColor = input.colorHex?.trim() || existing.color_hex;

  await conn.queryRaw(
    'UPDATE public.categories SET code = $1, name_ar = $2, name_en = $3, color_hex = $4 WHERE id = $5',
    [nextCode, nextAr, nextEn, nextColor, id]
  );
  if (nextCode !== existing.code) {
    await conn.queryRaw('UPDATE public.formulations SET subcategory = $1 WHERE department = $2 AND subcategory = $3', [nextCode, existing.department, existing.code]);
  }
  await recordAudit(conn, ctx, { action: 'CATEGORY_UPDATED', module: 'formulations', entityType: 'category', entityId: id, after: { code: nextCode, nameAr: nextAr } });
  return { id, code: nextCode, name_ar: nextAr, name_en: nextEn, color_hex: nextColor };
}

export async function deleteCustomCategory(
  ctx: AuthContext,
  id: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'formulations', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);
  const rows = await conn.queryRaw<{ id: string; code: string; name_ar: string; department: string }>(
    'SELECT id, code, name_ar, department FROM public.categories WHERE id = $1',
    [id]
  );
  const existing = rows[0];
  if (!existing) throw new DomainError('NOT_FOUND', 'Category not found', 404);
  assertSameDepartment(existing.department, departmentScope, 'التصنيف');

  await conn.queryRaw('DELETE FROM public.categories WHERE id = $1', [id]);
  await recordAudit(conn, ctx, { action: 'CATEGORY_DELETED', module: 'formulations', entityType: 'category', entityId: id, before: { code: existing.code, nameAr: existing.name_ar } });
  return { deleted: true, id };
}
