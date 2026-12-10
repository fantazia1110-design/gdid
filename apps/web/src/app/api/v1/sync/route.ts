import { NextResponse } from 'next/server';
import { getSyncStatusAndConflicts, pullSyncDelta, pushSyncOperations, resolveSyncConflict } from '@bravo/services';
import { requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  if (req.nextUrl.searchParams.get('mode') === 'pull') {
    return NextResponse.json(await pullSyncDelta(ctx, req.nextUrl.searchParams.get('since')));
  }
  return NextResponse.json(await getSyncStatusAndConflicts(ctx));
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  if (body?.action === 'resolve_conflict') {
    return NextResponse.json(await resolveSyncConflict(ctx, String(body.conflictId), body));
  }
  return NextResponse.json(await pushSyncOperations(ctx, body));
});
