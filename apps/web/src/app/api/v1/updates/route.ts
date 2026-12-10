import { NextResponse } from 'next/server';
import {
  createSignedRelease,
  deleteRelease,
  executeReleaseAction,
  getUpdateCenterOverview,
  updateRelease,
} from '@bravo/services';
import { requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  return NextResponse.json(await getUpdateCenterOverview(ctx));
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  if (body?.action === 'create_release') {
    return NextResponse.json(await createSignedRelease(ctx, body), { status: 201 });
  }
  return NextResponse.json(await executeReleaseAction(ctx, body));
});

export const PATCH = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  const id = String(body?.id ?? '');
  if (!id) return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Missing id' } }, { status: 400 });
  return NextResponse.json(await updateRelease(ctx, id, body));
});

export const DELETE = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const id = req.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Missing id' } }, { status: 400 });
  return NextResponse.json(await deleteRelease(ctx, id));
});
