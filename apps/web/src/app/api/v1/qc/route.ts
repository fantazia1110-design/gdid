import { NextResponse } from 'next/server';
import { createQcInspection, decideQcInspection, listQcInspections } from '@bravo/services';
import { requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  return NextResponse.json({ inspections: await listQcInspections(ctx) });
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  if (body?.action === 'decide' && body?.id) {
    return NextResponse.json(await decideQcInspection(ctx, String(body.id), body));
  }
  return NextResponse.json(await createQcInspection(ctx, body), { status: 201 });
});
