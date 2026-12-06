import { NextResponse } from 'next/server';
import { createQcInspection, decideQcInspection, listQcInspections } from '@bravo/services';
import { extractDepartmentScope, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const department = extractDepartmentScope(req);
  return NextResponse.json({ inspections: await listQcInspections(ctx, undefined, department) });
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const scope = extractDepartmentScope(req);
  const body = await req.json();
  if (body?.action === 'decide' && body?.id) {
    return NextResponse.json(await decideQcInspection(ctx, String(body.id), body, undefined, scope));
  }
  return NextResponse.json(await createQcInspection(ctx, body, undefined, scope), { status: 201 });
});
