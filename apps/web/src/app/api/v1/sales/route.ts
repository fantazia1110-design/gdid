import { NextResponse } from 'next/server';
import {
  closePosShift,
  createInvoice,
  createSalesOrderOrQuote,
  listSalesAndInvoices,
  openPosShift,
  posCheckout,
  recordStandalonePayment,
} from '@bravo/services';
import { extractDepartmentScope, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const invoiceType = req.nextUrl.searchParams.get('invoiceType') ?? undefined;
  const department = extractDepartmentScope(req);
  return NextResponse.json(await listSalesAndInvoices(ctx, { invoiceType, department }));
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const scope = extractDepartmentScope(req);
  const body = await req.json();
  switch (body?.action) {
    case 'pos_checkout':
      return NextResponse.json(await posCheckout(ctx, body, undefined, scope), { status: 201 });
    case 'open_shift':
      return NextResponse.json(await openPosShift(ctx, body.openingCash ?? 0, undefined, scope), { status: 201 });
    case 'close_shift':
      return NextResponse.json(await closePosShift(ctx, String(body.shiftId), body.countedCash ?? 0, body.notes, undefined, scope));
    case 'record_payment':
      return NextResponse.json(await recordStandalonePayment(ctx, body, undefined, scope), { status: 201 });
    case 'create_order':
      return NextResponse.json(await createSalesOrderOrQuote(ctx, body, undefined, scope), { status: 201 });
    default:
      return NextResponse.json(await createInvoice(ctx, body, { departmentScope: scope }), { status: 201 });
  }
});
