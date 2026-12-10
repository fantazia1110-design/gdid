import { NextResponse } from 'next/server';
import { getExecutiveDashboard } from '@bravo/services';
import { extractDepartmentScope, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const department = extractDepartmentScope(req);
  const bypassCache = req.nextUrl.searchParams.get('refresh') === '1';
  const data = await getExecutiveDashboard(ctx, undefined, { department, bypassCache });
  return NextResponse.json(data);
});
