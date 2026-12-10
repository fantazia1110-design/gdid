import { calculateCosting, generateUuid, type CostingEngineInput } from '@bravo/core';
import { getDbManager, type MultiTenantDbManager } from '@bravo/db';
import { assertSameDepartment, DomainError, normalizeDepartment, openVerifiedTenant, recordAudit, requirePerm, type AuthContext } from './context';
import { buildPaginationMeta, normalizePagination, toSafeLikePattern, type PaginationInput } from './pagination';

export async function runCostingCalculation(
  ctx: AuthContext,
  input: CostingEngineInput & { pullLiveInventoryPrices?: boolean; saveScenario?: boolean; formulationId?: string | null; department?: string },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'costing', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  const dep = normalizeDepartment(departmentScope) ?? normalizeDepartment(input.department);

  if (input.formulationId) {
    const fRows = await conn.queryRaw<{ department: string }>('SELECT department FROM public.formulations WHERE id = $1', [input.formulationId]);
    if (!fRows[0]) throw new DomainError('NOT_FOUND', 'Formulation not found', 404);
    if (dep) assertSameDepartment(fRows[0].department, dep, 'التركيبة');
  }

  let ingredients = input.ingredients;
  if (input.pullLiveInventoryPrices) {
    ingredients = await Promise.all(
      input.ingredients.map(async (ing) => {
        if (!ing.itemId) return ing;
        const rows = await conn.queryRaw<{ avg_cost: string; name_ar: string; department: string }>(
          'SELECT avg_cost::text, name_ar, department FROM public.items WHERE id = $1',
          [ing.itemId]
        );
        if (!rows[0]) return ing;
        if (dep) assertSameDepartment(rows[0].department, dep, 'المكون الخام');
        return { ...ing, name: ing.name || rows[0].name_ar, pricePerKg: rows[0].avg_cost };
      })
    );
  }

  const normalizedInput: CostingEngineInput & { department?: string } = { ...input, ingredients, ...(dep ? { department: dep } : {}) };
  const result = calculateCosting(normalizedInput);

  let scenarioId: string | null = null;
  if (input.saveScenario) {
    requirePerm(ctx, 'costing', 'create');
    scenarioId = generateUuid();
    const saveDept = dep ?? 'detergents';
    const name = input.scenarioName?.trim() || `سيناريو تكلفة ${new Date().toLocaleDateString('ar-EG')}`;
    await conn.queryRaw(
      `INSERT INTO public.costing_scenarios (id, name, department, formulation_id, input_json, result_json, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [scenarioId, name, saveDept, input.formulationId ?? null, JSON.stringify(normalizedInput), JSON.stringify(result), ctx.fullName]
    );
    await recordAudit(conn, ctx, { action: 'COSTING_SCENARIO_SAVED', module: 'costing', entityType: 'costing_scenario', entityId: scenarioId, after: { name, department: saveDept, unitCost: result.unitCost } });
  }

  return { scenarioId, input: normalizedInput, result };
}

export async function listCostingScenariosPaged(
  ctx: AuthContext,
  options?: { department?: string } & PaginationInput,
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'costing', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  const dep = normalizeDepartment(options?.department);
  const pg = normalizePagination(options, { limit: 50, maxLimit: 500 });

  const clauses: string[] = [];
  const params: unknown[] = [];
  if (dep) {
    params.push(dep);
    clauses.push(`COALESCE(f.department, cs.department) = $${params.length}`);
  }
  if (pg.search) {
    params.push(toSafeLikePattern(pg.search));
    clauses.push(`cs.name ILIKE $${params.length} ESCAPE '\\'`);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';

  const [countRows, rows] = await Promise.all([
    conn.queryRaw<{ c: string }>(
      `SELECT COUNT(*)::text AS c
       FROM public.costing_scenarios cs
       LEFT JOIN public.formulations f ON f.id = cs.formulation_id
       ${where}`,
      params
    ),
    conn.queryRaw<{
      id: string; name: string; department: string; formulation_id: string | null; input_json: string; result_json: string;
      created_by: string; created_at: string; formula_department: string | null;
    }>(
      `SELECT cs.*, f.department AS formula_department
       FROM public.costing_scenarios cs
       LEFT JOIN public.formulations f ON f.id = cs.formulation_id
       ${where}
       ORDER BY cs.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pg.limit, pg.offset]
    ),
  ]);

  const scenarios = rows.map((r) => {
    const input = JSON.parse(r.input_json);
    return {
      id: r.id,
      name: r.name,
      formulationId: r.formulation_id,
      department: r.formula_department || r.department || input?.department || null,
      input,
      result: JSON.parse(r.result_json),
      createdBy: r.created_by,
      createdAt: r.created_at,
    };
  });

  return {
    scenarios,
    pagination: buildPaginationMeta(Number(countRows[0]?.c ?? 0), pg.page, pg.limit),
  };
}

