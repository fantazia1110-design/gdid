import {
  FORMULATION_QUALITY_TIERS,
  INDUSTRIAL_DEPARTMENTS,
  createFormulationSchema,
  diffFormulationVersions,
  generateUuid,
  normalizeQualityTier,
  roundQty,
  scaleFormulation,
  toDec,
  updateFormulationQualitySchema,
  validatePercentagesSum,
} from '@bravo/core';
import { getDbManager, type MultiTenantDbManager } from '@bravo/db';
import { assertSameDepartment, DomainError, normalizeDepartment, openVerifiedTenant, recordAudit, requirePerm, type AuthContext } from './context';

export async function listFormulations(
  ctx: AuthContext,
  filters?: { department?: string; qualityTier?: string; search?: string },
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'formulations', 'view');
  const conn = await openVerifiedTenant(ctx, manager);

  const dep = filters?.department && filters.department !== 'all' ? filters.department : null;
  const categories = await conn.queryRaw(
    `SELECT * FROM public.categories ${dep ? 'WHERE department = $1' : ''} ORDER BY department, is_custom, code`,
    dep ? [dep] : []
  );
  const rows = await conn.queryRaw<{
    id: string; code: string; name_ar: string; name_en: string; department: string;
    subcategory: string; quality_tier: string; description: string; image_url: string; base_batch_size_kg: string;
    density_g_ml: string | null; current_version: number; status: string;
    safety_precautions: string; equipment_required: string; final_specs: string;
    notes: string; finished_item_id: string | null; updated_at: string;
    cost_per_kg: string; cost_per_liter: string | null; version_id: string; ingredient_count: string;
  }>(`
    SELECT f.*,
      COALESCE(f.quality_tier, 'medium') AS quality_tier,
      fv.id AS version_id,
      COALESCE(fv.cost_per_kg, 0)::text AS cost_per_kg,
      fv.cost_per_liter::text AS cost_per_liter,
      (SELECT COUNT(*)::text FROM public.formulation_ingredients fi WHERE fi.version_id = fv.id) AS ingredient_count
    FROM public.formulations f
    LEFT JOIN public.formulation_versions fv
      ON fv.formulation_id = f.id AND fv.version_no = f.current_version
    ORDER BY f.department ASC, f.code ASC
  `);

  const deptScoped = rows
    .filter((r) => !(filters?.department && filters.department !== 'all' && r.department !== filters.department))
    .map((r) => ({ ...r, quality_tier: normalizeQualityTier(r.quality_tier) }));

  const tierCounts = {
    all: deptScoped.length,
    vip: deptScoped.filter((r) => r.quality_tier === 'vip').length,
    medium: deptScoped.filter((r) => r.quality_tier === 'medium').length,
    economy: deptScoped.filter((r) => r.quality_tier === 'economy').length,
  };

  const tierFilter =
    filters?.qualityTier && filters.qualityTier !== 'all' ? normalizeQualityTier(filters.qualityTier) : null;
  const q = filters?.search?.trim().toLowerCase() ?? '';
  const filtered = deptScoped.filter((r) => {
    if (tierFilter && r.quality_tier !== tierFilter) return false;
    if (q) {
      const tMeta = FORMULATION_QUALITY_TIERS[r.quality_tier];
      const hay = `${r.code} ${r.name_ar} ${r.name_en} ${r.subcategory} ${r.quality_tier} ${tMeta.labelAr} ${tMeta.labelEn} ${tMeta.labelFr}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return {
    departments: INDUSTRIAL_DEPARTMENTS,
    qualityTiers: FORMULATION_QUALITY_TIERS,
    tierCounts,
    categories,
    formulations: filtered,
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

  const versions = await conn.queryRaw<{
    id: string; version_no: number; change_summary: string; status: string;
    total_pct: string; cost_per_kg: string; cost_per_liter: string | null; approved_by: string | null; approved_at: string | null; created_at: string;
  }>('SELECT * FROM public.formulation_versions WHERE formulation_id = $1 ORDER BY version_no DESC', [formulationId]);

  const activeVersion = versions.find((v) => v.version_no === Number(formula.current_version)) ?? versions[0];
  const ingredients = activeVersion
    ? await conn.queryRaw<{
        id: string; item_id: string; addition_order: number; phase: string; percentage: string;
        qty_grams: string; density_g_ml: string | null; unit_cost_snapshot: string; notes: string;
        item_code: string; item_name_ar: string; item_name_en: string; live_avg_cost: string; live_density: string | null; uom_code: string;
      }>(
        `SELECT fi.*, i.code AS item_code, i.name_ar AS item_name_ar, i.name_en AS item_name_en,
                i.avg_cost::text AS live_avg_cost, i.density_g_ml::text AS live_density, i.uom_code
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
      unitCostPerKg: i.live_avg_cost,
      densityGPerMl: i.live_density ?? i.density_g_ml,
      notes: i.notes,
    })),
    scaleKg,
    formula.density_g_ml ? String(formula.density_g_ml) : null
  );

  const media = await conn.queryRaw(
    `SELECT * FROM public.media_assets WHERE entity_type = 'formulation' AND entity_id = $1 ORDER BY is_primary DESC, created_at DESC`,
    [formulationId]
  );

  return {
    formula: { ...formula, quality_tier: normalizeQualityTier(String(formula.quality_tier ?? 'medium')) },
    versions,
    activeVersion,
    ingredients,
    steps,
    scaled,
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

  // Pull live cost & density for every ingredient from tenant inventory (strictly same department!)
  const enriched = [];
  for (const ing of input.ingredients) {
    const itRows = await conn.queryRaw<{ id: string; code: string; name_ar: string; department: string; avg_cost: string; density_g_ml: string | null }>(
      'SELECT id, code, name_ar, department, avg_cost::text, density_g_ml::text FROM public.items WHERE id = $1',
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
      unitCostPerKg: it.avg_cost,
      densityGPerMl: it.density_g_ml,
      notes: ing.notes,
    });
  }

  const densityStr =
    input.densityGPerMl !== undefined && input.densityGPerMl !== null && String(input.densityGPerMl).trim() !== ''
      ? toDec(input.densityGPerMl).toFixed(6)
      : null;

  const scaled = scaleFormulation(enriched, input.baseBatchSizeKg, densityStr);
  const deptImg = INDUSTRIAL_DEPARTMENTS[input.department].heroImage;

  const fId = generateUuid();
  const vId = generateUuid();
  await conn.queryRaw(
    `INSERT INTO public.formulations (id, code, name_ar, name_en, department, subcategory, quality_tier, description, image_url, base_batch_size_kg, density_g_ml, current_version, status, safety_precautions, equipment_required, final_specs, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,1,'approved',$12,$13,$14,$15)`,
    [
      fId, code, input.nameAr, input.nameEn, input.department, input.subcategory,
      normalizeQualityTier(input.qualityTier),
      input.description, input.imageUrl || deptImg, roundQty(input.baseBatchSizeKg, 4),
      scaled.formulaDensityGPerMl, input.safetyPrecautions, input.equipmentRequired,
      input.finalSpecs, input.notes,
    ]
  );

  await conn.queryRaw(
    `INSERT INTO public.formulation_versions (id, formulation_id, version_no, change_summary, status, total_pct, cost_per_kg, cost_per_liter, approved_by, approved_at)
     VALUES ($1,$2,1,$3,'approved',$4,$5,$6,$7,NOW())`,
    [vId, fId, input.changeSummary || 'الإصدار الأول المعتمد', scaled.totalPercentage, scaled.costPerKg, scaled.costPerLiter, ctx.fullName]
  );

  for (const ing of scaled.ingredients) {
    await conn.queryRaw(
      `INSERT INTO public.formulation_ingredients (id, version_id, item_id, addition_order, phase, percentage, qty_grams, density_g_ml, unit_cost_snapshot, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [generateUuid(), vId, ing.itemId, ing.additionOrder, ing.phase, ing.percentage, ing.qtyGrams, ing.densityGPerMl, ing.unitCostPerKg, ing.notes ?? '']
    );
  }

  for (const st of input.steps) {
    await conn.queryRaw(
      `INSERT INTO public.formulation_steps (id, version_id, step_no, title, instruction, stirring_minutes, stirring_rpm, temperature_c, equipment)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [generateUuid(), vId, st.stepNo, st.title, st.instruction, st.stirringMinutes, st.stirringRpm, st.temperatureC, st.equipment]
    );
  }

  await recordAudit(conn, ctx, { action: 'FORMULATION_CREATED', module: 'formulations', entityType: 'formulation', entityId: fId, after: { code, qualityTier: input.qualityTier, costPerKg: scaled.costPerKg } });
  return { id: fId, versionId: vId, code, qualityTier: normalizeQualityTier(input.qualityTier), scaled };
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

  const fRows = await conn.queryRaw<{ id: string; code: string; department: string; base_batch_size_kg: string; density_g_ml: string | null; current_version: number }>(
    'SELECT id, code, department, base_batch_size_kg::text, density_g_ml::text, current_version FROM public.formulations WHERE id = $1',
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
    const itRows = await conn.queryRaw<{ id: string; code: string; name_ar: string; department: string; avg_cost: string; density_g_ml: string | null }>(
      'SELECT id, code, name_ar, department, avg_cost::text, density_g_ml::text FROM public.items WHERE id = $1',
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
      unitCostPerKg: itRows[0].avg_cost,
      densityGPerMl: itRows[0].density_g_ml,
      notes: ing.notes,
    });
  }

  const scaled = scaleFormulation(enriched, formula.base_batch_size_kg, formula.density_g_ml);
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
    `INSERT INTO public.formulation_versions (id, formulation_id, version_no, change_summary, status, total_pct, cost_per_kg, cost_per_liter, approved_by, approved_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [vId, formulationId, nextVer, input.changeSummary, approve ? 'approved' : 'draft', scaled.totalPercentage, scaled.costPerKg, scaled.costPerLiter, approve ? ctx.fullName : null, approve ? new Date().toISOString() : null]
  );

  for (const ing of scaled.ingredients) {
    await conn.queryRaw(
      `INSERT INTO public.formulation_ingredients (id, version_id, item_id, addition_order, phase, percentage, qty_grams, density_g_ml, unit_cost_snapshot, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [generateUuid(), vId, ing.itemId, ing.additionOrder, ing.phase, ing.percentage, ing.qtyGrams, ing.densityGPerMl, ing.unitCostPerKg, ing.notes ?? '']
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
      item_id: string; item_name_ar: string; addition_order: number; percentage: string; unit_cost_snapshot: string; density_g_ml: string | null;
    }>(
      `SELECT fi.item_id, i.name_ar AS item_name_ar, fi.addition_order, fi.percentage::text, fi.unit_cost_snapshot::text, fi.density_g_ml::text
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
    a.map((x) => ({ itemId: x.item_id, itemName: x.item_name_ar, additionOrder: x.addition_order, percentage: x.percentage, unitCostPerKg: x.unit_cost_snapshot, densityGPerMl: x.density_g_ml })),
    toVersion,
    b.map((x) => ({ itemId: x.item_id, itemName: x.item_name_ar, additionOrder: x.addition_order, percentage: x.percentage, unitCostPerKg: x.unit_cost_snapshot, densityGPerMl: x.density_g_ml }))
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
