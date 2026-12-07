import { NextResponse } from 'next/server';
import { createCustomCategory, createFormulation, listFormulations } from '@bravo/services';
import { extractDepartmentScope, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const department = extractDepartmentScope(req);
  const qualityTier = req.nextUrl.searchParams.get('qualityTier') ?? undefined;
  const search = req.nextUrl.searchParams.get('search') ?? undefined;
  return NextResponse.json(await listFormulations(ctx, { department, qualityTier, search }));
});

export const POST = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  const scope = extractDepartmentScope(req);
  if (scope) body.department = scope;
  if (body?.action === 'add_category') {
    return NextResponse.json(await createCustomCategory(ctx, body, undefined, scope), { status: 201 });
  }
  return NextResponse.json(await createFormulation(ctx, body, undefined, scope), { status: 201 });
});
