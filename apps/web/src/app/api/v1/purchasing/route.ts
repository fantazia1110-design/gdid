import { NextResponse } from 'next/server';
import {
  createPurchaseOrder,
  createPurchaseRequest,
  createSupplierQuote,
  listPurchasing,
  receivePurchaseOrder,
} from '@bravo/services';
import { extractDepartmentScope, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const department = extractDepartmentScope(req);
  return NextResponse.json(await listPurchasing(ctx, undefined, department));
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
