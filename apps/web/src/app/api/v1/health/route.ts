import { NextResponse } from 'next/server';
import { getDbManager } from '@bravo/db';
import { ensureBootstrapped, withApi } from '@/lib/api-helpers';

export const GET = withApi(async () => {
  await ensureBootstrapped();
  const mgr = getDbManager();
  const central = await mgr.getCentral();
  const tenants = await central.queryRaw<{ count: string }>('SELECT COUNT(*)::text AS count FROM public.tenants');
  return NextResponse.json({
    status: 'ok',
    platform: 'BRAVO ERP 2027',
    version: '2027.1.0',
    apiVersion: 'v1',
    dbDriver: mgr.getDriver(),
    isolatedTenants: Number(tenants[0]?.count ?? 0),
    timestamp: new Date().toISOString(),
  });
});
