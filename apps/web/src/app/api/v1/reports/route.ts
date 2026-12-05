import { NextResponse } from 'next/server';
import { getFullReportsSuite } from '@bravo/services';
import { extractDepartmentScope, requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const department = extractDepartmentScope(req);
  return NextResponse.json(await getFullReportsSuite(ctx, { department }));
});
