import { NextResponse } from 'next/server';
import { createManufacturingOrder, listManufacturingOrders } from '@bravo/services';
import { requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  return NextResponse.json({ orders: await listManufacturingOrders(ctx) });
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  return NextResponse.json(await createManufacturingOrder(ctx, body), { status: 201 });
});
