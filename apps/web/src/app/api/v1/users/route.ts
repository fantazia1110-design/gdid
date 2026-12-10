import { NextResponse } from 'next/server';
import {
  createCustomRole,
  createTenantUserWithSeatCheck,
  deleteCustomRole,
  deleteTenantUser,
  listTenantUsers,
  toggleTenantUserSeat,
  updateCustomRole,
  updateTenantUser,
} from '@bravo/services';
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

export const PATCH = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  const id = String(body?.id ?? '');
  if (!id) return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Missing id' } }, { status: 400 });
  if (body?.entity === 'role') return NextResponse.json(await updateCustomRole(ctx, id, body));
  return NextResponse.json(await updateTenantUser(ctx, id, body));
});

export const DELETE = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const sp = req.nextUrl.searchParams;
  const id = sp.get('id');
  const entity = sp.get('entity') ?? 'user';
  if (!id) return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Missing id' } }, { status: 400 });
  if (entity === 'role') return NextResponse.json(await deleteCustomRole(ctx, id));
  return NextResponse.json(await deleteTenantUser(ctx, id));
});
