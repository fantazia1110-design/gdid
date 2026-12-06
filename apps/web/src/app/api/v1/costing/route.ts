import { NextResponse } from 'next/server';
import { deleteCostingScenario, listCostingScenarios, runCostingCalculation } from '@bravo/services';
import { extractDepartmentScope, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const department = extractDepartmentScope(req);
  return NextResponse.json({ scenarios: await listCostingScenarios(ctx, undefined, department) });
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const scope = extractDepartmentScope(req);
  const body = await req.json();
  if (body?.action === 'delete' && body?.id) {
    return NextResponse.json(await deleteCostingScenario(ctx, String(body.id), undefined, scope));
  }
  if (scope) body.department = scope;
  return NextResponse.json(await runCostingCalculation(ctx, body, undefined, scope));
});
