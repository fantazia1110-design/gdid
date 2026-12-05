import { NextResponse } from 'next/server';
import { createSignedRelease, executeReleaseAction, getUpdateCenterOverview } from '@bravo/services';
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
