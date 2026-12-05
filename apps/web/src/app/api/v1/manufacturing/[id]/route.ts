import { NextResponse } from 'next/server';
import {
  approveAndReserveMo,
  cancelManufacturingOrder,
  completeManufacturingOrder,
  convertShortagesToPurchaseRequest,
  createReworkOrder,
  getManufacturingOrderDetail,
  issueMaterialsAndStartMo,
  updateMoStage,
} from '@bravo/services';
import { requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req, { params }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  return NextResponse.json(await getManufacturingOrderDetail(ctx, id));
});

export const POST = withApi(async (req, { params }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const body = await req.json();
  switch (body?.action) {
    case 'approve_reserve':
      return NextResponse.json(await approveAndReserveMo(ctx, id));
    case 'convert_shortages_pr':
      return NextResponse.json(await convertShortagesToPurchaseRequest(ctx, id), { status: 201 });
    case 'issue_materials':
      return NextResponse.json(await issueMaterialsAndStartMo(ctx, id, body.actualLines, body.actualOverhead));
    case 'update_stage':
      return NextResponse.json(await updateMoStage(ctx, id, String(body.stageId), body));
    case 'complete':
      return NextResponse.json(await completeManufacturingOrder(ctx, id, body));
    case 'cancel':
      return NextResponse.json(await cancelManufacturingOrder(ctx, id, String(body.reason || '')));
    case 'rework':
      return NextResponse.json(await createReworkOrder(ctx, id, Number(body.reworkWeightKg || 10)), { status: 201 });
    default:
      return NextResponse.json({ error: { code: 'UNKNOWN_ACTION', message: 'Unsupported manufacturing action' } }, { status: 400 });
  }
});
