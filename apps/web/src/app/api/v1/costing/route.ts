import { NextResponse } from 'next/server';
import {
  deleteCostingScenario,
  listCostingScenariosPaged,
  runCostingCalculation,
  updateCostingScenario,
} from '@bravo/services';
import { extractDepartmentScope, extractPaginationParams, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const department = extractDepartmentScope(req);
  const pg = extractPaginationParams(req);
  return NextResponse.json(await listCostingScenariosPaged(ctx, { department, ...pg }));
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

export const PATCH = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const scope = extractDepartmentScope(req);
  const body = await req.json();
  const id = String(body?.id ?? '');
  if (!id) return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Missing id' } }, { status: 400 });
  return NextResponse.json(await updateCostingScenario(ctx, id, body, undefined, scope));
});

export const DELETE = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const scope = extractDepartmentScope(req);
  const id = req.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Missing id' } }, { status: 400 });
  return NextResponse.json(await deleteCostingScenario(ctx, id, undefined, scope));
});
