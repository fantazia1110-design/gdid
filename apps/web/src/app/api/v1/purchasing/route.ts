import { NextResponse } from 'next/server';
import {
  createPurchaseOrder,
  createPurchaseRequest,
  createSupplierQuote,
  deletePurchaseOrder,
  deletePurchaseRequest,
  deleteSupplierQuote,
  listPurchasing,
  receivePurchaseOrder,
  updatePurchaseOrder,
  updatePurchaseRequest,
  updateSupplierQuote,
} from '@bravo/services';
import { extractDepartmentScope, extractPaginationParams, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const department = extractDepartmentScope(req);
  const pg = extractPaginationParams(req);
  return NextResponse.json(await listPurchasing(ctx, undefined, department, pg));
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const scope = extractDepartmentScope(req);
  const body = await req.json();
  switch (body?.action) {
    case 'create_request':
      return NextResponse.json(await createPurchaseRequest(ctx, body, undefined, scope), { status: 201 });
    case 'create_quote':
      return NextResponse.json(await createSupplierQuote(ctx, body, undefined, scope), { status: 201 });
    case 'receive_po':
      return NextResponse.json(await receivePurchaseOrder(ctx, String(body.poId), body, undefined, scope));
    default:
      return NextResponse.json(await createPurchaseOrder(ctx, body, undefined, scope), { status: 201 });
  }
});

export const PATCH = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const scope = extractDepartmentScope(req);
  const body = await req.json();
  const id = String(body?.id ?? '');
  if (!id) return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Missing id' } }, { status: 400 });
  if (body?.entity === 'request') return NextResponse.json(await updatePurchaseRequest(ctx, id, body, undefined, scope));
  if (body?.entity === 'quote') return NextResponse.json(await updateSupplierQuote(ctx, id, body, undefined, scope));
  return NextResponse.json(await updatePurchaseOrder(ctx, id, body, undefined, scope));
});

export const DELETE = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const scope = extractDepartmentScope(req);
  const sp = req.nextUrl.searchParams;
  const id = sp.get('id');
  const entity = sp.get('entity') ?? 'po';
  if (!id) return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Missing id' } }, { status: 400 });
  if (entity === 'request') return NextResponse.json(await deletePurchaseRequest(ctx, id, undefined, scope));
  if (entity === 'quote') return NextResponse.json(await deleteSupplierQuote(ctx, id, undefined, scope));
  return NextResponse.json(await deletePurchaseOrder(ctx, id, undefined, scope));
});
