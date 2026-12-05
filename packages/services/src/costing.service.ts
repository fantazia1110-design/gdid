import { calculateCosting, generateUuid, type CostingEngineInput } from '@bravo/core';
import { getDbManager, type MultiTenantDbManager } from '@bravo/db';
import { openVerifiedTenant, recordAudit, requirePerm, type AuthContext } from './context';

export async function runCostingCalculation(
  ctx: AuthContext,
  input: CostingEngineInput & { pullLiveInventoryPrices?: boolean; saveScenario?: boolean; formulationId?: string | null },
  manager: MultiTenantDbManager = getDbManager()
) {
  requirePerm(ctx, 'costing', 'view');
  const conn = await openVerifiedTenant(ctx, manager);

  let ingredients = input.ingredients;
  if (input.pullLiveInventoryPrices) {
    ingredients = await Promise.all(
      input.ingredients.map(async (ing) => {
        if (!ing.itemId) return ing;
        const rows = await conn.queryRaw<{ avg_cost: string; name_ar: string }>(
          'SELECT avg_cost::text, name_ar FROM public.items WHERE id = $1',
          [ing.itemId]
        );
        if (!rows[0]) return ing;
        return { ...ing, name: ing.name || rows[0].name_ar, pricePerKg: rows[0].avg_cost };
      })
    );
  }

  const normalizedInput: CostingEngineInput = { ...input, ingredients };
  const result = calculateCosting(normalizedInput);

  let scenarioId: string | null = null;
  if (input.saveScenario) {
    requirePerm(ctx, 'costing', 'create');
    scenarioId = generateUuid();
    const name = input.scenarioName?.trim() || `سيناريو تكلفة ${new Date().toLocaleDateString('ar-EG')}`;
    await conn.queryRaw(
      `INSERT INTO public.costing_scenarios (id, name, formulation_id, input_json, result_json, created_by)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [scenarioId, name, input.formulationId ?? null, JSON.stringify(normalizedInput), JSON.stringify(result), ctx.fullName]
    );
    await recordAudit(conn, ctx, { action: 'COSTING_SCENARIO_SAVED', module: 'costing', entityType: 'costing_scenario', entityId: scenarioId, after: { name, unitCost: result.unitCost } });
  }

  return { scenarioId, input: normalizedInput, result };
}

export async function listCostingScenarios(
  ctx: AuthContext,
  manager: MultiTenantDbManager = getDbManager(),
  department?: string
) {
  requirePerm(ctx, 'costing', 'view');
  const conn = await openVerifiedTenant(ctx, manager);
  const dep = department && department !== 'all' ? department : null;
  const rows = await conn.queryRaw<{
    id: string; name: string; formulation_id: string | null; input_json: string; result_json: string;
    created_by: string; created_at: string; formula_department: string | null;
  }>(`
    SELECT cs.*, f.department AS formula_department
    FROM public.costing_scenarios cs
    LEFT JOIN public.formulations f ON f.id = cs.formulation_id
    ORDER BY cs.created_at DESC LIMIT 50
  `);

  return rows
    .map((r) => {
      const input = JSON.parse(r.input_json);
      return {
        id: r.id,
        name: r.name,
        formulationId: r.formulation_id,
        department: r.formula_department || input?.department || null,
        input,
        result: JSON.parse(r.result_json),
        createdBy: r.created_by,
        createdAt: r.created_at,
      };
    })
    .filter((r) => (!dep ? true : r.department === dep));
}

export async function deleteCostingScenario(ctx: AuthContext, id: string, manager: MultiTenantDbManager = getDbManager()) {
  requirePerm(ctx, 'costing', 'delete');
  const conn = await openVerifiedTenant(ctx, manager);
  await conn.queryRaw('DELETE FROM public.costing_scenarios WHERE id = $1', [id]);
  return { deleted: true, id };
}
