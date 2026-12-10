import { NextResponse } from 'next/server';
import { getDbManager } from '@bravo/db';
import { getRealtimeBusStats, getServiceCacheStats } from '@bravo/services';
import { ensureBootstrapped, withApi } from '@/lib/api-helpers';
import { getRateLimiterStats } from '@/lib/rate-limit';

export const GET = withApi(async () => {
  await ensureBootstrapped();
  const mgr = getDbManager();
  const central = await mgr.getCentral();
  const tenants = await central.queryRaw<{ count: string }>('SELECT COUNT(*)::text AS count FROM public.tenants');
  const mem = process.memoryUsage();
  return NextResponse.json({
    status: 'ok',
    platform: 'BRAVO ERP 2027',
    version: '2027.1.0',
    apiVersion: 'v1',
    dbDriver: mgr.getDriver(),
    isolatedTenants: Number(tenants[0]?.count ?? 0),
    pool: mgr.getStats(),
    cache: getServiceCacheStats(),
    rateLimiter: getRateLimiterStats(),
    realtime: getRealtimeBusStats(),
    memoryMb: {
      rss: Math.round(mem.rss / 1048576),
      heapUsed: Math.round(mem.heapUsed / 1048576),
    },
    uptimeSec: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});
