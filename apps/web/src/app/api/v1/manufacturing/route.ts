import { NextResponse } from 'next/server';
import { createManufacturingOrder, listManufacturingOrders } from '@bravo/services';
import { extractDepartmentScope, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const department = extractDepartmentScope(req);
  return NextResponse.json({ orders: await listManufacturingOrders(ctx, undefined, department) });
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  const scope = extractDepartmentScope(req);
  return NextResponse.json(await createManufacturingOrder(ctx, body, undefined, scope), { status: 201 });
});
