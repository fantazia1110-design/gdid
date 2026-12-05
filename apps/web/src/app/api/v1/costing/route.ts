import { NextResponse } from 'next/server';
import { deleteCostingScenario, listCostingScenarios, runCostingCalculation } from '@bravo/services';
import { requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  return NextResponse.json({ scenarios: await listCostingScenarios(ctx) });
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  if (body?.action === 'delete' && body?.id) {
    return NextResponse.json(await deleteCostingScenario(ctx, String(body.id)));
  }
  return NextResponse.json(await runCostingCalculation(ctx, body));
});
