import { NextResponse } from 'next/server';
import {
  createCustomCategory,
  createFormulation,
  deleteCustomCategory,
  listFormulations,
  updateCustomCategory,
} from '@bravo/services';
import { extractDepartmentScope, extractPaginationParams, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const department = extractDepartmentScope(req);
  const qualityTier = req.nextUrl.searchParams.get('qualityTier') ?? undefined;
  const pg = extractPaginationParams(req);
  return NextResponse.json(
    await listFormulations(ctx, {
      department,
      qualityTier,
      search: pg.search ?? undefined,
      page: pg.page,
      limit: pg.limit,
    })
  );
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

export const PATCH = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const body = await req.json();
  const scope = extractDepartmentScope(req);
  if (body?.action === 'update_category' || body?.entity === 'category') {
    return NextResponse.json(await updateCustomCategory(ctx, String(body.id), body, undefined, scope));
  }
  return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Unsupported patch payload' } }, { status: 400 });
});

export const DELETE = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const scope = extractDepartmentScope(req);
  const sp = req.nextUrl.searchParams;
  const entity = sp.get('entity') ?? 'category';
  const id = sp.get('id');
  if (entity === 'category' && id) {
    return NextResponse.json(await deleteCustomCategory(ctx, id, undefined, scope));
  }
  return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Missing id parameter' } }, { status: 400 });
});
