import { NextResponse } from 'next/server';
import { createPartner, getPartnerStatement, listPartners } from '@bravo/services';
import { extractDepartmentScope, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const department = extractDepartmentScope(req);
  const statementFor = req.nextUrl.searchParams.get('statementFor');
  if (statementFor) {
    return NextResponse.json(await getPartnerStatement(ctx, statementFor, undefined, department));
  }
  const type = req.nextUrl.searchParams.get('type') ?? undefined;
  return NextResponse.json({ partners: await listPartners(ctx, type, undefined, department) });
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const scope = extractDepartmentScope(req);
  const body = await req.json();
  return NextResponse.json(await createPartner(ctx, scope ? { ...body, department: scope } : body, undefined, scope), { status: 201 });
});
