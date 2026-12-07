import { NextResponse } from 'next/server';
import {
  approveAndReserveMo,
  cancelManufacturingOrder,
  completeManufacturingOrder,
  convertShortagesToPurchaseRequest,
  createReworkOrder,
  deleteManufacturingOrder,
  getManufacturingOrderDetail,
  issueMaterialsAndStartMo,
  updateManufacturingOrder,
  updateMoStage,
} from '@bravo/services';
import { extractDepartmentScope, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req, { params }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const scope = extractDepartmentScope(req);
  return NextResponse.json(await getManufacturingOrderDetail(ctx, id, undefined, scope));
});

export const POST = withApi(async (req, { params }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const scope = extractDepartmentScope(req);
  const body = await req.json();
  switch (body?.action) {
    case 'approve_reserve':
      return NextResponse.json(await approveAndReserveMo(ctx, id, undefined, scope));
    case 'convert_shortages_pr':
      return NextResponse.json(await convertShortagesToPurchaseRequest(ctx, id, undefined, scope), { status: 201 });
    case 'issue_materials':
      return NextResponse.json(await issueMaterialsAndStartMo(ctx, id, body.actualLines, body.actualOverhead, undefined, scope));
    case 'update_stage':
      return NextResponse.json(await updateMoStage(ctx, id, String(body.stageId), body, undefined, scope));
    case 'complete':
      return NextResponse.json(await completeManufacturingOrder(ctx, id, body, undefined, scope));
    case 'cancel':
      return NextResponse.json(await cancelManufacturingOrder(ctx, id, String(body.reason || ''), undefined, scope));
    case 'rework':
      return NextResponse.json(await createReworkOrder(ctx, id, Number(body.reworkWeightKg || 10), undefined, scope), { status: 201 });
    default:
      return NextResponse.json({ error: { code: 'UNKNOWN_ACTION', message: 'Unsupported manufacturing action' } }, { status: 400 });
  }
});

export const PATCH = withApi(async (req, { params }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const scope = extractDepartmentScope(req);
  const body = await req.json();
  return NextResponse.json(await updateManufacturingOrder(ctx, id, body, undefined, scope));
});

export const DELETE = withApi(async (req, { params }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const scope = extractDepartmentScope(req);
  return NextResponse.json(await deleteManufacturingOrder(ctx, id, undefined, scope));
});
