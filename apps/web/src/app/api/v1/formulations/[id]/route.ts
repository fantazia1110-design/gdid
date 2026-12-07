import { NextResponse } from 'next/server';
import {
  activateFormulationVersion,
  compareFormulationVersions,
  createFormulationVersion,
  deleteFormulation,
  deleteFormulationVersion,
  getFormulationDetail,
  updateFormulation,
  updateFormulationQualityTier,
} from '@bravo/services';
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
  if (body?.action === 'update_quality_tier') {
    return NextResponse.json(await updateFormulationQualityTier(ctx, id, body, undefined, scope));
  }
  if (body?.action === 'activate_version' && body?.versionNo) {
    return NextResponse.json(await activateFormulationVersion(ctx, id, Number(body.versionNo), undefined, scope));
  }
  return NextResponse.json(await createFormulationVersion(ctx, id, body, undefined, scope), { status: 201 });
});

export const PATCH = withApi(async (req, { params }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const scope = extractDepartmentScope(req);
  const body = await req.json();
  if (body?.action === 'activate_version' && body?.versionNo) {
    return NextResponse.json(await activateFormulationVersion(ctx, id, Number(body.versionNo), undefined, scope));
  }
  // Preserve backward compatibility when caller sends ONLY { qualityTier }
  const keys = Object.keys(body || {}).filter((k) => k !== 'action');
  if (keys.length === 1 && keys[0] === 'qualityTier') {
    return NextResponse.json(await updateFormulationQualityTier(ctx, id, body, undefined, scope));
  }
  return NextResponse.json(await updateFormulation(ctx, id, body, undefined, scope));
});

export const DELETE = withApi(async (req, { params }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const scope = extractDepartmentScope(req);
  const versionId = req.nextUrl.searchParams.get('versionId');
  if (versionId) {
    return NextResponse.json(await deleteFormulationVersion(ctx, id, versionId, undefined, scope));
  }
  return NextResponse.json(await deleteFormulation(ctx, id, undefined, scope));
});
