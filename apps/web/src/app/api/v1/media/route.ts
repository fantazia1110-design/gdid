import { NextResponse } from 'next/server';
import { listAuditLogs, listMediaAssets, uploadMediaAsset } from '@bravo/services';
import { requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  if (req.nextUrl.searchParams.get('kind') === 'audit') {
    return NextResponse.json({ logs: await listAuditLogs(ctx, 120) });
  }
  const entityType = req.nextUrl.searchParams.get('entityType') ?? undefined;
  const entityId = req.nextUrl.searchParams.get('entityId') ?? undefined;
  return NextResponse.json({ assets: await listMediaAssets(ctx, entityType, entityId) });
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  return NextResponse.json(await uploadMediaAsset(ctx, body), { status: 201 });
});
