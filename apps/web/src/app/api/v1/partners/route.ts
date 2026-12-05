import { NextResponse } from 'next/server';
import { createPartner, getPartnerStatement, listPartners } from '@bravo/services';
import { requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const statementFor = req.nextUrl.searchParams.get('statementFor');
  if (statementFor) {
    return NextResponse.json(await getPartnerStatement(ctx, statementFor));
  }
  const type = req.nextUrl.searchParams.get('type') ?? undefined;
  return NextResponse.json({ partners: await listPartners(ctx, type) });
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  return NextResponse.json(await createPartner(ctx, body), { status: 201 });
});
