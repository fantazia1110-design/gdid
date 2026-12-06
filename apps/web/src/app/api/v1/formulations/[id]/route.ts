import { NextResponse } from 'next/server';
import { compareFormulationVersions, createFormulationVersion, getFormulationDetail } from '@bravo/services';
import { extractDepartmentScope, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req, { params }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const scope = extractDepartmentScope(req);
  const fromV = req.nextUrl.searchParams.get('fromVersion');
  const toV = req.nextUrl.searchParams.get('toVersion');
  if (fromV && toV) {
    return NextResponse.json(await compareFormulationVersions(ctx, id, Number(fromV), Number(toV), undefined, scope));
  }
  const scaleKg = req.nextUrl.searchParams.get('scaleKg');
  return NextResponse.json(await getFormulationDetail(ctx, id, scaleKg ? Number(scaleKg) : undefined, undefined, scope));
});

export const POST = withApi(async (req, { params }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const scope = extractDepartmentScope(req);
  const body = await req.json();
  return NextResponse.json(await createFormulationVersion(ctx, id, body, undefined, scope), { status: 201 });
});
