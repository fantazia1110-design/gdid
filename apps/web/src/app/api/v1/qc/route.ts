import { NextResponse } from 'next/server';
import {
  createQcInspection,
  decideQcInspection,
  deleteQcInspection,
  listQcInspectionsPaged,
  updateQcInspection,
} from '@bravo/services';
import { extractDepartmentScope, extractPaginationParams, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const department = extractDepartmentScope(req);
  const pg = extractPaginationParams(req);
  return NextResponse.json(await listQcInspectionsPaged(ctx, { department, ...pg }));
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

export const PATCH = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const scope = extractDepartmentScope(req);
  const body = await req.json();
  const id = String(body?.id ?? '');
  if (!id) return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Missing id' } }, { status: 400 });
  return NextResponse.json(await updateQcInspection(ctx, id, body, undefined, scope));
});

export const DELETE = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const scope = extractDepartmentScope(req);
  const id = req.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Missing id' } }, { status: 400 });
  return NextResponse.json(await deleteQcInspection(ctx, id, undefined, scope));
});
