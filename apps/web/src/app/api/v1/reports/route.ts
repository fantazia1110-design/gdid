import { NextResponse } from 'next/server';
import { getFullReportsSuite } from '@bravo/services';
import { requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const department = req.nextUrl.searchParams.get('department') ?? undefined;
  return NextResponse.json(await getFullReportsSuite(ctx, { department }));
});
