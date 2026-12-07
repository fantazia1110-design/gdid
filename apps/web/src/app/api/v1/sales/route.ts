import { NextResponse } from 'next/server';
import {
  closePosShift,
  createInvoice,
  createSalesOrderOrQuote,
  deleteInvoice,
  deletePayment,
  deleteSalesOrder,
  listSalesAndInvoices,
  openPosShift,
  posCheckout,
  recordStandalonePayment,
  updateInvoice,
  updatePayment,
  updateSalesOrder,
} from '@bravo/services';
import { extractDepartmentScope, extractPaginationParams, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const sp = req.nextUrl.searchParams;
  const invoiceType = sp.get('invoiceType') ?? undefined;
  const department = extractDepartmentScope(req);
  const pg = extractPaginationParams(req);
  return NextResponse.json(
    await listSalesAndInvoices(ctx, {
      invoiceType,
      department,
      ...pg,
      orderPage: sp.get('orderPage'),
      orderLimit: sp.get('orderLimit'),
      payPage: sp.get('payPage'),
      payLimit: sp.get('payLimit'),
      shiftLimit: sp.get('shiftLimit'),
    })
  );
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

export const PATCH = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const scope = extractDepartmentScope(req);
  const body = await req.json();
  const id = String(body?.id ?? '');
  if (!id) return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Missing id' } }, { status: 400 });
  if (body?.entity === 'order') return NextResponse.json(await updateSalesOrder(ctx, id, body, undefined, scope));
  if (body?.entity === 'payment') return NextResponse.json(await updatePayment(ctx, id, body, undefined, scope));
  return NextResponse.json(await updateInvoice(ctx, id, body, undefined, scope));
});

export const DELETE = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const scope = extractDepartmentScope(req);
  const sp = req.nextUrl.searchParams;
  const id = sp.get('id');
  const entity = sp.get('entity') ?? 'invoice';
  if (!id) return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Missing id' } }, { status: 400 });
  if (entity === 'order') return NextResponse.json(await deleteSalesOrder(ctx, id, undefined, scope));
  if (entity === 'payment') return NextResponse.json(await deletePayment(ctx, id, undefined, scope));
  return NextResponse.json(await deleteInvoice(ctx, id, undefined, scope));
});
