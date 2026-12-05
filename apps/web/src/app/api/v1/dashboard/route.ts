import { NextResponse } from 'next/server';
import { getExecutiveDashboard } from '@bravo/services';
import { requireAuth, withApi } from '@/lib/api-helpers';

export const GET = withApi(async (req) => {
  const ctx = await requireAuth(req);
  const data = await getExecutiveDashboard(ctx);
  return NextResponse.json(data);
});
