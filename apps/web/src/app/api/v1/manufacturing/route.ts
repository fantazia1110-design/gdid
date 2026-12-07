import { NextResponse } from 'next/server';
import { createManufacturingOrder, listManufacturingOrdersPaged } from '@bravo/services';
import { extractDepartmentScope, extractPaginationParams, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const department = extractDepartmentScope(req);
  const pg = extractPaginationParams(req);
  return NextResponse.json(await listManufacturingOrdersPaged(ctx, { department, ...pg }));
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  const scope = extractDepartmentScope(req);
  return NextResponse.json(await createManufacturingOrder(ctx, body, undefined, scope), { status: 201 });
});
