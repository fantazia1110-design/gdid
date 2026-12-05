import { NextResponse } from 'next/server';
import { createCustomCategory, createFormulation, listFormulations } from '@bravo/services';
import { requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const department = req.nextUrl.searchParams.get('department') ?? undefined;
  const search = req.nextUrl.searchParams.get('search') ?? undefined;
  return NextResponse.json(await listFormulations(ctx, { department, search }));
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  if (body?.action === 'add_category') {
    return NextResponse.json(await createCustomCategory(ctx, body), { status: 201 });
  }
  return NextResponse.json(await createFormulation(ctx, body), { status: 201 });
});
