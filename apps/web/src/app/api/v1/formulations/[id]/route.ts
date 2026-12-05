import { NextResponse } from 'next/server';
import { compareFormulationVersions, createFormulationVersion, getFormulationDetail } from '@bravo/services';
import { requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req, { params }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const fromV = req.nextUrl.searchParams.get('fromVersion');
  const toV = req.nextUrl.searchParams.get('toVersion');
  if (fromV && toV) {
    return NextResponse.json(await compareFormulationVersions(ctx, id, Number(fromV), Number(toV)));
  }
  const scaleKg = req.nextUrl.searchParams.get('scaleKg');
  return NextResponse.json(await getFormulationDetail(ctx, id, scaleKg ? Number(scaleKg) : undefined));
});

export const POST = withApi(async (req, { params }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const body = await req.json();
  return NextResponse.json(await createFormulationVersion(ctx, id, body), { status: 201 });
});
