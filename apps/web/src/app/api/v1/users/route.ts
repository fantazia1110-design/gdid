import { NextResponse } from 'next/server';
import { createCustomRole, createTenantUserWithSeatCheck, listTenantUsers, toggleTenantUserSeat } from '@bravo/services';
import { requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  return NextResponse.json(await listTenantUsers(ctx));
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  if (body?.action === 'toggle_seat') {
    return NextResponse.json(await toggleTenantUserSeat(ctx, String(body.userId), Boolean(body.activate)));
  }
  if (body?.action === 'create_role') {
    return NextResponse.json(await createCustomRole(ctx, body), { status: 201 });
  }
  return NextResponse.json(await createTenantUserWithSeatCheck(ctx, body), { status: 201 });
});