export async function listCostingScenarios(
  ctx: AuthContext,
  manager: MultiTenantDbManager = getDbManager(),
  department?: string
) {
  const res = await listCostingScenariosPaged(ctx, { department, page: 1, limit: 200 }, manager);
  return res.scenarios;
}

export async function deleteCostingScenario(
  ctx: AuthContext,
  id: string,
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'costing', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);
  const dep = normalizeDepartment(departmentScope);
  if (dep) {
    const rows = await conn.queryRaw<{ department: string; formula_department: string | null }>(
      `SELECT cs.department, f.department AS formula_department
       FROM public.costing_scenarios cs
       LEFT JOIN public.formulations f ON f.id = cs.formulation_id
       WHERE cs.id = $1`,
      [id]
    );
    if (!rows[0]) throw new DomainError('NOT_FOUND', 'Costing scenario not found', 404);
    assertSameDepartment(rows[0].formula_department || rows[0].department, dep, 'سيناريو التكلفة');
  }
  await conn.queryRaw('DELETE FROM public.costing_scenarios WHERE id = $1', [id]);
  return { deleted: true, id };
}

export async function updateCostingScenario(
  ctx: AuthContext,
  id: string,
  input: {
    name?: string;
    targetMarginPct?: string | number;
    sellingPrice?: string | number;
    notes?: string;
    recalcInput?: CostingEngineInput;
  },
  manager: MultiTenantDbManager = getDbManager(),
  departmentScope?: string
) {
  requirePerm(ctx, 'costing', 'edit');
  const conn = await openVerifiedTenant(ctx, manager);
  const dep = normalizeDepartment(departmentScope);
  const rows = await conn.queryRaw<{
    id: string; name: string; department: string; formula_department: string | null; input_json: string; result_json: string;
  }>(
    `SELECT cs.*, f.department AS formula_department
     FROM public.costing_scenarios cs
     LEFT JOIN public.formulations f ON f.id = cs.formulation_id
     WHERE cs.id = $1`,
    [id]
  );
  const ex = rows[0];
  if (!ex) throw new DomainError('NOT_FOUND', 'Costing scenario not found', 404);
  if (dep) assertSameDepartment(ex.formula_department || ex.department, dep, 'سيناريو التكلفة');

  let nextInput: Record<string, unknown> = {};
  let nextResult: Record<string, unknown> = {};
  try { nextInput = JSON.parse(ex.input_json || '{}'); } catch { nextInput = {}; }
  try { nextResult = JSON.parse(ex.result_json || '{}'); } catch { nextResult = {}; }

  const nextName = input.name?.trim() || ex.name;
  if (input.notes !== undefined) nextInput.notes = input.notes;
  if (input.targetMarginPct !== undefined && String(input.targetMarginPct).trim() !== '') {
    nextInput.desiredMarginPct = Number(input.targetMarginPct);
  }
  if (input.sellingPrice !== undefined && String(input.sellingPrice).trim() !== '') {
    nextInput.sellingPricePerUnit = Number(input.sellingPrice);
  }
  if (input.recalcInput) {
    nextInput = { ...input.recalcInput, scenarioName: nextName };
    nextResult = calculateCosting(input.recalcInput) as unknown as Record<string, unknown>;
  } else if (input.targetMarginPct !== undefined || input.sellingPrice !== undefined) {
    try {
      if (nextInput.orderWeightKg && nextInput.unitWeightGrams) {
        nextResult = calculateCosting(nextInput as unknown as CostingEngineInput) as unknown as Record<string, unknown>;
      }
    } catch {
      // Keep saved result intact if partial payload
    }
  }

  await conn.queryRaw(
    'UPDATE public.costing_scenarios SET name = $1, input_json = $2, result_json = $3 WHERE id = $4',
    [nextName, JSON.stringify(nextInput), JSON.stringify(nextResult), id]
  );
  await recordAudit(conn, ctx, { action: 'COSTING_SCENARIO_UPDATED', module: 'costing', entityType: 'costing_scenario', entityId: id, after: { name: nextName } });
  return { id, name: nextName, input: nextInput, result: nextResult };
}
